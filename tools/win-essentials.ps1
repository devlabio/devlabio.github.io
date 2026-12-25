#Requires -RunAsAdministrator
$ErrorActionPreference='Continue'
function Instalar($nome,$id){ Write-Host "`n== $nome ==" -ForegroundColor Cyan; winget install --id $id -e --accept-package-agreements --accept-source-agreements --silent }
# Essenciais pedidos + sugestões
Instalar '.NET Framework 4.8.1' 'Microsoft.DotNet.Framework.DeveloperPack_4'
Instalar '.NET 8 Desktop' 'Microsoft.DotNet.DesktopRuntime.8'
Instalar 'DirectX' 'Microsoft.DirectX'
Instalar 'Java (Temurin 21)' 'EclipseAdoptium.Temurin.21.JRE'
Instalar 'Visual C++ 2015-2022 x64' 'Microsoft.VCRedist.2015+.x64'
Instalar 'Visual C++ 2015-2022 x86' 'Microsoft.VCRedist.2015+.x86'
Write-Host "`nConcluído. Reinicia se pedir." -ForegroundColor Green
Read-Host 'Enter para sair'
