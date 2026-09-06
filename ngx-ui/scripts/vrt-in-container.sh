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

# COREPACK_ENABLE_DOWNLOAD_PROMPT=0: on a fresh image corepack asks whether it
# may download pnpm and, with no TTY, waits forever. The run then dies before
# VRT starts, with an empty log and a bare exit 1.
docker run --rm --ipc=host \
    -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    -v "$PWD":/workspace \
    -v "$BROWSER_CACHE":/vrt-browsers \
    -w /workspace/libs/ngx-ui \
    -e PLAYWRIGHT_BROWSERS_PATH=/vrt-browsers \
    -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
    node:22-bookworm bash -ec "
        corepack enable >/dev/null
        # Not silenced. This shells out to apt-get, so it is the step most
        # likely to fail on a machine with no network route to the Debian
        # mirrors - and when it did, set -e killed the run with an empty log
        # and a bare exit 1, which tells the operator nothing at all.
        if ! pnpm exec playwright install-deps chromium; then
            echo 'vrt-in-container: playwright install-deps chromium failed.' >&2
            echo 'It installs the Chromium system libraries via apt-get, so this' >&2
            echo 'is usually no network route to the Debian mirrors.' >&2
            exit 1
        fi
        pnpm exec playwright install chromium
        trap 'chown -R \"\$HOST_UID:\$HOST_GID\" storybook-static .storybook/__image_snapshots__ /vrt-browsers 2>/dev/null || true' EXIT
        pnpm run build-storybook
        pnpm run $SCRIPT
    "
