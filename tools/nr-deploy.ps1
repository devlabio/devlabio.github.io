# NR Deploy 1.0 beta - NR Informatica
# Preparacao completa do PC do cliente. Versao beta: testar primeiro numa maquina de teste/virtual.
# Texto sem acentos de proposito: o script corre via irm|iex no Windows PowerShell 5.1 e assim
# a codificacao nunca parte as mensagens. O relatorio HTML/PDF usa entidades HTML para acentos.
# Ativacao do Windows: apenas aviso. Nunca inclui nem chama ferramentas de ativacao nao oficiais.
# Drivers (SDI): abordagem conservadora. Os valores de -filters do SDI para "so em falta" nao
# estao documentados de forma fiavel na pagina oficial, por isso o SDI so e aberto quando ha
# dispositivos em falta/nao reconhecidos, em modo grafico, para selecionar apenas esses.
# Nao atualiza drivers que ja funcionam em modo automatico. Confirmar no teste beta.
param([switch]$Resume)
$ErrorActionPreference = 'Continue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$script:Version = '1.0 beta'
$script:ScriptUrl = 'https://devlabio.github.io/tools/nr-deploy.ps1'
$script:BaseDir = 'C:\NRDeploy'
$script:LogFile = Join-Path $script:BaseDir 'nr-deploy.log'
$script:StateFile = Join-Path $script:BaseDir 'estado.json'
$script:Installed = New-Object System.Collections.ArrayList
$script:Warnings = New-Object System.Collections.ArrayList
$script:Errors = New-Object System.Collections.ArrayList
$script:MachineInfo = New-Object System.Collections.ArrayList
$script:ClientName = ''
$script:FreedMB = 0
$script:RebootPending = $false
New-Item -ItemType Directory -Force -Path $script:BaseDir | Out-Null
function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
if (-not (Test-Admin)) {
  Add-Type -AssemblyName System.Windows.Forms
  [void][System.Windows.Forms.MessageBox]::Show('O NR Deploy precisa de ser executado como administrador. Vai ser pedida elevacao (UAC). Aceite para continuar.', 'NR Deploy - NR Informatica')
  try {
    $local = Join-Path $script:BaseDir 'nr-deploy.ps1'
    Invoke-WebRequest -Uri $script:ScriptUrl -OutFile $local -UseBasicParsing
    Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$local`""
  } catch {
    [void][System.Windows.Forms.MessageBox]::Show('Nao foi possivel pedir elevacao. Abra o PowerShell como administrador e execute novamente o comando.', 'NR Deploy - NR Informatica')
  }
  return
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
function Write-Log([string]$Msg) {
  $line = '[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $Msg
  try { Add-Content -Path $script:LogFile -Value $line -Encoding UTF8 } catch {}
  if ($script:LogBox) { $script:LogBox.AppendText($line + "`r`n"); $script:LogBox.SelectionStart = $script:LogBox.TextLength; $script:LogBox.ScrollToCaret() }
  [System.Windows.Forms.Application]::DoEvents()
}
function Add-Warn([string]$Msg) { [void]$script:Warnings.Add($Msg); Write-Log ('AVISO: ' + $Msg) }
function Add-Err([string]$Msg) { [void]$script:Errors.Add($Msg); Write-Log ('ERRO: ' + $Msg) }
function Add-Done([string]$Msg) { [void]$script:Installed.Add($Msg); Write-Log ('OK: ' + $Msg) }
function Format-GB($Bytes) { if ($null -eq $Bytes) { return 'n/d' }; return ('{0:N1} GB' -f ($Bytes / 1GB)) }
function Wait-ProcessUI($Proc) { while (-not $Proc.HasExited) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 250 }; return $Proc.ExitCode }
function Invoke-Download([string]$Url, [string]$Out) { Write-Log ('A descarregar: ' + $Url); Invoke-WebRequest -Uri $Url -OutFile $Out -UseBasicParsing -ErrorAction Stop }
function New-RestorePoint([string]$Desc) {
  try {
    Enable-ComputerRestore -Drive "$env:SystemDrive\" -ErrorAction SilentlyContinue
    Checkpoint-Computer -Description $Desc -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop
    Add-Done ('Ponto de restauro criado: ' + $Desc)
  } catch { Add-Warn ('Nao foi possivel criar ponto de restauro (' + $Desc + '): ' + $_.Exception.Message) }
}
function Save-State([int]$NextPhase) {
  $state = @{ Client = $script:ClientName; Optimize = [bool]$script:OptCheck.Checked; NextPhase = $NextPhase; Installed = @($script:Installed); Warnings = @($script:Warnings); Errors = @($script:Errors); Machine = @($script:MachineInfo) }
  $state | ConvertTo-Json -Depth 4 | Set-Content -Path $script:StateFile -Encoding UTF8
}
function Install-Winget([string]$Name, [string]$Id) {
  $winget = (Get-Command winget.exe -ErrorAction SilentlyContinue).Source
  if (-not $winget) { Add-Err ($Name + ': winget nao encontrado (instale o App Installer da Microsoft Store).'); return $false }
  Write-Log ('A instalar/verificar ' + $Name + ' (' + $Id + ')...')
  $out = Join-Path $env:TEMP ('winget-' + ($Id -replace '[^A-Za-z0-9]','_') + '.log')
  $args = 'install --id ' + $Id + ' -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity'
  try {
    $p = Start-Process $winget -ArgumentList $args -PassThru -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError ($out + '.err')
    $code = Wait-ProcessUI $p
    if ($code -eq 0) { Add-Done ($Name + ' instalado/atualizado via winget.'); return $true }
    $txt = ''
    if (Test-Path $out) { $txt = Get-Content $out -Raw -ErrorAction SilentlyContinue }
    if ($txt -match 'already installed|No available upgrade|No newer package') { Add-Done ($Name + ' ja estava instalado.'); return $true }
    Add-Err ($Name + ': winget terminou com codigo ' + $code + '. Ver log em ' + $out); return $false
  } catch { Add-Err ($Name + ': ' + $_.Exception.Message); return $false }
}
function Install-List($Items, [string]$PhaseName) {
  $i = 0
  foreach ($item in $Items) {
    $i++
    Set-PhaseProgress ([int](($i - 1) * 100 / $Items.Count)) ($PhaseName + ': ' + $item.Name + ' (' + $i + '/' + $Items.Count + ')')
    [void](Install-Winget $item.Name $item.Id)
  }
  Set-PhaseProgress 100 ($PhaseName + ': concluido')
}
function Get-MachineChecks {
  Write-Log 'Verificacao inicial da maquina...'
  $cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
  $os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
  $cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1
  $lines = @()
  if ($cs) { $lines += ('Maquina: ' + $cs.Manufacturer + ' ' + $cs.Model + ' (' + $env:COMPUTERNAME + ')') }
  if ($os) { $lines += ('Windows: ' + $os.Caption + ' build ' + $os.BuildNumber) }
  if ($cpu) { $lines += ('Processador: ' + $cpu.Name.Trim()) }
  if ($cs) { $lines += ('RAM: ' + (Format-GB $cs.TotalPhysicalMemory)) }
  try {
    Get-PhysicalDisk -ErrorAction Stop | ForEach-Object { $lines += ('Disco: ' + $_.FriendlyName + ' ' + $_.MediaType + ' ' + (Format-GB $_.Size) + ' - estado: ' + $_.HealthStatus) ; if ($_.HealthStatus -ne 'Healthy') { Add-Warn ('Disco ' + $_.FriendlyName + ' com estado ' + $_.HealthStatus + '. Verificar antes de entregar.') } }
  } catch { $lines += 'Disco: estado nao obtido.' }
  $vol = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'" -ErrorAction SilentlyContinue
  if ($vol) { $lines += ('Espaco livre em ' + $env:SystemDrive + ' ' + (Format-GB $vol.FreeSpace) + ' de ' + (Format-GB $vol.Size)) }
  $bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($bat) {
    $b = 'Bateria: ' + $bat.EstimatedChargeRemaining + '% (estado ' + $bat.BatteryStatus + ')'
    try {
      $full = (Get-CimInstance -Namespace root\WMI -ClassName BatteryFullChargedCapacity -ErrorAction Stop | Select-Object -First 1).FullChargedCapacity
      $design = (Get-CimInstance -Namespace root\WMI -ClassName BatteryStaticData -ErrorAction Stop | Select-Object -First 1).DesignedCapacity
      if ($full -and $design) { $b += '; saude aprox. ' + [int](100 * $full / $design) + '%' }
    } catch {}
    $lines += $b
  } else { $lines += 'Bateria: nao detetada (desktop ou sem bateria).' }
  try {
    $lic = Get-CimInstance SoftwareLicensingProduct -Filter "PartialProductKey IS NOT NULL" -ErrorAction Stop | Where-Object { $_.Name -match 'Windows' } | Select-Object -First 1
    if ($lic -and $lic.LicenseStatus -eq 1) { $lines += 'Ativacao do Windows: ativado.' }
    else { $lines += 'Ativacao do Windows: NAO ativado ou nao confirmado.'; Add-Warn 'Windows nao ativado/nao confirmado. Ativar apenas com a licenca do cliente, pela via oficial da Microsoft.' }
  } catch { $lines += 'Ativacao do Windows: nao foi possivel confirmar.'; Add-Warn 'Nao foi possivel confirmar a ativacao do Windows.' }
  $net = $false
  try { $r = Invoke-WebRequest -Uri 'https://www.microsoft.com' -Method Head -UseBasicParsing -TimeoutSec 10; $net = ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) } catch { $net = $false }
  if ($net) { $lines += 'Internet: OK.' } else { $lines += 'Internet: SEM ligacao detetada.'; Add-Warn 'Sem internet detetada. Updates, drivers e programas vao falhar ate haver ligacao.' }
  $lines += 'Administrador: sim.'
  foreach ($l in $lines) { [void]$script:MachineInfo.Add($l); Write-Log $l }
}
function Invoke-PhaseWindowsUpdate {
  Set-PhaseProgress -1 'Windows Update: a procurar atualizacoes de software (sem drivers)...'
  $session = New-Object -ComObject Microsoft.Update.Session
  $searcher = $session.CreateUpdateSearcher()
  # Type='Software' exclui updates de driver. BrowseOnly (opcionais) ficam de fora e sao listados.
  $result = $searcher.Search("IsInstalled=0 and Type='Software' and IsHidden=0")
  $toInstall = New-Object -ComObject Microsoft.Update.UpdateColl
  $optional = @()
  foreach ($u in $result.Updates) {
    if ($u.BrowseOnly) { $optional += $u.Title; continue }
    if (-not $u.EulaAccepted) { try { $u.AcceptEula() } catch {} }
    [void]$toInstall.Add($u); Write-Log ('Update encontrado: ' + $u.Title)
  }
  foreach ($t in $optional) { Add-Warn ('Update opcional/firmware apenas listado para decisao manual: ' + $t) }
  if ($toInstall.Count -eq 0) { Add-Done 'Windows Update: sem atualizacoes de software pendentes.'; return }
  Set-PhaseProgress -1 ('Windows Update: a descarregar ' + $toInstall.Count + ' atualizacao(oes)... (sem percentagem real)')
  $downloader = $session.CreateUpdateDownloader(); $downloader.Updates = $toInstall
  [void]$downloader.Download()
  $ready = New-Object -ComObject Microsoft.Update.UpdateColl
  foreach ($u in $toInstall) { if ($u.IsDownloaded) { [void]$ready.Add($u) } else { Add-Err ('Nao descarregou: ' + $u.Title) } }
  if ($ready.Count -eq 0) { return }
  Set-PhaseProgress -1 ('Windows Update: a instalar ' + $ready.Count + ' atualizacao(oes)... (sem percentagem real)')
  $installer = $session.CreateUpdateInstaller(); $installer.Updates = $ready; $installer.ForceQuiet = $true
  $res = $installer.Install()
  for ($i = 0; $i -lt $ready.Count; $i++) {
    $code = $res.GetUpdateResult($i).ResultCode
    if ($code -eq 2) { Add-Done ('Windows Update instalado: ' + $ready.Item($i).Title) }
    elseif ($code -eq 3) { Add-Warn ('Windows Update instalado com avisos: ' + $ready.Item($i).Title) }
    else { Add-Err ('Windows Update falhou (codigo ' + $code + '): ' + $ready.Item($i).Title) }
  }
  if ($res.RebootRequired) {
    $script:RebootPending = $true
    $answer = [System.Windows.Forms.MessageBox]::Show('O Windows Update pede reinicio. Reiniciar agora e retomar o NR Deploy automaticamente apos o login?', 'NR Deploy - NR Informatica', 'YesNo', 'Question')
    if ($answer -eq 'Yes') {
      try { Invoke-Download $script:ScriptUrl (Join-Path $script:BaseDir 'nr-deploy.ps1') } catch { Add-Err ('Nao foi possivel guardar copia para retomar: ' + $_.Exception.Message); return }
      Save-State 2
      $cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $script:BaseDir 'nr-deploy.ps1') + '" -Resume'
      Set-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\RunOnce' -Name 'NRDeploy' -Value $cmd
      Write-Log 'Estado guardado. A reiniciar; o NR Deploy retoma na fase 2 apos o login.'
      Restart-Computer -Force
      Start-Sleep -Seconds 60
    } else { Add-Warn 'Reinicio adiado pelo utilizador. Reiniciar no fim para concluir os updates.' }
  }
}
function Get-MissingDevices {
  try { @(Get-PnpDevice -PresentOnly -ErrorAction Stop | Where-Object { $_.Status -eq 'Error' -or $_.ConfigManagerErrorCode -ne 0 }) } catch { @() }
}
function Invoke-PhaseDrivers {
  Set-PhaseProgress -1 'Drivers: a verificar dispositivos em falta...'
  $missing = Get-MissingDevices
  if ($missing.Count -eq 0) { Add-Done 'Drivers: nenhum dispositivo em falta/nao reconhecido. SDI nao foi executado.'; return }
  foreach ($d in $missing) { Write-Log ('Dispositivo em falta: ' + $d.FriendlyName + ' [' + $d.InstanceId + ']') }
  Add-Warn ($missing.Count.ToString() + ' dispositivo(s) em falta. O SDI vai abrir em modo grafico (abordagem conservadora beta).')
  New-RestorePoint 'NR Deploy - antes dos drivers (SDI)'
  $sdiDir = Join-Path $script:BaseDir 'SDI'; New-Item -ItemType Directory -Force -Path $sdiDir | Out-Null
  $url = $null
  try {
    $page = Invoke-WebRequest -Uri 'https://sdi-tool.org/download/' -UseBasicParsing -TimeoutSec 30
    $m = [regex]::Match($page.Content, 'href="([^"]*SDI_R[0-9]+\.7z)"')
    if ($m.Success) { $url = $m.Groups[1].Value; if ($url -notmatch '^https?://') { $url = 'https://sdi-tool.org' + $url } }
  } catch {}
  if (-not $url) { $url = 'https://DriverOff.net/sdi/SDI_R2601.7z' }
  $archive = Join-Path $sdiDir 'SDI.7z'
  Invoke-Download $url $archive
  $sevenZip = @("$env:ProgramFiles\7-Zip\7z.exe", "${env:ProgramFiles(x86)}\7-Zip\7z.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $sevenZip) {
    $sevenZip = Join-Path $sdiDir '7zr.exe'
    Invoke-Download 'https://www.7-zip.org/a/7zr.exe' $sevenZip
  }
  Set-PhaseProgress -1 'Drivers: a extrair o SDI...'
  $p = Start-Process $sevenZip -ArgumentList ('x "' + $archive + '" -o"' + $sdiDir + '" -y') -PassThru -WindowStyle Hidden
  if ((Wait-ProcessUI $p) -ne 0) { Add-Err 'Falha ao extrair o SDI.'; return }
  $exe = Get-ChildItem $sdiDir -Filter 'SDI*.exe' -Recurse | Sort-Object { $_.Name -match 'x64' } -Descending | Select-Object -First 1
  if (-not $exe) { Add-Err 'Executavel do SDI nao encontrado apos extracao.'; return }
  [void][System.Windows.Forms.MessageBox]::Show('Vai abrir o Snappy Driver Installer (SDI). Selecione APENAS os drivers em falta / nao instalados indicados no registo. Nao atualize drivers que ja funcionam. Instale e depois feche o SDI para o NR Deploy continuar.', 'NR Deploy - Drivers', 'OK', 'Information')
  Set-PhaseProgress -1 'Drivers: SDI aberto - a aguardar que feche...'
  $p = Start-Process $exe.FullName -ArgumentList '-license' -PassThru -WorkingDirectory $exe.DirectoryName
  [void](Wait-ProcessUI $p)
  $after = Get-MissingDevices
  if ($after.Count -eq 0) { Add-Done 'Drivers: dispositivos em falta resolvidos apos SDI.' }
  else { Add-Warn ('Drivers: continuam ' + $after.Count + ' dispositivo(s) em falta apos SDI. Ver registo.') ; foreach ($d in $after) { Write-Log ('Continua em falta: ' + $d.FriendlyName) } }
}
function Invoke-PhaseRuntimes {
  # Mesma logica/IDs winget do win-essentials.ps1 existente.
  Install-List @(
    @{ Name = '.NET Framework 4.8.1'; Id = 'Microsoft.DotNet.Framework.DeveloperPack_4' },
    @{ Name = '.NET 8 Desktop Runtime'; Id = 'Microsoft.DotNet.DesktopRuntime.8' },
    @{ Name = 'DirectX End-User Runtime'; Id = 'Microsoft.DirectX' },
    @{ Name = 'Java (Temurin 21 JRE)'; Id = 'EclipseAdoptium.Temurin.21.JRE' },
    @{ Name = 'Visual C++ 2015-2022 x64'; Id = 'Microsoft.VCRedist.2015+.x64' },
    @{ Name = 'Visual C++ 2015-2022 x86'; Id = 'Microsoft.VCRedist.2015+.x86' }
  ) 'Runtimes'
}
function Invoke-PhasePrograms {
  Install-List @(
    @{ Name = 'Google Chrome'; Id = 'Google.Chrome' },
    @{ Name = 'OnlyOffice'; Id = 'ONLYOFFICE.DesktopEditors' },
    @{ Name = 'VLC'; Id = 'VideoLAN.VLC' },
    @{ Name = '7-Zip'; Id = '7zip.7zip' }
  ) 'Programas'
  Set-PhaseProgress 90 'Programas: Supremo (pronto a executar, sem instalar)...'
  try {
    $dir = Join-Path $env:ProgramData 'NRInformatica'; New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $exe = Join-Path $dir 'Supremo.exe'
    Invoke-Download 'https://www.supremocontrol.com/download/Supremo.exe' $exe
    $desktop = [Environment]::GetFolderPath('Desktop')
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut((Join-Path $desktop 'Assistencia NR Informatica - 915 894 683.lnk'))
    $lnk.TargetPath = $exe; $lnk.WorkingDirectory = $dir
    $lnk.Description = 'Assistencia remota NR Informatica - 915 894 683'
    $lnk.Save()
    Add-Done 'Supremo pronto a executar (nao instalado) + atalho de assistencia NR no ambiente de trabalho (915 894 683).'
  } catch { Add-Err ('Supremo: ' + $_.Exception.Message) }
  Set-PhaseProgress 100 'Programas: concluido'
}
function Set-RegValue([string]$Path, [string]$Name, $Value) {
  try { if (-not (Test-Path $Path)) { New-Item -Path $Path -Force | Out-Null }; Set-ItemProperty -Path $Path -Name $Name -Value $Value -ErrorAction Stop; return $true } catch { return $false }
}
function Invoke-PhaseOptimize {
  if (-not $script:OptCheck.Checked) { Add-Done 'Otimizacao segura: nao selecionada, fase ignorada.'; return }
  Set-PhaseProgress -1 'Otimizacao: ponto de restauro...'
  New-RestorePoint 'NR Deploy - antes da otimizacao'
  Set-PhaseProgress -1 'Otimizacao: a remover aplicacoes pre-instaladas inuteis/jogos de teste...'
  $bloat = @('king.com.CandyCrushSaga','king.com.CandyCrushFriends','king.com.BubbleWitch3Saga','king.com.FarmHeroesSaga','Microsoft.MicrosoftSolitaireCollection','DisneyMagicKingdoms','A278AB0D.MarchofEmpires','GAMELOFTSA.Asphalt8Airborne','flaregamesGmbH.RoyalRevolt2','SlingTVLLC.SlingTV','PandoraMediaInc.29680B314EFC2','Duolingo-LearnLanguagesforFree','EclipseManager','ActiproSoftwareLLC.562882FEEB491','AdobeSystemsIncorporated.AdobePhotoshopExpress','iHeartRadio','Flipboard.Flipboard','9E2F88E3.Twitter','Facebook.Facebook','SpotifyAB.SpotifyMusic','BytedancePte.Ltd.TikTok','Disney.37853FC22B2CE')
  $removed = @()
  foreach ($name in $bloat) {
    try {
      $pkgs = @(Get-AppxPackage -AllUsers -Name $name -ErrorAction SilentlyContinue)
      foreach ($pkg in $pkgs) { Remove-AppxPackage -Package $pkg.PackageFullName -AllUsers -ErrorAction SilentlyContinue; $removed += $name }
      Get-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq $name } | ForEach-Object { Remove-AppxProvisionedPackage -Online -PackageName $_.PackageName -ErrorAction SilentlyContinue }
    } catch {}
  }
  if ($removed.Count) { Add-Done ('Aplicacoes removidas: ' + (($removed | Select-Object -Unique) -join ', ')) } else { Add-Done 'Sem aplicacoes pre-instaladas da lista segura para remover.' }
  Set-PhaseProgress -1 'Otimizacao: arranque desnecessario (reversivel)...'
  # Apenas entradas conhecidas e nao essenciais; desativa via StartupApproved (reversivel no Gestor de Tarefas).
  $startupPatterns = 'Spotify|Discord|Steam|EpicGames|Adobe Creative Cloud|Microsoft Teams'
  $disabled = @()
  foreach ($root in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run','HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run')) {
    try {
      if (-not (Test-Path $root)) { New-Item -Path $root -Force | Out-Null }
      $runKey = $root -replace 'Explorer\\StartupApproved\\Run','Run'
      $props = Get-ItemProperty -Path $runKey -ErrorAction SilentlyContinue
      if ($props) { $props.PSObject.Properties | Where-Object { $_.Name -match $startupPatterns } | ForEach-Object { Set-ItemProperty -Path $root -Name $_.Name -Value ([byte[]](3,0,0,0,0,0,0,0,0,0,0,0)) -ErrorAction SilentlyContinue; $disabled += $_.Name } }
    } catch {}
  }
  if ($disabled.Count) { Add-Done ('Arranque desativado (reversivel): ' + (($disabled | Select-Object -Unique) -join ', ')) } else { Add-Done 'Sem entradas de arranque desnecessarias da lista segura.' }
  Set-PhaseProgress -1 'Otimizacao: noticias/sugestoes/publicidade...'
  [void](Set-RegValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Feeds' 'ShellFeedsTaskbarViewMode' 2)
  [void](Set-RegValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' 'TaskbarDa' 0)
  [void](Set-RegValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' 'Start_IrisRecommendations' 0)
  foreach ($n in @('SubscribedContent-338387Enabled','SubscribedContent-338388Enabled','SubscribedContent-338389Enabled','SubscribedContent-338393Enabled','SubscribedContent-338396Enabled','SystemPaneSuggestionsEnabled')) {
    [void](Set-RegValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager' $n 0)
  }
  Add-Done 'Noticias, sugestoes e publicidade do Iniciar desativadas (reversivel nas Definicoes).'
  Set-PhaseProgress -1 'Otimizacao: Storage Sense e TRIM...'
  [void](Set-RegValue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\StorageSense\Parameters\StoragePolicy' '01' 1)
  Add-Done 'Storage Sense ativado.'
  try {
    $trim = (fsutil behavior query DisableDeleteNotify) -join ' '
    if ($trim -match '= 1') { fsutil behavior set DisableDeleteNotify 0 | Out-Null; Add-Done 'TRIM estava desativado e foi ativado.' }
    else { Add-Done 'TRIM verificado: ativo (ou nao aplicavel).' }
  } catch { Add-Warn ('Nao foi possivel verificar o TRIM: ' + $_.Exception.Message) }
  Set-PhaseProgress -1 'Otimizacao: verificacao rapida do Microsoft Defender...'
  try { Start-MpScan -ScanType QuickScan -ErrorAction Stop; Add-Done 'Verificacao rapida do Defender concluida sem ameacas reportadas pela verificacao.' }
  catch { Add-Warn ('Verificacao do Defender nao concluida: ' + $_.Exception.Message) }
}
function Clear-FolderContents([string]$Path) {
  if (-not (Test-Path $Path)) { return 0 }
  $bytes = 0
  Get-ChildItem $Path -Force -ErrorAction SilentlyContinue | ForEach-Object {
    try {
      if ($_.PSIsContainer) { $bytes += (Get-ChildItem $_.FullName -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum }
      else { $bytes += $_.Length }
      Remove-Item $_.FullName -Recurse -Force -ErrorAction Stop
    } catch {}
  }
  return [int64]$bytes
}
function Invoke-PhaseCleanup {
  Set-PhaseProgress -1 'Limpeza final segura...'
  # Nunca: passwords, historico, cookies, downloads, Prefetch, registo, nem fechar browsers.
  $before = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'").FreeSpace
  $freed = 0
  $freed += Clear-FolderContents $env:TEMP
  $freed += Clear-FolderContents "$env:SystemRoot\Temp"
  $freed += Clear-FolderContents "$env:SystemRoot\SoftwareDistribution\DeliveryOptimization"
  try {
    Stop-Service wuauserv,bits -Force -ErrorAction SilentlyContinue
    $freed += Clear-FolderContents "$env:SystemRoot\SoftwareDistribution\Download"
  } finally { Start-Service bits,wuauserv -ErrorAction SilentlyContinue }
  foreach ($leftover in @("$env:SystemDrive\`$Windows.~BT","$env:SystemDrive\`$WINDOWS.~WS","$env:SystemDrive\ESD")) {
    if (Test-Path $leftover) { $freed += Clear-FolderContents $leftover; Remove-Item $leftover -Recurse -Force -ErrorAction SilentlyContinue }
  }
  $after = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$env:SystemDrive'").FreeSpace
  $script:FreedMB = [math]::Round($freed / 1MB, 1)
  Add-Done ('Limpeza concluida: aprox. ' + $script:FreedMB + ' MB removidos. Espaco livre: ' + (Format-GB $before) + ' -> ' + (Format-GB $after) + '.')
}
function ConvertTo-HtmlSafe([string]$Text) { [System.Net.WebUtility]::HtmlEncode($Text) }
function Invoke-PhaseReport {
  Set-PhaseProgress -1 'Relatorio final: a gerar HTML/PDF...'
  $client = $script:ClientName; if (-not $client) { $client = 'Cliente' }
  $safeClient = ($client -replace '[^A-Za-z0-9 _-]','').Trim() -replace '\s+','-'; if (-not $safeClient) { $safeClient = 'Cliente' }
  $date = Get-Date -Format 'yyyy-MM-dd'
  $desktop = [Environment]::GetFolderPath('Desktop')
  $baseName = 'NR-Informatica-' + $safeClient + '-' + $date
  $htmlPath = Join-Path $desktop ($baseName + '.html')
  $pdfPath = Join-Path $desktop ($baseName + '.pdf')
  $machineHtml = ($script:MachineInfo | ForEach-Object { '<li>' + (ConvertTo-HtmlSafe $_) + '</li>' }) -join "`n"
  $doneHtml = ($script:Installed | ForEach-Object { '<li>' + (ConvertTo-HtmlSafe $_) + '</li>' }) -join "`n"
  if (-not $doneHtml) { $doneHtml = '<li>Sem registos.</li>' }
  $warnHtml = ($script:Warnings | ForEach-Object { '<li>' + (ConvertTo-HtmlSafe $_) + '</li>' }) -join "`n"
  if (-not $warnHtml) { $warnHtml = '<li>Sem avisos.</li>' }
  $errHtml = ($script:Errors | ForEach-Object { '<li>' + (ConvertTo-HtmlSafe $_) + '</li>' }) -join "`n"
  if (-not $errHtml) { $errHtml = '<li>Sem falhas.</li>' }
  $rebootText = 'Nao.'; if ($script:RebootPending) { $rebootText = 'Sim - reiniciar para concluir.' }
  $html = @"
<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><title>Relat&oacute;rio NR Inform&aacute;tica</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;margin:40px;color:#12233d}h1{color:#061426;border-bottom:4px solid #2f6fed;padding-bottom:10px}h2{color:#0b2a52;margin-top:28px}li{margin:4px 0}.meta{background:#eef4ff;padding:14px 18px;border-radius:8px}</style></head><body>
<h1>NR Inform&aacute;tica</h1>
<div class="meta"><p><strong>Relat&oacute;rio de prepara&ccedil;&atilde;o do PC</strong> (NR Deploy $script:Version)</p>
<p>Cliente: $(ConvertTo-HtmlSafe $client)<br>Data: $(Get-Date -Format 'dd/MM/yyyy HH:mm')<br>Espa&ccedil;o libertado na limpeza: $script:FreedMB MB<br>Rein&iacute;cio pendente: $rebootText<br>Assist&ecirc;ncia NR Inform&aacute;tica: 915 894 683</p></div>
<h2>M&aacute;quina</h2><ul>$machineHtml</ul>
<h2>Instalado / conclu&iacute;do</h2><ul>$doneHtml</ul>
<h2>Avisos</h2><ul>$warnHtml</ul>
<h2>Falhas</h2><ul>$errHtml</ul>
<p>Registo completo: $script:LogFile</p></body></html>
"@
  Set-Content -Path $htmlPath -Value $html -Encoding UTF8
  $edge = @("$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe","${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  $pdfOk = $false
  if ($edge) {
    try {
      $uri = ([Uri]$htmlPath).AbsoluteUri
      $p = Start-Process $edge -ArgumentList @('--headless=new','--disable-gpu',('--print-to-pdf="' + $pdfPath + '"'), $uri) -PassThru -WindowStyle Hidden
      [void](Wait-ProcessUI $p)
      $pdfOk = (Test-Path $pdfPath) -and ((Get-Item $pdfPath).Length -gt 0)
    } catch { $pdfOk = $false }
  }
  if ($pdfOk) { Add-Done ('Relatorio PDF gerado: ' + $pdfPath); $script:ReportPath = $pdfPath }
  else { Add-Warn ('PDF nao gerado; relatorio HTML guardado: ' + $htmlPath); $script:ReportPath = $htmlPath }
}
# ---------------- Janela ----------------
$script:PhaseNames = @('1. Atualizacoes do Windows','2. Drivers em falta (SDI)','3. Runtimes','4. Programas essenciais','5. Otimizacao segura (opcional)','6. Limpeza final','7. Relatorio final')
$script:PhaseLabels = @()
$form = New-Object System.Windows.Forms.Form
$form.Text = 'NR Deploy ' + $script:Version + ' - NR Informatica'
$form.Size = New-Object System.Drawing.Size(880, 760)
$form.StartPosition = 'CenterScreen'
$form.BackColor = [System.Drawing.Color]::FromArgb(6,20,38)
$form.ForeColor = [System.Drawing.Color]::White
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
function New-Label([string]$Text, [int]$X, [int]$Y, [int]$W, [int]$Size, [bool]$Bold) {
  $l = New-Object System.Windows.Forms.Label; $l.Text = $Text; $l.Location = New-Object System.Drawing.Point($X,$Y); $l.Size = New-Object System.Drawing.Size($W,30)
  $style = [System.Drawing.FontStyle]::Regular; if ($Bold) { $style = [System.Drawing.FontStyle]::Bold }
  $l.Font = New-Object System.Drawing.Font('Segoe UI', $Size, $style); $l.ForeColor = [System.Drawing.Color]::White; $form.Controls.Add($l); return $l
}
[void](New-Label 'NR Deploy' 24 16 300 24 $true)
[void](New-Label ('Preparacao completa do PC do cliente - versao ' + $script:Version + ' - NR Informatica') 24 56 760 10 $false)
[void](New-Label 'Nome do cliente (opcional):' 24 92 220 10 $false)
$script:ClientBox = New-Object System.Windows.Forms.TextBox
$script:ClientBox.Location = New-Object System.Drawing.Point(250,90); $script:ClientBox.Size = New-Object System.Drawing.Size(330,26)
$form.Controls.Add($script:ClientBox)
$script:OptCheck = New-Object System.Windows.Forms.CheckBox
$script:OptCheck.Text = 'Otimizacao segura (opcional e reversivel)'
$script:OptCheck.Location = New-Object System.Drawing.Point(600,90); $script:OptCheck.Size = New-Object System.Drawing.Size(260,26)
$script:OptCheck.Checked = $true; $script:OptCheck.ForeColor = [System.Drawing.Color]::White
$form.Controls.Add($script:OptCheck)
$y = 132
foreach ($name in $script:PhaseNames) {
  [void](New-Label $name 24 $y 430 10 $false)
  $state = New-Label 'Pendente' 470 $y 160 10 $true
  $state.ForeColor = [System.Drawing.Color]::FromArgb(160,180,205)
  $script:PhaseLabels += $state; $y += 28
}
[void](New-Label 'Progresso geral (por fases concluidas):' 24 336 340 10 $true)
$script:OverallBar = New-Object System.Windows.Forms.ProgressBar
$script:OverallBar.Location = New-Object System.Drawing.Point(24,364); $script:OverallBar.Size = New-Object System.Drawing.Size(640,22); $script:OverallBar.Minimum = 0; $script:OverallBar.Maximum = 100
$form.Controls.Add($script:OverallBar)
$script:OverallLabel = New-Label '0%' 676 364 80 11 $true
$script:PhaseLabel = New-Label 'Fase atual: a aguardar inicio.' 24 396 810 10 $false
$script:PhaseBar = New-Object System.Windows.Forms.ProgressBar
$script:PhaseBar.Location = New-Object System.Drawing.Point(24,424); $script:PhaseBar.Size = New-Object System.Drawing.Size(810,18); $script:PhaseBar.Minimum = 0; $script:PhaseBar.Maximum = 100
$form.Controls.Add($script:PhaseBar)
$script:LogBox = New-Object System.Windows.Forms.TextBox
$script:LogBox.Multiline = $true; $script:LogBox.ReadOnly = $true; $script:LogBox.ScrollBars = 'Vertical'
$script:LogBox.Location = New-Object System.Drawing.Point(24,456); $script:LogBox.Size = New-Object System.Drawing.Size(810,190)
$script:LogBox.BackColor = [System.Drawing.Color]::FromArgb(10,32,58); $script:LogBox.ForeColor = [System.Drawing.Color]::White
$script:LogBox.Font = New-Object System.Drawing.Font('Consolas', 9)
$form.Controls.Add($script:LogBox)
$script:StartButton = New-Object System.Windows.Forms.Button
$script:StartButton.Text = 'Iniciar preparacao'
$script:StartButton.Location = New-Object System.Drawing.Point(24,660); $script:StartButton.Size = New-Object System.Drawing.Size(220,40)
$script:StartButton.BackColor = [System.Drawing.Color]::FromArgb(47,111,237); $script:StartButton.ForeColor = [System.Drawing.Color]::White
$script:StartButton.Font = New-Object System.Drawing.Font('Segoe UI', 11, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($script:StartButton)
function Set-PhaseState([int]$Index, [string]$State) {
  $label = $script:PhaseLabels[$Index - 1]; $label.Text = $State
  if ($State -eq 'Concluido') { $label.ForeColor = [System.Drawing.Color]::FromArgb(90,220,140) }
  elseif ($State -eq 'Em curso') { $label.ForeColor = [System.Drawing.Color]::FromArgb(255,205,90) }
  elseif ($State -eq 'Falhou') { $label.ForeColor = [System.Drawing.Color]::FromArgb(255,110,110) }
  [System.Windows.Forms.Application]::DoEvents()
}
function Set-Overall([int]$Completed) {
  $pct = [int]($Completed * 100 / 7); $script:OverallBar.Value = $pct; $script:OverallLabel.Text = ($pct.ToString() + '%')
  [System.Windows.Forms.Application]::DoEvents()
}
function Set-PhaseProgress([int]$Percent, [string]$Text) {
  $script:PhaseLabel.Text = 'Fase atual: ' + $Text
  if ($Percent -lt 0) { $script:PhaseBar.Style = 'Marquee'; $script:PhaseBar.MarqueeAnimationSpeed = 30 }
  else { $script:PhaseBar.Style = 'Continuous'; $script:PhaseBar.Value = [math]::Max(0,[math]::Min(100,$Percent)) }
  [System.Windows.Forms.Application]::DoEvents()
}
$script:StartPhase = 1
if ($Resume -and (Test-Path $script:StateFile)) {
  try {
    $st = Get-Content $script:StateFile -Raw | ConvertFrom-Json
    $script:ClientBox.Text = $st.Client; $script:OptCheck.Checked = [bool]$st.Optimize; $script:StartPhase = [int]$st.NextPhase
    foreach ($v in @($st.Installed)) { [void]$script:Installed.Add([string]$v) }
    foreach ($v in @($st.Warnings)) { [void]$script:Warnings.Add([string]$v) }
    foreach ($v in @($st.Errors)) { [void]$script:Errors.Add([string]$v) }
    foreach ($v in @($st.Machine)) { [void]$script:MachineInfo.Add([string]$v) }
    for ($i = 1; $i -lt $script:StartPhase; $i++) { Set-PhaseState $i 'Concluido' }
    Set-Overall ($script:StartPhase - 1)
  } catch {}
}
$script:StartButton.Add_Click({
  $script:StartButton.Enabled = $false; $script:ClientBox.Enabled = $false; $script:OptCheck.Enabled = $false
  $script:ClientName = $script:ClientBox.Text.Trim()
  Write-Log ('NR Deploy ' + $script:Version + ' iniciado. Cliente: ' + $(if ($script:ClientName) { $script:ClientName } else { '(sem nome)' }))
  $phases = @(
    @{ N = 1; F = { Invoke-PhaseWindowsUpdate } }, @{ N = 2; F = { Invoke-PhaseDrivers } },
    @{ N = 3; F = { Invoke-PhaseRuntimes } }, @{ N = 4; F = { Invoke-PhasePrograms } },
    @{ N = 5; F = { Invoke-PhaseOptimize } }, @{ N = 6; F = { Invoke-PhaseCleanup } },
    @{ N = 7; F = { Invoke-PhaseReport } }
  )
  foreach ($phase in $phases) {
    if ($phase.N -lt $script:StartPhase) { continue }
    Set-PhaseState $phase.N 'Em curso'
    try { & $phase.F; Set-PhaseState $phase.N 'Concluido' }
    catch { Add-Err ('Fase ' + $phase.N + ' falhou: ' + $_.Exception.Message + ' A continuar para as fases seguintes.'); Set-PhaseState $phase.N 'Falhou' }
    Set-Overall $phase.N
  }
  Set-PhaseProgress 100 'Preparacao terminada.'
  Remove-Item $script:StateFile -Force -ErrorAction SilentlyContinue
  $summary = 'Preparacao terminada.' + "`r`n" + 'Concluido: ' + $script:Installed.Count + ' item(ns). Avisos: ' + $script:Warnings.Count + '. Falhas: ' + $script:Errors.Count + '.'
  if ($script:ReportPath) { $summary += "`r`n" + 'Relatorio: ' + $script:ReportPath }
  if ($script:RebootPending) { $summary += "`r`n" + 'Reinicie o PC para concluir as atualizacoes.' }
  Write-Log $summary
  [void][System.Windows.Forms.MessageBox]::Show($summary, 'NR Deploy - NR Informatica')
  $script:StartButton.Enabled = $true
})
$form.Add_Shown({
  Write-Log ('NR Deploy ' + $script:Version + ' - NR Informatica. Registo: ' + $script:LogFile)
  if ($script:MachineInfo.Count -eq 0) { try { Get-MachineChecks } catch { Add-Warn ('Verificacao inicial incompleta: ' + $_.Exception.Message) } }
  else { Write-Log 'Sessao retomada apos reinicio. Prima Iniciar preparacao para continuar.' }
})
[void]$form.ShowDialog()
