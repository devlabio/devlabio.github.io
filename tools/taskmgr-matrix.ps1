#Requires -RunAsAdministrator
$Host.UI.RawUI.WindowTitle='TASK MANAGER // MATRIX EDITION'
while($true){
$Interval=1;$InitDone='1';$SelfPid=$PID;$OutPath=Join-Path $env:TEMP 'taskmgr_matrix_tick.txt'
$os = Get-CimInstance Win32_OperatingSystem -EA SilentlyContinue
$cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -EA SilentlyContinue
$rel = if($cv -and $cv.DisplayVersion){ $cv.DisplayVersion }else{ '' }
$ubr = if($cv -and ($null -ne $cv.UBR)){ '.' + $cv.UBR }else{ '' }
$arch = if($os -and $os.OSArchitecture){ ' ' + $os.OSArchitecture }else{ '' }
$winVer = if($os){ ($os.Caption -replace '^Microsoft ','').Trim() + $(if($rel){' ' + $rel}else{''}) + ' (Build ' + $os.BuildNumber + $ubr + ')' + $arch }else{'Windows'}
$cs = Get-CimInstance Win32_ComputerSystem -EA SilentlyContinue
$bb = Get-CimInstance Win32_BaseBoard -EA SilentlyContinue
$mfg = if($cs -and $cs.Manufacturer){ ($cs.Manufacturer -replace '\s+',' ').Trim() }else{ '' }
$mdl = if($cs -and $cs.Model){ ($cs.Model -replace '\s+',' ').Trim() }else{ '' }
if(-not $mdl -or $mdl -like '*Product Name*' -or $mdl -like '*filled*' -or $mdl -like '*Default string*'){ if($bb -and $bb.Product){ $mdl = ($bb.Product -replace '\s+',' ').Trim() } }
$machineModel = ($mfg + ' ' + $mdl).Trim()
if(-not $machineModel){ $machineModel = $env:COMPUTERNAME }
$monList = @()
try {
  Add-Type -AssemblyName System.Windows.Forms -EA Stop
  $screens = @([System.Windows.Forms.Screen]::AllScreens)
  $i = 1
  foreach($sc in $screens){
    $tag = if($sc.Primary){ 'MAIN' }else{ ('MON' + $i) }
    $monList += ('{0}:{1}x{2}' -f $tag,$sc.Bounds.Width,$sc.Bounds.Height)
    $i++
  }
} catch {}
if($monList.Count -eq 0){
  $vGpus = Get-CimInstance Win32_VideoController -EA SilentlyContinue | Where-Object { $_.CurrentHorizontalResolution -gt 0 -and $_.CurrentVerticalResolution -gt 0 }
  foreach($vg in $vGpus){ $monList += ('{0}x{1}' -f $vg.CurrentHorizontalResolution,$vg.CurrentVerticalResolution) }
}
$monStr = if($monList.Count -gt 0){ ($monList -join ' / ') }else{ 'N/A' }
$cpuObj = Get-CimInstance Win32_Processor -EA SilentlyContinue | Select-Object -First 1
$cpuName = if($cpuObj -and $cpuObj.Name){ ($cpuObj.Name -replace '\s+',' ').Trim() }else{'CPU'}
$cpu = (Get-CimInstance Win32_Processor -EA SilentlyContinue | Measure-Object LoadPercentage -Average).Average
$cpu = if($cpu -ne $null){[math]::Round($cpu,1)}else{0}
$cpuClk = if($cpuObj){$cpuObj.CurrentClockSpeed}else{0}
$cpuTemp = 'N/A'
try {
  $tz = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -EA SilentlyContinue | Select-Object -First 1
  if($tz -and $tz.CurrentTemperature){
    $c = [math]::Round(($tz.CurrentTemperature/10.0)-273.15,1)
    if($c -gt 0 -and $c -lt 125){$cpuTemp = ([string]::Format('{0:N1}C',$c))}
  }
} catch {}
$gpu = Get-CimInstance Win32_VideoController -EA SilentlyContinue | Sort-Object AdapterRAM -Descending | Select-Object -First 1
$gpuName = if($gpu -and $gpu.Name){ ($gpu.Name -replace '\s+',' ').Trim() }else{'GPU'}
$gpuVram = if($gpu -and $gpu.AdapterRAM -gt 0){[math]::Round($gpu.AdapterRAM/1GB,1)}else{0}
$gpuTemp = 'N/A'
$gpu3D = 0; $gpuDec = 0
try {
  $c = (Get-Counter '\GPU Engine(*)\Utilization Percentage' -EA SilentlyContinue).CounterSamples
  if($c){
    $s3d = ($c | Where-Object {$_.InstanceName -match 'engtype_3D'} | Measure-Object CookedValue -Sum).Sum
    $sdec = ($c | Where-Object {$_.InstanceName -match 'engtype_VideoDecode'} | Measure-Object CookedValue -Sum).Sum
    if($s3d -ne $null){$gpu3D = [math]::Min(100,[math]::Round([double]$s3d,1))}
    if($sdec -ne $null){$gpuDec = [math]::Min(100,[math]::Round([double]$sdec,1))}
  }
} catch {}
$ramTot = if($os){[math]::Round($os.TotalVisibleMemorySize/1MB,1)}else{0}
$ramFree = if($os){[math]::Round($os.FreePhysicalMemory/1MB,1)}else{0}
$ramUsed = [math]::Max(0,[math]::Round($ramTot-$ramFree,1))
$ramPct = if($ramTot -gt 0){[math]::Round(($ramUsed/$ramTot)*100,1)}else{0}
function Bar([double]$pct,[string]$label=''){
  $p=[math]::Max(0,[math]::Min(100,$pct))
  $w=32
  $n=[int][math]::Round(($p/100.0)*$w)
  $chars=('#'*$n)+('.'*($w-$n))
  if($label){
    $t=$label
    if($t.Length -gt $w){$t=$t.Substring(0,$w)}
    $start=[int][math]::Floor(($w-$t.Length)/2)
    $arr=$chars.ToCharArray()
    for($i=0;$i -lt $t.Length;$i++){$arr[$start+$i]=$t[$i]}
    $chars=(-join $arr)
  }
  '['+$chars+']'
}
$diskLines = @()
try {
  $disks = Get-CimInstance -Namespace root\Microsoft\Windows\Storage -ClassName MSFT_Disk -EA SilentlyContinue | Sort-Object Number
  $phys  = Get-CimInstance -Namespace root\Microsoft\Windows\Storage -ClassName MSFT_PhysicalDisk -EA SilentlyContinue
  $parts = Get-CimInstance -Namespace root\Microsoft\Windows\Storage -ClassName MSFT_Partition -EA SilentlyContinue
  $vols  = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" -EA SilentlyContinue
  $volMap = @{}; foreach($v in $vols){ if($v.DeviceID){ $volMap[$v.DeviceID.ToUpper()] = $v } }
  foreach($d in $disks){
    $idx = [int]$d.Number
    $pd = $phys | Where-Object { [int]$_.DeviceId -eq $idx } | Select-Object -First 1
    $kind = ''
    if($d.BusType -eq 17 -or ($pd -and $pd.BusType -eq 17)){ $kind = 'NVMe' }
    elseif($pd){
      switch([int]$pd.MediaType){
        4 { $kind = 'SSD' }
        3 { $kind = 'HDD' }
        default { if($d.BusType -eq 11){ $kind = 'SSD' } }
      }
    }
    if(-not $kind){ continue }
    $dParts = $parts | Where-Object { [int]$_.DiskNumber -eq $idx -and $null -ne $_.DriveLetter -and [int]$_.DriveLetter -gt 64 }
    $letters = @(); $uGB = 0.0; $tGB = 0.0
    foreach($dp in $dParts){
      $ltr = ([string][char][int]$dp.DriveLetter).ToUpper() + ':'
      if($letters -notcontains $ltr){ $letters += $ltr }
      if($volMap.ContainsKey($ltr)){
        $vv = $volMap[$ltr]
        $vt = [double]$vv.Size / 1GB
        $vf = [double]$vv.FreeSpace / 1GB
        $tGB += $vt; $uGB += [math]::Max(0.0,($vt - $vf))
      }
    }
    if($tGB -le 0 -and $d.Size -gt 0){ $tGB = [double]$d.Size / 1GB }
    $pct = if($tGB -gt 0){ [math]::Min(100,[math]::Max(0,[math]::Round(($uGB/$tGB)*100,1))) }else{ 0 }
    $lbl = [string]::Format('{0:N1}%%',$pct)
    $ltrStr = if($letters.Count -gt 0){ ($letters -join ',') }else{ '--' }
    $model = if($d.FriendlyName){ ($d.FriendlyName -replace '\s+',' ').Trim() }elseif($pd -and $pd.FriendlyName){ ($pd.FriendlyName -replace '\s+',' ').Trim() }else{ 'Disco' }
    $diskLines += [string]::Format('  {0,-4} #{1} [{2,-7}] : {3}  ({4:N1}/{5:N1} GB)  {6}',$kind,$idx,$ltrStr,(Bar $pct $lbl),$uGB,$tGB,$model)
  }
} catch {}
if($diskLines.Count -eq 0){ $diskLines = @('  DISCO     : (nenhum HDD/SSD/NVMe detetado)') }
$procsAll = Get-Process -EA SilentlyContinue
$procs = $procsAll.Count
$nic = Get-NetAdapterStatistics -EA SilentlyContinue | Where-Object {$_.ReceivedBytes -gt 0 -or $_.SentBytes -gt 0}
$rx = ($nic | Measure-Object ReceivedBytes -Sum).Sum; if(-not $rx){$rx = 0}
$tx = ($nic | Measure-Object SentBytes -Sum).Sum; if(-not $tx){$tx = 0}
$now = [Environment]::TickCount64
$prevFile = Join-Path $env:TEMP 'taskmgr_net.state'
$rxMbps = 0; $txMbps = 0; $totMbps = 0
if(Test-Path $prevFile){
  $parts = (Get-Content $prevFile -EA SilentlyContinue) -split ','
  if($parts.Count -eq 3){
    $pRx = [int64]$parts[0]; $pTx = [int64]$parts[1]; $pTick = [int64]$parts[2]
    $dt = [math]::Max(0.2,($now-$pTick)/1000.0)
    if($rx -ge $pRx){ $rxMbps = [math]::Round((($rx-$pRx)*8)/1e6/$dt,2) }
    if($tx -ge $pTx){ $txMbps = [math]::Round((($tx-$pTx)*8)/1e6/$dt,2) }
    $totMbps = [math]::Round($rxMbps+$txMbps,2)
  }
}
"$rx,$tx,$now" | Set-Content $prevFile -NoNewline
$parentCmd = 0
try { $p = Get-CimInstance Win32_Process -Filter ('ProcessId='+$PID) -EA SilentlyContinue; if($p -and $p.ParentProcessId){$parentCmd = [int]$p.ParentProcessId} } catch {}
$apps = $procsAll | Where-Object { $_.MainWindowHandle -ne 0 -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) -and $_.ProcessName -notin @('ApplicationFrameHost','TextInputHost') -and -not ($_.ProcessName -eq 'cmd' -and ($_.Id -eq $SelfPid -or $_.Id -eq $parentCmd -or $_.MainWindowTitle -like '*TASK MANAGER // MATRIX EDITION*')) } | Group-Object ProcessName | Sort-Object Name
$appRows = @()
if($apps.Count -eq 0){ $appRows = @('  (nenhuma janela de aplicacao detetada)') } else {
  foreach($g in ($apps | Select-Object -First 22)){
    $ramMB = [math]::Round((($g.Group | Measure-Object WorkingSet64 -Sum).Sum)/1MB,0)
    $title = ($g.Group | Select-Object -First 1).MainWindowTitle
    if($title.Length -gt 76){$title = $title.Substring(0,73)+'...'}
    $appRows += [string]::Format('  {0,-26} {1,6} MB   {2}',$g.Name,$ramMB,$title)
  }
}
$gpuPeak = [math]::Max($gpu3D,$gpuDec)
$cpuLbl = [string]::Format('{0:N1}%%',$cpu)
$gpuLbl = [string]::Format('{0:N1}%%',$gpuPeak)
$ramLbl = [string]::Format('{0:N1}%%',$ramPct)
$cols = 136
$sep = '=' * $cols
$dash = '-' * $cols
$lines = @(
  $sep,
  ('  OS        : [ ' + $winVer + ' ]'),
  ('  MAQUINA   : [ ' + $machineModel + ' ]   ECRAS: ' + $monStr),
  $dash,
  [string]::Format('  CPU       : {0}  {1} MHz  Temp:{2}  ({3})',(Bar $cpu $cpuLbl),$cpuClk,$cpuTemp,$cpuName),
  [string]::Format('  GPU       : {0}  3D:{1,5:N1}%%  DEC:{2,5:N1}%%  VRAM:{3,4:N1}GB  Temp:{4}  ({5})',(Bar $gpuPeak $gpuLbl),$gpu3D,$gpuDec,$gpuVram,$gpuTemp,$gpuName),
  [string]::Format('  RAM       : {0}  ({1:N1} / {2:N1} GB)',(Bar $ramPct $ramLbl),$ramUsed,$ramTot),
  $dash
)
$lines += $diskLines
$lines += @(
  $dash,
  [string]::Format('  REDE      : {0,7:N2} Mbps total   (DL: {1,6:N2} Mbps / UL: {2,6:N2} Mbps)',$totMbps,$rxMbps,$txMbps),
  [string]::Format('  PROCESSOS : {0} ativos   /   APPS ABERTAS: {1}',$procs,$apps.Count),
  $dash,
  '  APLICACOES ABERTAS (ENTRADA/SAIDA AO VIVO):'
)
$lines += $appRows
$lines += $sep
$footer = [string]::Format('  Intervalo : {0}s (tempo real)   /   Ctrl+C para parar',$Interval)
$badge = @(' .---. ',' (o o) ',' /   \ ')
$badgeW = 7
$pad = [math]::Max(2,$cols - $footer.Length - $badgeW - 2)
$lines += ($footer + (' ' * $pad) + $badge[0])
$lines += ((' ' * ($cols - $badgeW - 2)) + $badge[1])
$lines += ((' ' * ($cols - $badgeW - 2)) + $badge[2])
$targetLines = [math]::Max(22,$lines.Count+2)
try {
  $raw = $Host.UI.RawUI; $buf = $raw.BufferSize; $win = $raw.WindowSize
  if($buf.Width -ne $cols -or $buf.Height -lt $targetLines){ $buf.Width = $cols; $buf.Height = [math]::Max($targetLines,200); $raw.BufferSize = $buf }
  $win.Width = $cols; $win.Height = [math]::Min($targetLines,$raw.MaxWindowSize.Height); $raw.WindowSize = $win
} catch {}
[System.IO.File]::WriteAllLines($OutPath, [string[]]$lines, (New-Object System.Text.UTF8Encoding($false)))
if($InitDone -ne '1'){
  try {
    Add-Type -Name WinConsole -Namespace Native -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow(); [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd,int X,int Y,int nWidth,int nHeight,bool bRepaint); [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd,out RECT lpRect); [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex); [StructLayout(LayoutKind.Sequential)] public struct RECT{public int Left;public int Top;public int Right;public int Bottom;}' -EA SilentlyContinue
    $hwnd = [Native.WinConsole]::GetConsoleWindow()
    if($hwnd -ne [IntPtr]::Zero){
      $rect = New-Object Native.WinConsole+RECT
      [Native.WinConsole]::GetWindowRect($hwnd,[ref]$rect)|Out-Null
      $w = $rect.Right-$rect.Left; $h = $rect.Bottom-$rect.Top
      $sw = [Native.WinConsole]::GetSystemMetrics(0); $sh = [Native.WinConsole]::GetSystemMetrics(1)
      $x = [math]::Max(0,[int](($sw-$w)/2)); $y = [math]::Max(0,[int](($sh-$h)/2))
      [Native.WinConsole]::MoveWindow($hwnd,$x,$y,$w,$h,$true)|Out-Null
    }
  } catch {}
}
Start-Sleep 1; Clear-Host; Get-Content $OutPath
}
