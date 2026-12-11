param(
    [string]$Message = ""
)

$ErrorActionPreference = "Continue"

if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "Actualizacion $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
}

Write-Host ""
Write-Host "=== 1/5  git add ===" -ForegroundColor Cyan
git add -A

Write-Host ""
Write-Host "=== 2/5  git commit ===" -ForegroundColor Cyan
git commit -m $Message
if ($LASTEXITCODE -ne 0) {
    Write-Host "  (nada que commitear, seguimos)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== 3/5  push a Gitea ===" -ForegroundColor Cyan
git push origin main
if ($LASTEXITCODE -ne 0) {
    Write-Host "  Reintentando push a Gitea..." -ForegroundColor Yellow
    Start-Sleep -Seconds 2
    git push origin main
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ERROR: no se pudo subir a Gitea. Abortando deploy." -ForegroundColor Red
        exit 1
    }
}

Write-Host ""
Write-Host "=== 4/5  push a GitHub ===" -ForegroundColor Cyan
git push github main
if ($LASTEXITCODE -ne 0) {
    Write-Host "  Aviso: fallo el push a GitHub (el deploy continua)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== 5/5  desplegando en el servidor ===" -ForegroundColor Cyan
ssh multiserver@192.168.1.29 "sudo /usr/local/bin/deploy-pixelmon.sh"
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ERROR en el despliegue. Revisa los logs del servidor." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Todo listo" -ForegroundColor Green
