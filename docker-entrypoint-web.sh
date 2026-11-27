#!/bin/sh
# Arranque de la web.
#
# La imagen se puede construir de dos maneras:
#  - con la dirección de la API ya definida (instalación clásica, compilando desde el repositorio): este
#    archivo no cambia nada y arranca la web;
#  - "empaquetada", sin saber todavía en qué dirección va a quedar la API (instalación de un toque): la
#    compilación deja marcadores y acá se reemplazan por los valores reales de esta instalación.
set -e

API_PLACEHOLDER="https://api-url-placeholder.mayoristas.invalid"
NAME_PLACEHOLDER="MAYORISTAS_APP_NAME_PLACEHOLDER"
ROOT="${WEB_RUNTIME_ROOT:-/app/apps/web}"

# Texto seguro para usar como reemplazo de sed (delimitador |)
sed_escape() {
  printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'
}

replace_everywhere() {
  marker="$1"
  value="$2"
  files=$(grep -rl -- "$marker" "$ROOT" 2>/dev/null || true)
  [ -z "$files" ] && return 0
  escaped=$(sed_escape "$value")
  printf '%s\n' "$files" | while IFS= read -r file; do
    sed -i "s|$marker|$escaped|g" "$file"
  done
}

if grep -rlq -- "$API_PLACEHOLDER" "$ROOT" 2>/dev/null; then
  api_url=$(printf '%s' "${NEXT_PUBLIC_API_URL:-}" | sed -e 's/[[:space:]]//g' -e 's|/*$||')
  case "$api_url" in
    https://*|http://*) ;;
    *)
      echo "ERROR: falta la variable NEXT_PUBLIC_API_URL con la dirección pública de la API (https://...)." >&2
      exit 1
      ;;
  esac
  # Solo caracteres válidos en una dirección: nada que pueda romper el código ya compilado
  if printf '%s' "$api_url" | grep -q "[^A-Za-z0-9:/._-]"; then
    echo "ERROR: NEXT_PUBLIC_API_URL tiene caracteres que no son de una dirección web." >&2
    exit 1
  fi
  replace_everywhere "$API_PLACEHOLDER" "$api_url"
  echo "Web configurada para la API en $api_url"
fi

if grep -rlq -- "$NAME_PLACEHOLDER" "$ROOT" 2>/dev/null; then
  # El nombre queda dentro de textos ya compilados: se quitan comillas, barras y símbolos de código
  app_name=$(printf '%s' "${NEXT_PUBLIC_APP_NAME:-}" | tr -d '"\\`<>$\r\n' | tr -d "'" | cut -c1-60)
  [ -z "$app_name" ] && app_name="Mi negocio"
  replace_everywhere "$NAME_PLACEHOLDER" "$app_name"
fi

exec "$@"
