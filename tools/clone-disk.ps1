if(-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Write-Host "ERRO: Abre o PowerShell como Administrador." -ForegroundColor Red; Read-Host "Enter"; exit}
$Host.UI.RawUI.WindowTitle='Clone Disk - NR Informatica v1.0.2 beta'; $Host.UI.RawUI.BackgroundColor='DarkBlue'; Clear-Host
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ' Clone Disk - NR Informatica' -ForegroundColor Yellow
Write-Host ' Versao 1.0.2 beta - Copyright 2026 NR Informatica' -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host 'ATENCAO: no destino vai ser TUDO apagado. Confirma modelo e tamanho!' -ForegroundColor Red
function Test-Health($disk,$block=$true){ try{ $pd=Get-PhysicalDisk | Where-Object SerialNumber -eq $disk.SerialNumber | Select-Object -First 1; if($pd){ $rc=$pd | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue; if($rc -and $null -ne $rc.Wear){ $health=100-$rc.Wear; Write-Host "Tipo: $($pd.MediaType) Interface: $($disk.BusType)" -ForegroundColor Cyan; if($rc.PowerOnHours){Write-Host "Horas de uso: $($rc.PowerOnHours) h" -ForegroundColor Cyan}; if($rc.Temperature){Write-Host "Temperatura: $($rc.Temperature) C" -ForegroundColor Cyan}; Write-Host "Saude do disco $($disk.FriendlyName): $health%" -ForegroundColor $(if($health -lt 70){'Red'}else{'Green'}); if($block -and $health -lt 70){ Write-Host 'ERRO: Saude abaixo de 70%. Clonagem nao permitida.' -ForegroundColor Red; Read-Host 'Enter para sair'; exit } } } }catch{} }
Get-Disk | Sort-Object @{Expression={-not ($_.IsBoot -or $_.IsSystem)}},Number | ForEach-Object { Write-Host ""; Write-Host "----------------------------------------" -ForegroundColor Cyan; Write-Host ("Disco {0}: {1} - {2} GB - {3} - Serie {4}" -f $_.Number,$_.FriendlyName,[math]::Round($_.Size/1GB,1),$_.BusType,$_.SerialNumber) -ForegroundColor $(if($_.IsBoot -or $_.IsSystem){'Red'}else{'White'}); if($_.IsBoot -or $_.IsSystem){Write-Host '*** DISCO DO SISTEMA ***' -ForegroundColor Red}; Test-Health $_ $false; Get-Partition -DiskNumber $_.Number -ErrorAction SilentlyContinue | ForEach-Object {  $v=if($_.DriveLetter){Get-Volume -DriveLetter $_.DriveLetter -ErrorAction SilentlyContinue}; Write-Host ("   Particao {0}: {1} GB {2} Livre {3} GB" -f $_.PartitionNumber,[math]::Round($_.Size/1GB,1),$_.DriveLetter,$(if($v){[math]::Round($v.SizeRemaining/1GB,1)}else{"-"})) -ForegroundColor Gray } }
Write-Host ''
Write-Host ''
Write-Host '1 - Clonar disco para disco' -ForegroundColor Cyan
Write-Host '2 - Criar imagem do disco (.nrimg) - BETA' -ForegroundColor Cyan
Write-Host '3 - Restaurar imagem para disco - BETA' -ForegroundColor Cyan
Write-Host 'X - Sair' -ForegroundColor Yellow
$mode=Read-Host 'Escolhe opcao (1/2/3/X)'; if($mode -eq 'X' -or $mode -eq 'x'){exit}
function Copy-Stream($in,$out,$total){ $buf=New-Object byte[] (4MB); $done=[int64]0; $sw=[Diagnostics.Stopwatch]::StartNew(); try{ while(($read=$in.Read($buf,0,$buf.Length)) -gt 0){ $out.Write($buf,0,$read); $done+=$read; $pct=[math]::Round($done/$total*100); $bar=('#'*[math]::Round($pct/5)).PadRight(20,'-'); Write-Progress -Activity 'Clone Disk NR' -Status "$pct%" -PercentComplete $pct; $bps=if($sw.Elapsed.TotalSeconds -gt 0){$done/$sw.Elapsed.TotalSeconds}else{0}; $vel=if($bps -ge 1GB){'{0:N2} GB/s' -f ($bps/1GB)}elseif($bps -ge 1MB){'{0:N0} MB/s' -f ($bps/1MB)}else{'{0:N0} KB/s' -f ($bps/1KB)}; Write-Host "`r[$bar] $pct% $([math]::Round($done/1GB,1))/$([math]::Round($total/1GB,1)) GB Velocidade de escrita: $vel ETA $([TimeSpan]::FromSeconds($(if($bps -gt 0){($total-$done)/$bps}else{0})).ToString('hh\:mm\:ss'))   " -NoNewline } } finally{ $in.Close(); $out.Close(); Write-Host "`n=== RESUMO FINAL ===" -ForegroundColor Green; Write-Host "Copiado: $([math]::Round($done/1GB,1)) GB" -ForegroundColor Green; Write-Host "Tempo total: $($sw.Elapsed.ToString('hh\:mm\:ss'))" -ForegroundColor Cyan } }
function Extend-Dest($n){ Update-Disk -Number $n -ErrorAction SilentlyContinue; $part=Get-Partition -DiskNumber $n | Sort-Object Size -Descending | Select-Object -First 1; if($part){ try{ $max=(Get-PartitionSupportedSize -DiskNumber $n -PartitionNumber $part.PartitionNumber).SizeMax; if($max -gt $part.Size){ Resize-Partition -DiskNumber $n -PartitionNumber $part.PartitionNumber -Size $max; Write-Host "`nParticao estendida automaticamente." -ForegroundColor Green } }catch{} } }
if($mode -eq '2'){
 $srcNum=[int](Read-Host 'Numero do disco de ORIGEM'); $src=Get-Disk -Number $srcNum; Test-Health $src
 $img=Read-Host 'Caminho da imagem a criar (ex D:\backup.nrimg)'
 Write-Host "ORIGEM: $($src.FriendlyName) -> $img" -ForegroundColor Green
 Copy-Stream ([IO.File]::OpenRead("\\.\PhysicalDrive$srcNum")) ([IO.File]::Create($img)) $src.Size
 Write-Host "`n100% Imagem criada: $img" -ForegroundColor Green
} elseif($mode -eq '3'){
 $img=Read-Host 'Caminho da imagem a restaurar (ex D:\backup.nrimg)'; $len=(Get-Item $img).Length
 $dstNum=[int](Read-Host 'Numero do disco de DESTINO'); $dst=Get-Disk -Number $dstNum; Test-Health $dst
 if($dst.IsBoot -or $dst.IsSystem){ throw 'Destino e o disco do Windows. Recusado.' }
 if($dst.Size -lt $len){ Write-Host 'ERRO: Restauro nao possivel. Disco destino inferior a imagem.' -ForegroundColor Red; Read-Host 'Enter'; exit }
 Write-Host "DESTINO: $($dst.FriendlyName) - SERA APAGADO" -ForegroundColor Red
 $ok=Read-Host "Escreve exatamente o modelo do DESTINO: $($dst.FriendlyName)"; if($ok.Trim() -ine $dst.FriendlyName.Trim()){ Write-Host 'Cancelado.' -ForegroundColor Red; exit }
 Clear-Disk -Number $dstNum -RemoveData -RemoveOEM -Confirm:$false -ErrorAction SilentlyContinue
 Copy-Stream ([IO.File]::OpenRead($img)) ([IO.File]::OpenWrite("\\.\PhysicalDrive$dstNum")) $len
 Extend-Dest $dstNum; Write-Host "`n100% Restauro terminado." -ForegroundColor Green
} else {
 $srcNum=[int](Read-Host 'Numero do disco de ORIGEM'); $dstNum=[int](Read-Host 'Numero do disco de DESTINO')
 if($srcNum -eq $dstNum){ throw 'Origem e destino iguais.' }
 $src=Get-Disk -Number $srcNum; $dst=Get-Disk -Number $dstNum; Test-Health $src; Test-Health $dst; Test-Health $dst
 if($dst.IsBoot -or $dst.IsSystem){ throw 'Destino e o disco do Windows. Recusado.' }
 if($dst.Size -lt $src.Size){ Write-Host 'ERRO: Clonagem nao possivel. O disco de destino e inferior ao disco de origem.' -ForegroundColor Red; Read-Host 'Enter'; exit }
 Write-Host "ORIGEM: $($src.FriendlyName)" -ForegroundColor Green; Write-Host "DESTINO: $($dst.FriendlyName) - SERA APAGADO" -ForegroundColor Red
 $ok=Read-Host "Escreve exatamente o modelo do DESTINO: $($dst.FriendlyName)"; if($ok.Trim() -ine $dst.FriendlyName.Trim()){ Write-Host 'Cancelado, nada apagado.' -ForegroundColor Red; exit }
 Clear-Disk -Number $dstNum -RemoveData -RemoveOEM -Confirm:$false -ErrorAction SilentlyContinue
 Copy-Stream ([IO.File]::OpenRead("\\.\PhysicalDrive$srcNum")) ([IO.File]::OpenWrite("\\.\PhysicalDrive$dstNum")) $src.Size
 Extend-Dest $dstNum; Write-Host "`n100% Clone terminado." -ForegroundColor Green
}
[console]::Beep(880,300); [console]::Beep(1320,400); Read-Host 'Enter para sair'
