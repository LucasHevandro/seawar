#!/bin/sh
# Entrada do contêiner. Hospedagens como o Railway montam o volume do banco como root;
# aqui o dono da pasta passa a ser o usuário "node" e o servidor roda sem privilégios.
set -e
DATA_DIR="$(dirname "${DB_FILE:-/data/seawar.db}")"
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R node:node "$DATA_DIR" 2>/dev/null || true
  if command -v setpriv >/dev/null 2>&1; then
    exec setpriv --reuid=node --regid=node --init-groups "$@"
  fi
fi
exec "$@"
