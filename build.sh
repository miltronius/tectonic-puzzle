#!/bin/sh
# Stellt die Dateien für die Veröffentlichung in _site zusammen: ./build.sh <version>
set -eu
cd "$(dirname "$0")"
rm -rf _site
mkdir _site
cp -r style.css engine.js app.js manifest.webmanifest fonts icons _site/
sed "s/^const VERSION = .*/const VERSION = '${1:-dev}';/" sw.js > _site/sw.js
# Auch Unveröffentlichtes ist online, darum steht neben der Version der Commit
build="${1:+ ($(printf %.7s "$1"))}"
sed "s/<span id=\"build\">/&$build/" index.html > _site/index.html
