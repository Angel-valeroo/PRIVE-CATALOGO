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
cp admin/index.html admin/admin.css admin/admin.js admin/app-shell.css admin/premium-pages.css admin/light-app.css dist/admin/
mkdir -p dist/admin/vendor/webp
cp -R admin/vendor/webp/. dist/admin/vendor/webp/
cp portal/index.html portal/portal.css portal/portal.js portal/distributor.css dist/portal/
cp top/index.html top/top.css top/top.js dist/top/
cp nuevos/index.html nuevos/nuevos.css nuevos/nuevos.js dist/nuevos/
printf 'User-agent: *\nDisallow: /\n' > dist/robots.txt
printf '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n' > dist/_headers

# Preview uses the new WebP candidates locally; AVIF and uncopied images fall back to the existing public host.
find IMAGES -name "*.webp" -type f | while IFS= read -r file; do
  mkdir -p "dist/$(dirname "$file")"
  cp "$file" "dist/$file"
done
printf '/IMAGES/* https://www.perfumeriaprive.com/IMAGES/:splat 302\n' > dist/_redirects
