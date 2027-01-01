#!/bin/sh
# Stellt die Dateien für die Veröffentlichung in _site zusammen: ./build.sh <version>
set -eu
cd "$(dirname "$0")"
rm -rf _site
mkdir _site
cp -r index.html style.css engine.js app.js manifest.webmanifest fonts icons _site/
sed "s/^const VERSION = .*/const VERSION = '${1:-dev}';/" sw.js > _site/sw.js
