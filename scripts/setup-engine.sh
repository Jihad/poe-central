#!/bin/sh
# Installs or updates the Path of Building engine (official PoE2 repository) and rebuilds the reference library.
# Usage: npm run setup            newest release
#        npm run setup -- v0.28.0  a specific release
set -eu
cd "$(dirname "$0")/.."
REPO=https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git
command -v luajit >/dev/null || { echo "LuaJIT is missing. On a Mac: brew install luajit"; exit 1; }
TAG=${1:-$(git ls-remote --tags --refs --sort=-v:refname "$REPO" 'v*' | head -1 | sed 's|.*/||')}
if [ ! -d engine/pob/.git ]; then
  git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" --filter=blob:none --sparse "$REPO" engine/pob
  git -C engine/pob sparse-checkout set --no-cone '/src/*' '!/src/Assets/' '!/src/Export/' '/runtime/lua/' '/manifest.xml' '/LICENSE.md' \
    '!/src/TreeData/**/*.zst' '!/src/TreeData/**/*.png' '!/src/TreeData/**/*.webp'
else
  git -C engine/pob fetch -q --depth 1 origin "refs/tags/$TAG:refs/tags/$TAG"
  git -C engine/pob -c advice.detachedHead=false checkout -q "$TAG"
fi
ROOT=$PWD
cd engine/pob/src
ENGINE_DIR="$ROOT/engine" LUA_PATH="../runtime/lua/?.lua;../runtime/lua/?/init.lua;;" luajit ../../dump.lua > "$ROOT/data/ref.json.new" 2>"$ROOT/data/setup.log" || { tail -20 "$ROOT/data/setup.log"; exit 1; }
rm "$ROOT/data/setup.log"
mv "$ROOT/data/ref.json.new" "$ROOT/data/ref.json"
cd "$ROOT" && node scripts/tree-icons.mjs || echo "Passive pictures were skipped. They need zstd (on a Mac: brew install zstd)"
echo "Path of Building $TAG is ready."
