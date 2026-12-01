#!/bin/sh
# Pull-based updater, run every 2 minutes by the helix-update systemd timer (deploy/systemd/helix-update.timer), as
# root on the host. Pulls the :prod images, checks out the git commit they were built from (so the compose and Caddy
# files match what's running), and reconciles the stack. See docs/deployment.md.
set -eu

# Everything is in main(), which the shell reads in full before running: a checkout during this run can change this
# script itself, and sh would otherwise go on reading the new version part-way through.
main() {
  exec 9>"${HELIX_UPDATE_LOCK_FILE:-/run/helix-update.lock}"
  flock -n 9 || { echo "helix-update: already running; skipping" >&2; exit 0; }

  repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
  cd "$repo_dir"

  if [ ! -f .env ]; then
    echo "helix-update: no .env in $repo_dir; skipping" >&2
    exit 1
  fi

  docker compose -f docker-compose.prod.yml pull --quiet

  # Empty before the first deploy.yml run (#44) has ever tagged :prod; docker compose pull doesn't fail on that, so
  # this is the first place it'd show up. Treat it like "no update available" rather than erroring.
  rev=$(docker image inspect ghcr.io/dcl10/helix-reborn-api:prod --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' 2>/dev/null || true)

  if [ -n "$rev" ] && [ "$rev" != "$(git rev-parse HEAD)" ]; then
    if git fetch --quiet origin && git checkout --quiet --detach "$rev"; then
      :
    else
      echo "helix-update: failed to check out $rev; continuing with the current checkout" >&2
    fi
  fi

  up_output=$(docker compose -f docker-compose.prod.yml up -d --remove-orphans 2>&1)
  changed=$(printf '%s\n' "$up_output" | sed -n -E 's/^.*Container +([^ ]+) +(Created|Started|Recreated)$/\1/p' | tr '\n' ' ' | sed -E 's/ +$//')
  changed="${changed:-none}"

  docker image prune -f >/dev/null

  echo "helix-update: at $(git rev-parse --short HEAD), changed: $changed"
}

main
exit
