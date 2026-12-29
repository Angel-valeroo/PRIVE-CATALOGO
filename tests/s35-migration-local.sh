#!/usr/bin/env bash
# Ensaya la migración S35 en un PostgreSQL LOCAL y desechable (socket, sin red). No toca Supabase.
# Uso (como root o postgres): [S35_UI=1] bash tests/s35-migration-local.sh [migración.sql]
set -euo pipefail
cd "$(dirname "$0")/.."
migration="${1:-docs/s35/PRIVE-S35-MIGRACION-REVISADA.sql}"
bin="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
dir="$(mktemp -d)"; chmod 755 "$dir"
as() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$dir"
trap 'as "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
as "$bin/initdb" -D "$dir/data" -U postgres -A trust >/dev/null
as "$bin/pg_ctl" -D "$dir/data" -o "-k $dir -c listen_addresses=" -l "$dir/log" -w start >/dev/null
q() { env -u PGSERVICE -u PGHOSTADDR psql -X -q -h "$dir" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
export PGOPTIONS='-c client_min_messages=warning'
for f in tests/s35-db/01-base-local.sql sql/PRIVE-S8-*.sql tests/s35-db/02-portal-items.sql sql/PRIVE-S9-*.sql \
  sql/PRIVE-S14-PENDIENTES*.sql sql/PRIVE-S14-V1.1-*.sql sql/PRIVE-S14-V1.2-*.sql sql/PRIVE-S14-V1.3-*.sql \
  sql/PRIVE-S16-V1-*.sql sql/PRIVE-S16-V1.1-*.sql sql/PRIVE-S19-*.sql sql/PRIVE-S23-*.sql sql/PRIVE-S26-V1-PEDIDOS-ADMIN.sql sql/PRIVE-S28-*.sql; do
  q -f "$f" >/dev/null
done
if [ $# = 0 ]; then
  bash tools/build-s35-migration.sh "$dir/gen.sql"
  cmp "$dir/gen.sql" "$migration" || { echo "La migración no coincide con los borradores: ejecuta tools/build-s35-migration.sh"; exit 1; }
fi
q -d template1 -c "create database sin_s35 template postgres"
schema() { pg_dump -h "$dir" -U postgres -s postgres | grep -v '^\\\(un\)\?restrict '; }
schema > "$dir/antes"
q -f "$migration"; q -f docs/s35/PRIVE-S35-ROLLBACK.sql; schema > "$dir/despues"
cmp "$dir/antes" "$dir/despues"; echo "OK migración y reversión dejan el esquema idéntico"
q -f "$migration"
q -d template1 -c "create database con_s35 template postgres"
PGOPTIONS='' q -f tests/s35-db/03-pruebas.sql 2>&1 >/dev/null | grep -E 'OK|FALLA|ERROR' | sed 's/^.*NOTICE:  //' | tee "$dir/res"
! grep -qE 'FALLA|ERROR' "$dir/res"
# Dos sesiones simultáneas intentan vender las 5 piezas restantes: solo una lo logra.
sale="set role authenticated; begin; select prueba.soy('a'); select public.s35_register_sale(prueba.id('fa'),prueba.id('perf1'),5,gen_random_uuid()); select pg_sleep(1); commit;"
q -c "$sale" >/dev/null 2>&1 & one=$!; q -c "$sale" >/dev/null 2>&1 & two=$!
ok=0; wait $one && ok=$((ok+1)); wait $two && ok=$((ok+1))
[ "$ok" = 1 ] && [ "$(q -Atc "select on_hand from public.s35_inventory where fayuca_id=prueba.id('fa') and perfume_id=prueba.id('perf1')")" = 0 ]
echo "OK ventas simultáneas no dejan inventario negativo"
if q -f docs/s35/PRIVE-S35-ROLLBACK.sql >/dev/null 2>&1; then echo "FALLA: la reversión borró datos"; exit 1; fi
echo "OK la reversión se niega si hay registros"
echo "PASS migración S35: $(( $(grep -c '^OK' "$dir/res") + 3 )) comprobaciones en $("$bin/postgres" --version)"
# Opcional: S35_UI=1 prueba además las pantallas de administración en Chromium (requiere Playwright).
if [ "${S35_UI:-}" = 1 ]; then
  # Segunda base con las funciones del catálogo (S10, S11 y S24), para pedidos, catálogo y tema.
  q -d template1 -c "create database pantallas_s35 template con_s35"
  for f in tests/s35-db/04-catalogo-local.sql sql/PRIVE-S10-MAYUSCULAS-BUSQUEDA.sql sql/PRIVE-S11-ALTA-INTELIGENTE-URL.sql sql/PRIVE-S24-V1-NUEVOS-MES-ELIMINAR-CATALOGO.sql; do
    q -d pantallas_s35 -f "$f" >/dev/null
  done
  export S35_PG="$dir"
  node tests/s35-admin-ui.cjs & admin=$!
  node tests/s35-pedidos-ui.cjs
  node tests/s35-tema-ui.cjs
  wait $admin
fi
