#!/bin/bash
# Runs on the server when something asks for a publish. Builds in a closed
# container without network, then swaps the finished blog in.
set -uo pipefail
DIR=/home/ubuntu/gangio/blog SITE=/var/www/gangio-site IMAGE=node:24-alpine
cd "$DIR" || exit 1
rm -f .publish
started=$(date -u +%FT%TZ)
say() { printf '%s\n' "$1" > .status.tmp && mv .status.tmp .status.json; }
last=$(grep -o '"built":"[^"]*"' .status.json 2>/dev/null | cut -d'"' -f4)
say "{\"state\":\"building\",\"built\":\"$last\"}"
fail() { say "{\"state\":\"failed\",\"built\":\"$last\",\"error\":\"$1\"}"; exit 0; }
box=(docker run --rm --memory 1100m --cpus 1.5 -v "$DIR":/blog -w /blog -e ASTRO_TELEMETRY_DISABLED=1)

want=$(sha256sum package-lock.json | cut -d' ' -f1)
if [ "$(cat .modules 2>/dev/null)" != "$want" ]; then
  timeout 600 "${box[@]}" "$IMAGE" npm ci --no-audit --no-fund > .build.log 2>&1 || fail "The build tools didn't install"
  echo "$want" > .modules
fi
timeout 600 "${box[@]}" --network none "$IMAGE" node node_modules/astro/bin/astro.mjs build > .build.log 2>&1 || fail "A post has a mistake. See .build.log on the server."
[ -s dist/blog.html ] && [ -s dist/blog/sitemap.xml ] || fail "The build came out empty"

chmod -R a+rX dist
rm -rf "$SITE/blog.new" "$SITE/blog.old"
cp -r dist/blog "$SITE/blog.new" && cp dist/blog.html "$SITE/blog.html.new" || fail "The server couldn't copy the pages"
[ ! -d "$SITE/blog" ] || mv "$SITE/blog" "$SITE/blog.old"
mv "$SITE/blog.new" "$SITE/blog" && mv "$SITE/blog.html.new" "$SITE/blog.html"
say "{\"state\":\"idle\",\"built\":\"$started\"}"
