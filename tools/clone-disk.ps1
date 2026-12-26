#Requires -RunAsAdministrator
$ErrorActionPreference='Stop'
$Host.UI.RawUI.WindowTitle='Clone Disk - NR Informatica v1.0 beta'; $Host.UI.RawUI.BackgroundColor='DarkBlue'; Clear-Host
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  Clone Disk - NR Informatica' -ForegroundColor Yellow
Write-Host '  Versao 1.0 beta' -ForegroundColor Green
Write-Host '========================================' -ForegroundColor Cyan
Write-Host 'ATENCAO: vai ser TUDO apagado no disco de destino. Tem cuidado e confirma bem o modelo e tamanho!' -ForegroundColor Red
Write-Host 'Nota: clonar o disco do Windows a correr pode dar copia inconsistente; ideal e offline.'
$disks=Get-Disk | Sort-Object Number
$disks | ForEach-Object {
 $gb=[math]::Round($_.Size/1GB,1)
 Write-Host ("Disco {0}: {1} | {2} GB | {3} | Serie:{4} | Boot:{5} Sistema:{6}" -f $_.Number,$_.FriendlyName,$gb,$_.BusType,$_.SerialNumber,$_.IsBoot,$_.IsSystem)
 Get-Partition -DiskNumber $_.Number -ErrorAction SilentlyContinue | ForEach-Object { Write-Host ("   Particao {0}: {1} GB {2}" -f $_.PartitionNumber,[math]::Round($_.Size/1GB,1),$_.DriveLetter) }
}
$srcNum=[int](Read-Host 'Numero do disco ORIGEM (principal)')
$dstNum=[int](Read-Host 'Numero do disco DESTINO (vai ser apagado)')
if($srcNum -eq $dstNum){ throw 'Origem e destino iguais.' }
$src=Get-Disk -Number $srcNum; $dst=Get-Disk -Number $dstNum
if($dst.IsBoot -or $dst.IsSystem){ throw 'Destino e o disco do Windows. Recusado.' }
if($dst.Size -lt $src.Size){ Write-Host 'ERRO: Clonagem nao possivel. O disco de destino e inferior ao disco de origem.' -ForegroundColor Red; Read-Host 'Enter para sair'; exit }
Write-Host "ORIGEM : Disco $srcNum $($src.FriendlyName) $([math]::Round($src.Size/1GB,1)) GB" -ForegroundColor Green
Write-Host "DESTINO: Disco $dstNum $($dst.FriendlyName) $([math]::Round($dst.Size/1GB,1)) GB - SERA APAGADO" -ForegroundColor Red
$ok=Read-Host "Escreve exatamente o modelo do DESTINO para confirmar: $($dst.FriendlyName)"
if($ok.Trim() -ine $dst.FriendlyName.Trim()){ Write-Host 'Modelo nao confere. Cancelado, nada foi apagado.' -ForegroundColor Red; exit }
Clear-Disk -Number $dstNum -RemoveData -RemoveOEM -Confirm:$false -ErrorAction SilentlyContinue
$in=[IO.File]::OpenRead("\\.\PhysicalDrive$srcNum"); $out=[IO.File]::OpenWrite("\\.\PhysicalDrive$dstNum")
$buf=New-Object byte[] (4MB); $done=[int64]0; $total=$src.Size; $sw=[Diagnostics.Stopwatch]::StartNew()
try{ while(($read=$in.Read($buf,0,$buf.Length)) -gt 0){ $out.Write($buf,0,$read); $done+=$read; $pct=[math]::Round($done/$total*100); $bar=('█'*[math]::Round($pct/5)).PadRight(20,'░'); Write-Progress -Activity 'clone-disk' -Status "$pct%" -PercentComplete $pct; $bps=if($sw.Elapsed.TotalSeconds -gt 0){$done/$sw.Elapsed.TotalSeconds}else{0}; $vel=if($bps -ge 1GB){'{0:N2} GB/s' -f ($bps/1GB)}elseif($bps -ge 1MB){'{0:N0} MB/s' -f ($bps/1MB)}else{'{0:N0} KB/s' -f ($bps/1KB)}; Write-Host "`r[$bar] $pct%  $([math]::Round($done/1GB,1))/$([math]::Round($total/1GB,1)) GB  Velocidade de escrita: $vel   " -NoNewline } }
finally{ $in.Close(); $out.Close() }
Update-Disk -Number $dstNum -ErrorAction SilentlyContinue
$part=Get-Partition -DiskNumber $dstNum | Sort-Object Size -Descending | Select-Object -First 1
if($part){ try{ $max=(Get-PartitionSupportedSize -DiskNumber $dstNum -PartitionNumber $part.PartitionNumber).SizeMax; if($max -gt $part.Size){ Resize-Partition -DiskNumber $dstNum -PartitionNumber $part.PartitionNumber -Size $max; Write-Host 'Particao estendida automaticamente para todo o espaco.' -ForegroundColor Green } }catch{ Write-Host 'Nao foi possivel estender automaticamente.' -ForegroundColor Yellow } }
Write-Host "`n[████████████████████] 100% Clone terminado. Testa o arranque pelo destino." -ForegroundColor Green
Read-Host 'Enter para sair'
