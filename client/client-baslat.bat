@echo off
chcp 65001 >nul
REM =====================================================================
REM T.C. MEB MTSK (Ehliyet) e-Sinav — Ogrenci Bilgisayari Otomatik Baslatici
REM Bu dosya client bilgisayarin Windows kullanici adini (%USERNAME%)
REM masa numarasi olarak otomatik sunucuya gonderir.
REM =====================================================================

REM Sunucu bilgisayarinin IP adresini buraya yazin (veya Admin panelinden hazir indirin):
set SERVER_URL=http://localhost:3000

powershell -NoProfile -Command "$u=[uri]::EscapeDataString($env:USERNAME); $h=[uri]::EscapeDataString($env:COMPUTERNAME); Start-Process ('%SERVER_URL%/?pc=' + $u + '&host=' + $h)" || start "" "%SERVER_URL%/?pc=%USERNAME%&host=%COMPUTERNAME%"
