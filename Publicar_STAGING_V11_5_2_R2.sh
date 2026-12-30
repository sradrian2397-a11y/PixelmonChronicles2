#!/usr/bin/env bash
# Pixelmon Chronicles II: private reverse proxy -> restricted HTTPS staging.
# Default: read-only preflight. --apply: only changes STAGING and its own Nginx vhost.
set -Eeuo pipefail
umask 077

dest=/srv/chronicles-staging-v11.5.2
project=chronicles-staging
domain=pixelmon-staging.holehosting.net
cert=/etc/ssl/holehosting/holehosting.pem
key=/etc/ssl/holehosting/holehosting.key
gate=/etc/nginx/.htpasswd-pixelmon-staging
site=/etc/nginx/sites-available/$domain
link=/etc/nginx/sites-enabled/$domain
port=18082
mode=${1:-}
[[ $# -le 1 && ( -z "$mode" || "$mode" == --apply ) ]] || { echo 'Uso: sudo bash Publicar_STAGING_V11_5_2.sh [--apply]'; exit 2; }
fail(){ echo "DETENIDO: $*" >&2; exit 1; }
[[ $(id -u) == 0 ]] || fail 'Ejecutar con sudo.'
for c in docker nginx openssl python3 curl systemctl grep stat; do command -v "$c" >/dev/null || fail "Falta $c"; done
[[ -d "$dest" && -f "$dest/.env" && -f "$dest/compose.yaml" && -f "$dest/nginx-staging.conf" ]] || fail 'No existe la instalacion STAGING esperada.'
[[ ! -e "$site" && ! -L "$site" && ! -e "$link" && ! -L "$link" ]] || fail 'Ya existe el vhost STAGING; no se sobrescribe.'
[[ -f "$gate" && ! -L "$gate" && $(stat -c '%U:%G:%a' "$gate") == root:www-data:640 ]] || fail 'Revisar el fichero htpasswd dedicado (root:www-data 640).'
grep -q '^adrian:' "$gate" || fail 'Falta el usuario de acceso adrian.'
[[ -r "$cert" && -r "$key" ]] || fail 'No se encuentra el certificado o su clave.'
openssl x509 -in "$cert" -noout -checkend 604800 >/dev/null || fail 'Certificado caducado o proximo a caducar.'
openssl x509 -in "$cert" -noout -checkhost "$domain" | grep -Fq 'does match certificate' || fail 'El certificado no cubre el dominio STAGING.'
nginx -t
host_config="$(nginx -T 2>&1)"
if grep -Eq '^[[:space:]]*server_name[[:space:]].*pixelmon-staging\.holehosting\.net([[:space:];]|$)' <<<"$host_config"; then fail 'Ya existe el dominio en Nginx.'; fi
grep -Eq '^[[:space:]]*user[[:space:]]+www-data([[:space:];]|$)' <<<"$host_config" || fail 'Nginx no usa www-data; ajustar permisos antes.'
grep -Eq '^[[:space:]]*real_ip_header[[:space:]]+CF-Connecting-IP;' <<<"$host_config" || fail 'Falta real_ip_header Cloudflare en Nginx.'
unset host_config
compose(){ docker compose -p "$project" --project-directory "$dest" --env-file "$dest/.env" -f "$dest/compose.yaml" "$@"; }
compose config -q
front="$(compose ps -q frontend)"
back="$(compose ps -q backend)"
db="$(compose ps -q db)"
[[ -n "$front" && -n "$back" && -n "$db" ]] || fail 'Los tres servicios STAGING deben estar iniciados.'
[[ "$(docker port "$front" 8080/tcp)" == "127.0.0.1:$port" ]] || fail 'El frontend no esta limitado al loopback esperado.'
[[ "$(docker inspect -f '{{.State.Health.Status}}' "$db")" == healthy && "$(docker inspect -f '{{.State.Health.Status}}' "$back")" == healthy ]] || fail 'Backend o DB no healthy.'
v="$(compose exec -T frontend nginx -V 2>&1)"
grep -Fq -- '--with-http_realip_module' <<<"$v" || fail 'Falta realip en el Nginx de STAGING.'
gateway_raw="$(docker network inspect "$project"_ingress "$project"_api --format '{{range .IPAM.Config}}{{println .Gateway}}{{end}}')"
gateways="$(python3 -c 'import ipaddress,sys; print("\n".join(sorted({str(ipaddress.ip_address(s)) for s in sys.stdin.read().split()})))' <<<"$gateway_raw")"
[[ -n "$gateways" ]] || fail 'No se encontraron gateways privados.'
# Check the exact original layout before any change, never print the environment.
python3 - "$dest" <<'PY'
from pathlib import Path
import sys
d=Path(sys.argv[1])
env=(d/'.env').read_text()
assert env.splitlines().count('STAGE_ORIGIN=http://localhost:18082') == 1, 'Origen de partida distinto; no se modifica'
conf=(d/'nginx-staging.conf').read_text()
assert conf.count('    listen 8080;') == 1 and conf.count('        proxy_set_header X-Forwarded-For $remote_addr;') == 2, 'Nginx STAGING distinto'
compose=(d/'compose.yaml').read_text()
assert compose.count('          nocopy: true\n    networks: [api,ingress]') == 1, 'Compose STAGING distinto'
assert 'CHRONICLES_SHOP_CHECKOUT: "0"' in compose and 'CHRONICLES_ADMIN_REWARD_TESTS: "0"' in compose and 'CHRONICLES_DELIVERY_KEY: ""' in compose, 'Los puentes/recompensas deben seguir aislados'
PY
echo "PRECHECK CORRECTO: $domain; certificado valido; DB/backend saludables; acceso restringido presente."
echo 'Gateways de los proxies privados:'; printf '%s\n' "$gateways"
if [[ "$mode" != --apply ]]; then
 echo 'SIMULACION: sin cambios. --apply guarda respaldo, adapta CORS y proxy interno, crea solo el vhost STAGING y verifica HTTP.'
 exit 0
fi
backup="$(mktemp -d "$dest/pre-publicacion.XXXXXXXX")"
cp -a -- "$dest/.env" "$dest/compose.yaml" "$dest/nginx-staging.conf" "$backup/"
echo "Respaldo privado de configuracion: $backup"
site_created=0
rollback(){
 local rc=$?
 trap - ERR INT TERM
 # ERR can be inherited by a command substitution. Only its parent restores.
 if ((BASH_SUBSHELL > 0)); then
   ((rc)) || rc=1
   exit "$rc"
 fi
 set +e
 echo 'Fallo en publicacion; restaurando configuracion anterior de STAGING. Sin borrar volumenes.' >&2
 if ((site_created)); then
   rm -f -- "$link" "$site"
   nginx -t && systemctl reload nginx
 fi
 cp -a -- "$backup/.env" "$backup/compose.yaml" "$backup/nginx-staging.conf" "$dest/"
 compose up -d --wait --wait-timeout 240 --no-deps --no-build --force-recreate backend
 compose up -d --wait --wait-timeout 240 --no-deps --no-build --force-recreate frontend
 echo 'Revisar el resultado del rollback. Respaldo conservado.' >&2
 ((rc)) || rc=1
 exit "$rc"
}
trap rollback ERR INT TERM
# Preserve the host proxy's validated IP (and its HTTPS scheme) across the private Nginx.
# Only the Docker host's bridge gateways are trusted, never arbitrary public headers.
python3 - "$dest" "$domain" "$gateways" <<'PY'
from pathlib import Path
import sys
d=Path(sys.argv[1]); domain=sys.argv[2]; ips=sys.argv[3].split()
env=d/'.env'
env.write_text(env.read_text().replace('STAGE_ORIGIN=http://localhost:18082\n',f'STAGE_ORIGIN=https://{domain}\n',1))
conf=d/'nginx-staging.conf'
s=conf.read_text()
realip='\n'.join('    set_real_ip_from '+ip+';' for ip in ips)
s='''map $http_x_forwarded_proto $chronicles_stage_proto {
    default $scheme;
    https https;
}
'''+s
s=s.replace('    listen 8080;', '    listen 8080;\n'+realip+'\n    real_ip_header X-Chronicles-Stage-IP;',1)
s=s.replace('        proxy_set_header X-Forwarded-Proto $scheme;\n','')
s=s.replace('        proxy_set_header X-Forwarded-For $remote_addr;', '        proxy_set_header X-Forwarded-For $remote_addr;\n        proxy_set_header X-Forwarded-Proto $chronicles_stage_proto;')
conf.write_text(s)
compose=d/'compose.yaml'
s=compose.read_text().replace('          nocopy: true\n    networks: [api,ingress]', '''          nocopy: true
      - type: bind
        source: ./nginx-staging.conf
        target: /etc/nginx/conf.d/default.conf
        read_only: true
    networks: [api,ingress]''',1)
compose.write_text(s)
PY
compose config -q
# No rebuild, no DB restart, no other project touched.
compose up -d --wait --wait-timeout 240 --no-deps --no-build --force-recreate backend
compose up -d --wait --wait-timeout 240 --no-deps --no-build --force-recreate frontend
compose exec -T frontend nginx -t
# Assert internal status and CORS for exactly the new public origin.
headers="$(curl --noproxy '*' -fsS --max-time 15 -D - -o /dev/null -H "Origin: https://$domain" -H 'X-Chronicles-Stage-IP: 198.51.100.77' -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/api/status")"
grep -Fiq "Access-Control-Allow-Origin: https://$domain" <<<"$headers"
# The test address is reserved for documentation. It should arrive in Nginx's access log.
front="$(compose ps -q frontend)"
logs="$(docker logs --tail 30 "$front" 2>&1)"
grep -Fq '198.51.100.77' <<<"$logs"
echo 'Proxy interno y CORS comprobados.'
# Cloudflare IP ranges already configured in host Nginx (Dec 2026).
# Check raw peer, not the rewritten client address; direct public origin access is refused.
# Keep local checks possible. If Cloudflare publishes new ranges update this vhost AND realip list.
site_created=1
cat >"$site" <<'NGINX'
geo $realip_remote_addr $chronicles_staging_cloudflare_peer {
    default 0;
    127.0.0.1/32 1;
    ::1/128 1;
    173.245.48.0/20 1;
    103.21.244.0/22 1;
    103.22.200.0/22 1;
    103.31.4.0/22 1;
    141.101.64.0/18 1;
    108.162.192.0/18 1;
    190.93.240.0/20 1;
    188.114.96.0/20 1;
    197.234.240.0/22 1;
    198.41.128.0/17 1;
    162.158.0.0/15 1;
    104.16.0.0/13 1;
    104.24.0.0/14 1;
    172.64.0.0/13 1;
    131.0.72.0/22 1;
    2400:cb00::/32 1;
    2606:4700::/32 1;
    2803:f800::/32 1;
    2405:b500::/32 1;
    2405:8100::/32 1;
    2a06:98c0::/29 1;
    2c0f:f248::/32 1;
}
map $http_upgrade $chronicles_staging_connection {
    default upgrade;
    '' close;
}
server {
    listen 80;
    server_name pixelmon-staging.holehosting.net;
    if ($chronicles_staging_cloudflare_peer = 0) { return 403; }
    return 301 https://pixelmon-staging.holehosting.net$request_uri;
}
server {
    listen 443 ssl;
    server_name pixelmon-staging.holehosting.net;
    ssl_certificate /etc/ssl/holehosting/holehosting.pem;
    ssl_certificate_key /etc/ssl/holehosting/holehosting.key;
    if ($chronicles_staging_cloudflare_peer = 0) { return 403; }
    auth_basic "Pixelmon Chronicles - STAGING privado";
    auth_basic_user_file /etc/nginx/.htpasswd-pixelmon-staging;
    client_max_body_size 6m;
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Cache-Control "private, no-store" always;
    add_header CDN-Cache-Control "no-store" always;
    add_header Cloudflare-CDN-Cache-Control "no-store" always;
    location ^~ /internal/ { return 404; }
    location / {
        proxy_pass http://127.0.0.1:18082;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Chronicles-Stage-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $chronicles_staging_connection;
        proxy_set_header Authorization "";
        proxy_read_timeout 75s;
        proxy_hide_header X-Robots-Tag;
        proxy_hide_header Cache-Control;
        proxy_hide_header Expires;
        proxy_hide_header CDN-Cache-Control;
        proxy_hide_header Cloudflare-CDN-Cache-Control;
    }
}
NGINX
chmod 644 "$site"
ln -s -- "$site" "$link"
nginx -t
systemctl reload nginx
# reload is asynchronous; an old default_server (HTTP 444) can close an early
# connection during worker replacement. Require the exact status, with bounded retries.
# -k is ONLY for the local Origin CA diagnostic, not an external TLS check.
check_local(){
 local want="$1" scheme="$2" origin_port="$3" attempt code
 for attempt in {1..10}; do
   if code="$(curl --noproxy '*' -ksS --connect-timeout 3 --max-time 8 -o /dev/null -w '%{http_code}' --resolve "$domain:$origin_port:127.0.0.1" "$scheme://$domain/")"; then
     echo "$scheme local: HTTP $code (esperado $want; intento $attempt)"
     if [[ "$code" == "$want" ]]; then return 0; fi
   else
     echo "$scheme local: conexion aun no disponible (intento $attempt/10)"
   fi
   sleep 2
 done
 echo "No se recibio HTTP $want en $scheme. Se revertira la publicacion." >&2
 return 1
}
sleep 3
check_local 401 https 443
check_local 301 http 80
trap - ERR INT TERM
echo 'PROXY STAGING PREPARADO. No se modifico DNS ni Cloudflare. DB y volumenes conservados.'
echo 'Siguiente: registro proxied, TLS Full (strict), cache bypass solo para este hostname y prueba autenticada.'
echo 'No invitar testers hasta completar las pruebas.'
