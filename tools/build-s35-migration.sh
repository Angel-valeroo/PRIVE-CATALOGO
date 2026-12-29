#!/usr/bin/env bash
# Une los borradores S35, en orden de dependencias, en UNA sola transacción.
# Solo escribe un archivo local; no se conecta a ninguna base.
# Uso: bash tools/build-s35-migration.sh [archivo de salida]
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql}"
parts=(schema rpc transfers reservations order-destinations order-atomic sample-guard samples-guard delivery delivery-guard reversal delivery-sync archive admin sale-reversal returns)
{
  echo "-- PRIVÉ S35 · migración para revisar. NO ejecutada en Supabase; requiere autorización explícita."
  echo "-- Generada por tools/build-s35-migration.sh: edita los borradores docs/s35/fayucas-*-draft.sql, no este archivo."
  echo "-- Una sola transacción: si algo falla, no queda nada aplicado. Reversión: PRIVE-S35-ROLLBACK.sql"
  echo "BEGIN;"
  echo "SET LOCAL lock_timeout='5s';"
  for part in "${parts[@]}"; do
    file="docs/s35/fayucas-$part-draft.sql"
    [ "$(grep -cx 'BEGIN;' "$file")" = 1 ] && [ "$(grep -cx 'COMMIT;' "$file")" = 1 ] || { echo "Transacción inesperada en $file" >&2; exit 1; }
    printf '\n-- ===== %s =====\n' "$(basename "$file")"
    grep -vx -e 'BEGIN;' -e 'COMMIT;' "$file"
  done
  echo "COMMIT;"
} > "$out"
