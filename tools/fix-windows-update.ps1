#Requires -RunAsAdministrator
$ErrorActionPreference='Continue'
$Host.UI.RawUI.WindowTitle='fix-windows-update'
Write-Host '=== fix-windows-update ===' -ForegroundColor Cyan
Write-Host 'Para servicos, renomeia cache (backup), DISM + SFC, religa e procura updates.'
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss'
foreach($s in 'wuauserv','bits','cryptsvc','msiserver'){ Write-Host "Parar $s..."; Stop-Service $s -Force -ErrorAction SilentlyContinue }
Start-Sleep 2
foreach($p in "$env:SystemRoot\SoftwareDistribution","$env:SystemRoot\System32\catroot2"){
  if(Test-Path $p){ $bak="$p.bak-$stamp"; Write-Host "Renomear $p -> $bak"; Rename-Item $p $bak -ErrorAction SilentlyContinue }
}
Write-Host 'DISM RestoreHealth (pode demorar)...' -ForegroundColor Yellow
DISM /Online /Cleanup-Image /RestoreHealth
Write-Host 'SFC scannow...' -ForegroundColor Yellow
sfc /scannow
foreach($s in 'cryptsvc','bits','wuauserv','msiserver'){ Write-Host "Iniciar $s..."; Start-Service $s -ErrorAction SilentlyContinue }
Write-Host 'A procurar atualizacoes...' -ForegroundColor Green
try{ UsoClient StartScan }catch{}
try{ (New-Object -ComObject Microsoft.Update.AutoUpdate).DetectNow() }catch{}
Write-Host 'Feito. Abre Definicoes > Windows Update e ve se ja procura. Reinicia se pedir.'
Read-Host 'Enter para sair'
