#!/usr/bin/env bash
# Build the site for GitHub Pages (https://seokhyeonleemed.github.io/chimera_global/) and push the
# build to the gh-pages branch of `origin`, which Pages serves. Needs Rust (wasm32 target) and Bun,
# as `bun run build` does. Usage: tools/deploy-pages.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"

# the repository's name is the site's path; no slashes (Git Bash would turn "/x/" into a path)
CHIMERA_PAGES=chimera_global bun run build
touch dist/.nojekyll

remote=$(git remote get-url origin)
rev=$(git rev-parse --short HEAD)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r dist/. "$tmp/"
cd "$tmp"
git init -q -b gh-pages
git add -A
git commit -q -m "Site built from $rev"
git push -q -f "$remote" gh-pages
echo "pushed the build of $rev to gh-pages"
