// Script templates. Do not use backticks or dollar-brace sequences inside them.
const SCRIPTS = {
windows_set: {
  file: 'set_ttl65.bat',
  title: 'Kalıcı TTL=65 Kurulum Betiği İndir (set_ttl65.bat)',
  desc: 'Yönetici olarak yeniden başlar, netsh + Registry + SYSTEM görev zamanlayıcı (EnsureTTL65) ile kalıcı 65 ayarlar.',
  crlf: true,
  body: String.raw`@echo off
setlocal
title Set Hop Limit / TTL = 65

:: --- Admin check; relaunch elevated if needed ---
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Requesting administrator privileges...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

echo ============================================
echo  Applying TTL / Hop Limit = 65
echo ============================================

echo [1/4] Applying runtime values with netsh...
netsh int ipv4 set glob defaultcurhoplimit=65
netsh int ipv6 set glob defaultcurhoplimit=65

echo [2/4] Writing persistent Registry values...
reg add "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v DefaultTTL /t REG_DWORD /d 65 /f
reg add "HKLM\SYSTEM\CurrentControlSet\Services\TCPIP6\Parameters" /v DefaultCurHopLimit /t REG_DWORD /d 65 /f

echo [3/4] Creating startup task EnsureTTL65 (runs as SYSTEM)...
schtasks /Create /TN "EnsureTTL65" /TR "cmd.exe /c netsh int ipv4 set glob defaultcurhoplimit=65 >nul 2>&1 & netsh int ipv6 set glob defaultcurhoplimit=65 >nul 2>&1" /SC ONSTART /RU SYSTEM /RL HIGHEST /F

echo [4/4] Verification...
echo.
ping -n 2 127.0.0.1
echo.
netsh int ipv6 show global
echo.
netsh int ipv4 show global
echo.
echo Done. Loopback ping above should show TTL=65 for local replies after a reboot at the latest.
pause
endlocal
`},
windows_reset: {
  file: 'reset_ttl128.bat',
  title: 'Varsayılana Döndür (reset_ttl128.bat)',
  desc: 'IPv4/IPv6 değerlerini 128\'e döndürür, Registry değerlerini ve EnsureTTL65 görevini siler.',
  crlf: true,
  body: String.raw`@echo off
setlocal
title Reset Hop Limit / TTL to 128

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Requesting administrator privileges...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

echo ============================================
echo  Restoring default TTL / Hop Limit = 128
echo ============================================

echo [1/3] Restoring runtime values...
netsh int ipv4 set glob defaultcurhoplimit=128
netsh int ipv6 set glob defaultcurhoplimit=128

echo [2/3] Removing Registry overrides...
reg delete "HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters" /v DefaultTTL /f
reg delete "HKLM\SYSTEM\CurrentControlSet\Services\TCPIP6\Parameters" /v DefaultCurHopLimit /f

echo [3/3] Removing scheduled task EnsureTTL65...
schtasks /Delete /TN "EnsureTTL65" /F

echo.
netsh int ipv6 show global
netsh int ipv4 show global
echo.
echo Done. Defaults restored.
pause
endlocal
`},
mac_set: {
  file: 'set_ttl65_macos.sh',
  title: 'macOS Kurulum (set_ttl65_macos.sh)',
  desc: 'sysctl ile anında uygular ve LaunchDaemon ile yeniden başlatmada kalıcı yapar.',
  body: String.raw`#!/bin/bash
# macOS: set IPv4 TTL and IPv6 hop limit to 65 (persistent via LaunchDaemon)
set -e
if [ "$(uname)" != "Darwin" ]; then echo "This script is for macOS only."; exit 1; fi
if [ "$EUID" -ne 0 ]; then echo "Re-running with sudo..."; exec sudo "$0" "$@"; fi

PLIST=/Library/LaunchDaemons/com.local.setttl65.plist

sudo sysctl -w net.inet.ip.ttl=65
sudo sysctl -w net.inet6.ip6.hlim=65

cat > "$PLIST" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.local.setttl65</string>
    <key>ProgramArguments</key>
    <array>
        <string>/bin/sh</string>
        <string>-c</string>
        <string>/usr/sbin/sysctl -w net.inet.ip.ttl=65 net.inet6.ip6.hlim=65</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
</dict>
</plist>
EOF

chown root:wheel "$PLIST"
chmod 644 "$PLIST"
launchctl bootout system "$PLIST" 2>/dev/null || true
launchctl bootstrap system "$PLIST" 2>/dev/null || launchctl load -w "$PLIST"

echo "--- Verification ---"
sysctl net.inet.ip.ttl net.inet6.ip6.hlim
`},
mac_reset: {
  file: 'reset_ttl_macos.sh',
  title: 'macOS Kaldırma (reset_ttl_macos.sh)',
  desc: 'LaunchDaemon\'u kaldırır, varsayılanları (TTL 64, hlim 64) geri yükler.',
  body: String.raw`#!/bin/bash
# macOS: remove persistent TTL setting and restore defaults (64)
if [ "$EUID" -ne 0 ]; then exec sudo "$0" "$@"; fi
PLIST=/Library/LaunchDaemons/com.local.setttl65.plist
launchctl bootout system "$PLIST" 2>/dev/null || launchctl unload "$PLIST" 2>/dev/null || true
rm -f "$PLIST"
sysctl -w net.inet.ip.ttl=64
sysctl -w net.inet6.ip6.hlim=64
echo "--- Verification ---"
sysctl net.inet.ip.ttl net.inet6.ip6.hlim
`},
linux_set: {
  file: 'set_ttl65_linux.sh',
  title: 'Linux Kurulum (set_ttl65_linux.sh)',
  desc: '/etc/sysctl.d/99-hop-limit.conf yazar ve sysctl --system ile uygular.',
  body: String.raw`#!/bin/bash
# Linux: set IPv4 default TTL and IPv6 hop limit to 65 (persistent)
if [ "$EUID" -ne 0 ]; then echo "Re-running with sudo..."; exec sudo "$0" "$@"; fi

CONF=/etc/sysctl.d/99-hop-limit.conf

sysctl -w net.ipv4.ip_default_ttl=65
sysctl -w net.ipv6.conf.all.hop_limit=65
sysctl -w net.ipv6.conf.default.hop_limit=65

cat > "$CONF" <<'EOF'
net.ipv4.ip_default_ttl=65
net.ipv6.conf.all.hop_limit=65
net.ipv6.conf.default.hop_limit=65
EOF

sysctl --system >/dev/null
echo "--- Verification ---"
sysctl net.ipv4.ip_default_ttl net.ipv6.conf.all.hop_limit net.ipv6.conf.default.hop_limit
`},
linux_reset: {
  file: 'reset_ttl_linux.sh',
  title: 'Linux Sıfırlama (reset_ttl_linux.sh)',
  desc: 'Yapılandırma dosyasını siler, varsayılanları (64) geri yükler.',
  body: String.raw`#!/bin/bash
# Linux: remove persistent hop-limit config and restore defaults (64)
if [ "$EUID" -ne 0 ]; then exec sudo "$0" "$@"; fi
rm -f /etc/sysctl.d/99-hop-limit.conf
sysctl -w net.ipv4.ip_default_ttl=64
sysctl -w net.ipv6.conf.all.hop_limit=64
sysctl -w net.ipv6.conf.default.hop_limit=64
sysctl --system >/dev/null
echo "--- Verification ---"
sysctl net.ipv4.ip_default_ttl net.ipv6.conf.all.hop_limit net.ipv6.conf.default.hop_limit
`}
};
