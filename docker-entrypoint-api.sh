#!/bin/sh
set -e

# Asegurar que el directorio de uploads montado pertenece a appuser
if [ -d "/app/uploads" ]; then
  chown -R appuser:nodejs /app/uploads || true
  chmod -R 775 /app/uploads || true
fi

# Ejecutar la aplicación cambiando de root a appuser mediante su-exec
exec su-exec appuser node apps/api/dist/server.js
