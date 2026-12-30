# Pixelmon Chronicles 2 — API Pokédex (fase 7)

Solo lectura de tablas pdx_* en s1_bot. No requiere migraciones ni dependencias nuevas.
Todas las rutas requieren la cookie HttpOnly pixelmon_token válida, con verifyToken.
Se conserva middleware global Helmet, CORS y rate-limit. Respuestas Cache-Control
private, no-store, CDN-Cache-Control/Cloudflare-CDN-Cache-Control no-store y Vary Cookie.
Cloudflare Access, nginx, TLS y reglas de caché no se modifican por este ZIP.

## Contrato de rutas (prefijo /api/pokedex)

- GET /pokemon?q=Bulbasaur&type=GRASS&type2=POISON&generation=1&page=1&limit=30
- GET /pokemon?drop=redstone&page=1&limit=30
- GET /pokemon/1 (opcional formId en query)
- GET /pokemon/1/forms
- GET /forms/:id
- GET /forms/:id/moves?method=level&generation=0&q=Surf&page=1&limit=30
- GET /forms/:id/evolutions
- GET /forms/:id/breeding
- GET /pokemon/:id/spawns?formId=...&category=standard&page=1&limit=15
- GET /pokemon/:id/drops?formId=...&page=1&limit=30
- GET /items?q=Hierba%20alta&namespace=minecraft&page=1&limit=30
- GET /items/:id/variants?page=1&limit=30
- GET /moves?q=Surf&type=WATER&category=SPECIAL&page=1&limit=30
- GET /moves/777

Los filtros son opcionales. Los listados paginados devuelven data y pagination:
page, limit, total, pages. Límite máximo 60 en catálogos y drops, 100 en
movimientos de forma y variantes, 30 en spawns. Los IDs de formas no son el
número de Pokédex. El número 0 se reserva a MissingNo. Los filtros type y type2 son combinables, buscan ambos tipos en la misma forma
y no dependen del orden. Un tipo solo puede aparecer como primario o secundario.
El filtro drop busca objetos que suelta al derrotarlo por nombre original, español,
variante o ID de registro (ID con namespace exacto). Puede combinarse con el resto.
Se devuelve una ficha por especie, con form_id correspondiente a la forma que cumple
todas las condiciones, priorizando la predeterminada. No incluye objetos equipados.
Los nombres de búsqueda tienen un máximo de 80 caracteres y se parametrizan.

El campo nombre prioriza el español de los mods, después el original.
Los campos sprite/sprite_shiny son identificadores de recursos del mod:
aún falta preparar los activos estáticos y su renderizado en el frontend.
Los detalles de forma indican los campos heredados y si requieren revisión.
Los spawns son reglas originales de Pixelmon; se devuelven sus condiciones,
grupos, biomas confirmados de los tags, pesos relativos y objetos equipados.
No equivalen a spawns de las dimensiones personalizadas futuras.
Los drops y probabilidades de objetos equipados son fracciones entre 0 y 1.
Las máquinas usan clase, generación y número verificados en el mod.
El catálogo de objetos no implica disponibilidad en tiendas ni que cada ID
esté verificado en el registro runtime.

## Validación

El código fue verificado con node --check y consultas sobre un modelo SQLite
adaptado, cargado con los datos reales de las fases 5 y 6. Se probaron las 13
rutas internamente, incluidos parámetros inválidos, búsquedas con comillas,
404, resolución recursiva de tags, Surf y forma heredada. No se ha ejecutado
con las dependencias de tu servidor ni MariaDB real.

En desarrollo: iniciar el backend como siempre (npm run dev, puerto 3020).
Desde la consola DevTools de la web local, tras iniciar sesión:
await fetch('http://localhost:3020/api/pokedex/pokemon?limit=3',{credentials:'include'}).then(async r=>({status:r.status,data:await r.json()}))
Debe devolver 200 y tres especies, con total 1029.
Sin sesión/token debe devolver 401, con Cache-Control no-store.
No publicar hasta validar localmente. Antes de desplegar consultar al agente
Cloudflare para comprobar Access, que /api/pokedex y /api/pokedex/* no se
cacheen incluso si existen reglas de override, y que no se permita saltarse
el proxy de confianza. No desactivar ninguna protección existente.

## Guía de objetos

- GET /items?q=redstone&use=drop&namespace=minecraft&page=1&limit=30
- GET /items/:id — descripción y usos relacionados; incluye evoluciones con objeto
  directo o requisito de objeto equipado, drops, objetos equipados al aparecer,
  crianza, máquinas, variantes y recetas/materiales conocidos.
- GET /items/:id/variants sigue funcionando sin cambios.

El filtro use admite evolution, combat, equipment, capture, medicine, training,
berry, fossil, utility, machine, breeding, drop, wild_held, crafting, block y related
(agrupa usos vinculados al Pokémon). Se combina con q y namespace.

La clasificación estática en backend/data/pokedex-item-guide.json procede de las
etiquetas, descripciones, modelos de recursos, Poké Balls y recetas estándar de los
JAR de Pixelmon 9.4.3, Minecraft 1.21.1 y Biomes O' Plenty 21.1.0.14; las relaciones
Pokémon se obtienen directamente de la base de datos. Las recetas muestran
materiales y resultado, no necesariamente la disposición en la mesa. Las recetas
personalizadas fuera de los formatos estándar y los efectos no documentados no
se inventan. El multiplicador de captura es el base configurado y no refleja
todos los modificadores de la Poké Ball. Las categorías de efecto se derivan de
los recursos y descripciones y no constituyen una revisión del runtime.

No se modifica el esquema SQL, ni la autenticación, ni la tienda ni gachapón.
Validado mediante comprobación de sintaxis JavaScript/JSX y consultas de prueba
sobre los datos importados en un modelo SQLite, con funciones compatibles de
prueba para LOCATE, SUBSTRING_INDEX y JSON_CONTAINS. Requiere comprobación
final en MariaDB/XAMPP y en el navegador del proyecto.
