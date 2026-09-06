#!/usr/bin/env bash
# Run ngx-ui VRT — or rebaseline with `update` — inside the canonical
# rendering container.
#
#   libs/ngx-ui/scripts/vrt-in-container.sh          # verify
#   libs/ngx-ui/scripts/vrt-in-container.sh update   # re-capture baselines
#
# Image snapshots are only comparable on a matching rasterization stack, and
# the committed baselines are canonical for exactly one: node:22-bookworm +
# `playwright install-deps chromium` + the lockfile-pinned Chromium. That is
# the stack fleet agents run in (apps/fleet-runner/Dockerfile.agent) and the
# one .github/workflows/vrt.yml reconstructs. A bare-metal run on your host
# WILL fail on font rasterization noise — that is not drift, use this script.
#
# Reuses the host's node_modules via the bind mount (host must be linux
# x64, which WSL2 is), downloads Chromium into a cache dir kept next to
# your other caches, and chowns what the container wrote back to you.
set -euo pipefail

cd "$(dirname "$0")/../../.."
MODE="${1:-verify}"
SCRIPT="test-storybook:vrt"
[ "$MODE" = "update" ] && SCRIPT="test-storybook:vrt:update"

BROWSER_CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/ngx-ui-vrt-browsers"
mkdir -p "$BROWSER_CACHE"

docker run --rm --ipc=host \
    -v "$PWD":/workspace \
    -v "$BROWSER_CACHE":/vrt-browsers \
    -w /workspace/libs/ngx-ui \
    -e PLAYWRIGHT_BROWSERS_PATH=/vrt-browsers \
    -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
    node:22-bookworm bash -ec "
        corepack enable >/dev/null
        pnpm exec playwright install-deps chromium >/dev/null
        pnpm exec playwright install chromium
        trap 'chown -R \"\$HOST_UID:\$HOST_GID\" storybook-static .storybook/__image_snapshots__ /vrt-browsers 2>/dev/null || true' EXIT
        pnpm run build-storybook
        pnpm run $SCRIPT
    "
