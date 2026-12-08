@echo off
rem ============================================================
rem  Polux ERP - Instalar impresora de tickets (QZ Tray)
rem  1) Instala QZ Tray 2.2.4 si falta.
rem  2) Agrega el certificado publico de Polux (override.crt) para que
rem     QZ deje recordar "Allow" y no vuelva a preguntar.
rem  3) Reinicia QZ Tray.
rem ============================================================
setlocal
set "POLUX_BAT=%~f0"
title Polux ERP - Impresora de tickets
net session >nul 2>&1
if errorlevel 1 goto elevate
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=Get-Content -LiteralPath $env:POLUX_BAT -Raw; iex (($t -split '#POLUX_PS#')[-1])"
echo.
pause
exit /b

:elevate
echo Pidiendo permiso de administrador...
powershell -NoProfile -Command "Start-Process -FilePath $env:POLUX_BAT -Verb RunAs"
exit /b

#POLUX_PS#
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$cert = @'
-----BEGIN CERTIFICATE-----
MIIDxTCCAq2gAwIBAgIULb0ws5JPFxpHIMHAIBPmZe1CaYkwDQYJKoZIhvcNAQEN
BQAwcjELMAkGA1UEBhMCTVgxGDAWBgNVBAgMD0JhamEgQ2FsaWZvcm5pYTEQMA4G
A1UEBwwHVGlqdWFuYTESMBAGA1UECgwJUG9sdXggRVJQMQwwCgYDVQQLDANQT1Mx
FTATBgNVBAMMDHBvbHV4LWVycC1xejAeFw0yNjEyMDMyMjU3MTRaFw0zNjExMzAy
MjU3MTRaMHIxCzAJBgNVBAYTAk1YMRgwFgYDVQQIDA9CYWphIENhbGlmb3JuaWEx
EDAOBgNVBAcMB1RpanVhbmExEjAQBgNVBAoMCVBvbHV4IEVSUDEMMAoGA1UECwwD
UE9TMRUwEwYDVQQDDAxwb2x1eC1lcnAtcXowggEiMA0GCSqGSIb3DQEBAQUAA4IB
DwAwggEKAoIBAQC9I59ouNRaYjrYT05YH79prp03ZEivSqAm9twWjcVO4o0E9CS/
0w9y9ebYZlc1rOwwWrf0w0HcNvlBBkBMDPjpQK+XbpkUIr2/A0uwsAq6TNotmEYI
6ZRqt/hLfiBSpQgXgt5OB7Qny7uW6ElBtcTt45/1RKQ5UWkgRy94GIzLLK9IfqRG
h4cr5YH1wiZpYGv5iDMeH4L6g3FwtNC7nkMxdnCDWRaTPxzfEXR/WOEQPXAHjvhE
0ZYMkDaFeFRw5H/VcHGCJk+2EW/NYBWTDgKgXa1hIl04KeII8XFYfJ//yOypZjCg
a6AWUsKGX1177uQZeq0zNxoygX023iUYNPCbAgMBAAGjUzBRMB0GA1UdDgQWBBRc
qk33bjTd15xqX+qjLMZE4nJVzzAfBgNVHSMEGDAWgBRcqk33bjTd15xqX+qjLMZE
4nJVzzAPBgNVHRMBAf8EBTADAQH/MA0GCSqGSIb3DQEBDQUAA4IBAQA+DgCos4yM
hkbGuJZQsrOwHm+3m++nA+z4UdUV2xS4xxVpJVRaORpPULLIEIo5KghIWLvkYzq1
BgpqQQUD8uG4Ul05d989aT40vqx4qAiEFDlQzs7wJpCDmbheAGi2jN89VeiXYmRx
d7xtuM02M45ccGZiLqkBKuilEatklCLk+zLw+Vhgv759oJbAQhWNpOZ/MlEOVMjU
YwnZqJhTQL2XvBSrff/dpqQuA0KM97gtr5iEN/Ip2h06iROn22Dl4gledrNNDCT+
hDcl2kN0dr3wMRnvxXkW8cZ5tvRxqYZ7JvUPxRPIkb2DrKqGkc5d+anf8TsMxUsu
WL0wBVhk5Eh3
-----END CERTIFICATE-----
'@
$qzUrl = 'https://github.com/qzind/tray/releases/download/v2.2.4/qz-tray-2.2.4-x86_64.exe'
# Carpeta de QZ Tray: la que ya esta abierta, la del registro o las comunes (no siempre es Program Files).
function Find-QzDir {
  if ($env:POLUX_QZ_DIR) { return $env:POLUX_QZ_DIR }
  foreach ($p in (Get-Process -Name qz-tray, javaw -ErrorAction SilentlyContinue)) {
    if ($p.Path -and $p.Path -match '^(.*?\\QZ Tray)\\') { return $Matches[1] }
  }
  $keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
          'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
          'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
  foreach ($k in (Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'QZ Tray*' })) {
    if ($k.InstallLocation -and (Test-Path -LiteralPath (Join-Path $k.InstallLocation 'qz-tray.exe'))) { return $k.InstallLocation.TrimEnd('\') }
  }
  foreach ($d in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, (Join-Path $env:LOCALAPPDATA 'Programs'))) {
    if ($d -and (Test-Path -LiteralPath (Join-Path $d 'QZ Tray\qz-tray.exe'))) { return (Join-Path $d 'QZ Tray') }
  }
  return (Join-Path $env:ProgramFiles 'QZ Tray')
}
$qzDir = Find-QzDir
$qzExe = Join-Path $qzDir 'qz-tray.exe'
function Say($n, $text) { Write-Host ''; Write-Host "[$n/3] $text" -ForegroundColor Cyan }
try {
  Write-Host 'Polux ERP - Impresora de tickets' -ForegroundColor White

  Say 1 'Revisando QZ Tray...'
  if (Test-Path -LiteralPath $qzExe) {
    Write-Host '      Ya esta instalado.'
  } elseif ($env:POLUX_QZ_SKIP_INSTALL) {
    Write-Host '      (prueba: no se instala)'
    New-Item -ItemType Directory -Force -Path $qzDir | Out-Null
  } else {
    Write-Host '      Descargando QZ Tray 2.2.4 (unos 80 MB)...'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $setup = Join-Path $env:TEMP 'qz-tray-2.2.4-x86_64.exe'
    Invoke-WebRequest -Uri $qzUrl -OutFile $setup -UseBasicParsing
    Write-Host '      Instalando (puede tardar un minuto)...'
    Start-Process -FilePath $setup -ArgumentList '/S' -Wait
    Remove-Item -LiteralPath $setup -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath $qzExe)) { throw 'QZ Tray no quedo instalado. Instalalo a mano desde Polux y vuelve a correr este archivo.' }
    Write-Host '      Instalado.'
  }

  Say 2 'Agregando el certificado de Polux...'
  $target = Join-Path $qzDir 'override.crt'
  [IO.File]::WriteAllText($target, ($cert.Trim() + "`r`n"), [Text.Encoding]::ASCII)
  Write-Host "      Listo: $target"

  Say 3 'Reiniciando QZ Tray...'
  if ($env:POLUX_QZ_SKIP_INSTALL) {
    Write-Host '      (prueba: no se reinicia)'
  } else {
    Get-Process -Name javaw, qz-tray -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -and $_.Path.StartsWith($qzDir, [StringComparison]::OrdinalIgnoreCase) } |
      Stop-Process -Force
    Start-Sleep -Seconds 2
    # Se abre como usuario normal (no administrador) para que use sus preferencias.
    Start-Process -FilePath 'explorer.exe' -ArgumentList "`"$qzExe`""
    Write-Host '      QZ Tray abierto.'
  }

  Write-Host ''
  Write-Host 'LISTO. Regresa a Polux y vuelve a imprimir.' -ForegroundColor Green
  Write-Host 'En el aviso de QZ marca "Remember this decision" y da clic en "Allow". Ya no vuelve a preguntar.'
} catch {
  Write-Host ''
  Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Toma foto de esta ventana y mandala a soporte.'
}
