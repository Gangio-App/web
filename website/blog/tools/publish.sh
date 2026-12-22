#!/bin/sh
# Sends the blog to the server and publishes it there. The server is the one place
# that builds, so posts written in the admin panel are kept. Get those first with
#   sh tools/publish.sh pull
# GANGIO_HOST=user@server GANGIO_KEY=path/to/key sh tools/publish.sh
set -eu
cd "$(dirname "$0")/.."
DIR=/home/ubuntu/gangio/blog
run() { ssh -i "$GANGIO_KEY" "$GANGIO_HOST" "$1"; }

if [ "${1:-}" = pull ]; then
  run "cd $DIR && tar -czf - src/content/posts public/blog" | tar -xzf -
  echo "Got the posts and pictures from the server."
  exit
fi

# newer files on the server win, and posts deleted in the panel stay deleted
tar -czf - --exclude=node_modules --exclude=dist --exclude=.astro --exclude=look . | run "
  set -e
  new=\$(mktemp -d); tar -xzf - -C \"\$new\"
  sudo mkdir -p $DIR; sudo cp -ru --no-preserve=ownership \"\$new/.\" $DIR/; rm -rf \"\$new\"
  cd $DIR
  if [ -f .deleted ]; then while read -r id; do [ -z \"\$id\" ] || sudo rm -f \"src/content/posts/\$id.md\"; done < .deleted; fi
  sudo touch .publish"
echo "Sent. Waiting for the server to publish…"
sleep 3
for _ in $(seq 60); do
  s=$(run "[ -e $DIR/.publish ] && echo waiting || cat $DIR/.status.json")
  case "$s" in *'"idle"'*) echo Published.; exit ;; *'"failed"'*) echo "$s"; exit 1 ;; esac
  sleep 5
done
echo "Still building. Look at $DIR/.status.json"; exit 1
