#!/usr/bin/env bash
# staging-reset-install.sh DIR — install only what prisma/seed.staging.ts needs.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dir="${1:?target directory required}"
mkdir -p "$dir"
cp -r "$root/backend/prisma" "$dir/"
cd "$dir"
echo '{"private":true}' > package.json
npm install --no-audit --no-fund --save-exact prisma@5.22.0 @prisma/client@5.22.0 tsx@4.21.0
node_modules/.bin/prisma generate
