# APK release del demo (Windows, PowerShell). Uso: npm run apk -w @servipagos/mobile
# - Genera android/ con expo prebuild si no existe (android/ está en .gitignore).
# - Firma con el debug.keystore que crea prebuild (no se sube al repo).
# - Deja el binario en apps/mobile/dist/servipagos-demo.apk (ignorado por git).
# Para otra API: $env:EXPO_PUBLIC_API_URL='https://...' antes de correrlo.
# Google real: EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID en apps/mobile/.env.local (ver .env.example); vacío = selector simulado.
$ErrorActionPreference = 'Stop'
$app = Split-Path -Parent $PSScriptRoot
Set-Location $app
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
if (-not (Test-Path android)) { $env:CI = '1'; npx expo prebuild -p android --no-install }
# Gradle no ve cambios de .env.local / EXPO_PUBLIC_*: sin esto reusa el bundle JS anterior.
Remove-Item -Recurse -Force android\app\build\generated\assets\react\release -ErrorAction SilentlyContinue
Set-Location android
.\gradlew.bat assembleRelease '-PreactNativeArchitectures=arm64-v8a,x86_64'
if ($LASTEXITCODE -ne 0) { throw "gradle fallo ($LASTEXITCODE)" }
Set-Location $app
New-Item -ItemType Directory -Force dist | Out-Null
Copy-Item android\app\build\outputs\apk\release\app-release.apk dist\servipagos-demo.apk -Force
Get-Item dist\servipagos-demo.apk | Select-Object FullName, Length
