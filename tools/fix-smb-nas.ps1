#Requires -RunAsAdministrator
$Host.UI.RawUI.WindowTitle='fix-smb-nas'
Write-Host '=== fix-smb-nas ===' -ForegroundColor Cyan
Write-Host 'Permite pastas publicas/convidado de NAS no Windows 10/11 (SMB guest).'
Write-Host 'AVISO: reduz seguranca SMB - usa so em rede de casa/confianca.' -ForegroundColor Yellow
$steps=@('Rede Privada','Descoberta de rede','Servicos','SMB convidado (AllowInsecureGuestAuth)','Assinatura SMB','Ping (ICMP rede privada)')
for($i=0;$i -lt $steps.Count;$i++){
 $pct=[math]::Round($i/$steps.Count*100); $bar=('█'*[math]::Round($pct/5)).PadRight(20,'░')
 Write-Progress -Activity 'fix-smb-nas' -Status "$($steps[$i]) $pct%" -PercentComplete $pct
 Write-Host "[$bar] $pct%  $($steps[$i])" -ForegroundColor Cyan
 switch($i){
  0{ Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private -ErrorAction SilentlyContinue }
  1{ Enable-NetFirewallRule -DisplayGroup 'Network Discovery' -ErrorAction SilentlyContinue; Enable-NetFirewallRule -DisplayGroup 'File and Printer Sharing' -ErrorAction SilentlyContinue }
  2{ foreach($s in 'FDResPub','fdPHost','SSDPSRV','upnphost'){ Set-Service $s -StartupType Automatic -ErrorAction SilentlyContinue; Start-Service $s -ErrorAction SilentlyContinue } }
  3{ New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\LanmanWorkstation\Parameters' -Name AllowInsecureGuestAuth -Value 1 -PropertyType DWord -Force | Out-Null }
  4{ try{ Set-SmbClientConfiguration -RequireSecuritySignature $false -Force -ErrorAction SilentlyContinue }catch{} }
  5{ if(-not(Get-NetFirewallRule -DisplayName 'devlabio Ping' -ErrorAction SilentlyContinue)){ New-NetFirewallRule -DisplayName 'devlabio Ping' -Protocol ICMPv4 -IcmpType 8 -Direction Inbound -Action Allow -Profile Private | Out-Null } }
 }
}
Write-Progress -Activity 'fix-smb-nas' -Status '100%' -PercentComplete 100
Write-Host '[████████████████████] 100%  Feito. Reinicia e testa \\IP-do-NAS' -ForegroundColor Green
Read-Host 'Enter para sair'
