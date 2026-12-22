#!/bin/sh
# Builds the blog and swaps it in on the server.
# GANGIO_HOST=user@server GANGIO_KEY=path/to/key sh tools/publish.sh
set -eu
cd "$(dirname "$0")/.."
npm run build
test -s dist/blog.html && test -s dist/blog/sitemap.xml
tar -C dist -czf - blog blog.html | ssh -i "$GANGIO_KEY" "$GANGIO_HOST" '
  set -e
  new=$(mktemp -d); tar -xzf - -C "$new"; chmod -R a+rX "$new"
  cd /var/www/gangio-site
  sudo rm -rf blog.old; [ ! -d blog ] || sudo mv blog blog.old
  sudo cp -r "$new/blog" blog; sudo cp "$new/blog.html" blog.html; rm -rf "$new"'
echo Published.
