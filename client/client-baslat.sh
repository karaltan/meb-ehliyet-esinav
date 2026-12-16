#!/usr/bin/env bash
# T.C. MEB MTSK (Ehliyet) e-Sınav — Öğrenci Bilgisayarı Otomatik Başlatıcı (Linux / macOS)
# Client bilgisayarın oturum kullanıcı adını ($(whoami)) masa numarası olarak sunucuya gönderir.

SERVER_URL="${1:-http://localhost:3000}"
PC_USER="$(whoami)"
PC_HOST="$(hostname -s 2>/dev/null || hostname)"

ENC_USER="$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$PC_USER" 2>/dev/null || echo "$PC_USER")"
ENC_HOST="$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$PC_HOST" 2>/dev/null || echo "$PC_HOST")"
TARGET="${SERVER_URL}/?pc=${ENC_USER}&host=${ENC_HOST}"

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$TARGET" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open "$TARGET"
else
  echo "Tarayıcıda açın: $TARGET"
fi
