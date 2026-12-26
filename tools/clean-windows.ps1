#Requires -RunAsAdministrator
$ErrorActionPreference='SilentlyContinue'
$Host.UI.RawUI.WindowTitle='clean-windows'
Write-Host '=== clean-windows ===' -ForegroundColor Cyan
Write-Host 'Limpeza segura: temporarios, reciclagem, caches do Windows. NAO mexe em browsers/passwords e NAO fecha browsers abertos.'
function SizeMB($p){ if(Test-Path $p){ [math]::Round(((Get-ChildItem $p -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum/1MB),1) } else {0} }
function Clean($p){ if(Test-Path $p){ Get-ChildItem $p -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue } }
$steps=@(
 @{n='Temporarios do utilizador'; p=$env:TEMP},
 @{n='Temporarios do Windows (C:\Windows\Temp)'; p="$env:SystemRoot\Temp"},
 @{n='Prefetch (C:\Windows\Prefetch)'; p="$env:SystemRoot\Prefetch"},
 @{n='Cache Windows Update (download)'; p="$env:SystemRoot\SoftwareDistribution\Download"},
 @{n='Delivery Optimization'; p="$env:SystemRoot\ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache"},
 @{n='Relatorios de erro'; p="$env:ProgramData\Microsoft\Windows\WER\ReportArchive"},
 @{n='Crash dumps'; p="$env:LOCALAPPDATA\CrashDumps"},
 @{n='Miniaturas (thumbnails)'; p="$env:LOCALAPPDATA\Microsoft\Windows\Explorer"},
 @{n='Reciclagem'; p='RECYCLE'},
 @{n='DNS cache'; p='DNS'}
)
$total=$steps.Count; $freed=0
for($i=0;$i -lt $total;$i++){
 $s=$steps[$i]; $pct=[math]::Round((($i)/$total)*100)
 Write-Progress -Activity 'clean-windows' -Status "$($s.n) - $pct%" -PercentComplete $pct
 $bar=('█'*[math]::Round($pct/5)).PadRight(20,'░'); Write-Host "[$bar] $pct%  $($s.n)" -ForegroundColor Cyan
 if($s.p -eq 'RECYCLE'){ Clear-RecycleBin -Force -ErrorAction SilentlyContinue }
 elseif($s.p -eq 'DNS'){ ipconfig /flushdns | Out-Null }
 elseif($s.n -like 'Miniaturas*'){ Get-ChildItem $s.p -Filter 'thumbcache*.db' -Force | Remove-Item -Force -ErrorAction SilentlyContinue }
 else { $before=SizeMB $s.p; Clean $s.p; $after=SizeMB $s.p; $d=[math]::Max(0,$before-$after); $freed+=$d; Write-Host "   libertado ~$d MB" }
}
Write-Progress -Activity 'clean-windows' -Status '100%' -PercentComplete 100
Write-Host "[100%] Feito. Libertado aprox. $([math]::Round($freed,1)) MB (sem contar reciclagem)." -ForegroundColor Green
Read-Host 'Enter para sair'
