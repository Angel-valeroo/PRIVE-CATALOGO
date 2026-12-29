#!/usr/bin/env bash
set -euo pipefail
# Preview only. Never copy catalog source data, SQL, credentials, or historic exports.
mkdir -p dist/assets dist/admin dist/portal dist/top dist/nuevos
cp index.html app.js image-resilience.js styles.css core-adapter.js access-gate.js access-gate.css trust-center.js trust-center.css site.webmanifest dist/
cp assets/*.* dist/assets/
# Public authorized distributor directory and its public profile photos only.
mkdir -p dist/data dist/assets/distributors
cp distribuidores.html distributors.css distributors.js dist/
cp data/distributors.json dist/data/
cp -R assets/distributors/. dist/assets/distributors/
cp admin/index.html admin/fayucas-s35.html admin/admin.css admin/admin.js admin/app-shell.css admin/premium-pages.css admin/light-app.css dist/admin/
mkdir -p dist/admin/vendor/webp
cp -R admin/vendor/webp/. dist/admin/vendor/webp/
cp portal/index.html portal/portal.css portal/portal.js portal/distributor.css portal/s35-fayucas.css dist/portal/
# Immutable, explicit preview URL: bypass previously cached index and script paths.
cp portal/portal.js dist/portal/portal-s31-v1-1.js
cp portal/distributor.css dist/portal/distributor-s31-v1-1.css
sed -e 's@./portal.js?v=31.1@./portal-s31-v1-1.js@' -e 's@./distributor.css?v=31.1@./distributor-s31-v1-1.css@' portal/index.html > dist/portal/s31-v1-1.html

cp s3[234]-*.js s3[234]-*.css dist/
cp portal/fayuca-cart.css portal/s33-portal-fixes.css dist/portal/
cp admin/s35-night-admin.css dist/admin/
cp -R fayucas inventario dist/
cp -R assets/advisor-day assets/advisor-night assets/s33-entry assets/s33-night dist/assets/
cp top/index.html top/top.css top/top.js dist/top/
cp nuevos/index.html nuevos/nuevos.css nuevos/nuevos.js dist/nuevos/
printf 'User-agent: *\nDisallow: /\n' > dist/robots.txt
printf '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n' > dist/_headers
printf '/portal/*\n  Cache-Control: no-store, max-age=0, must-revalidate\n' >> dist/_headers

# Preview uses the new WebP candidates locally; AVIF and uncopied images fall back to the existing public host.
find IMAGES -name "*.webp" -type f | while IFS= read -r file; do
  mkdir -p "dist/$(dirname "$file")"
  cp "$file" "dist/$file"
done
printf '/IMAGES/* https://www.perfumeriaprive.com/IMAGES/:splat 302\n' > dist/_redirects
