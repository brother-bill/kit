#!/usr/bin/env bash
# Run ngx-ui VRT — or rebaseline with `update` — inside the canonical
# rendering container.
#
#   libs/kit/ngx-ui/scripts/vrt-in-container.sh          # verify
#   libs/kit/ngx-ui/scripts/vrt-in-container.sh update   # re-capture baselines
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

cd "$(dirname "$0")/../../../.."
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
    -w /workspace/libs/kit/ngx-ui \
    -e PLAYWRIGHT_BROWSERS_PATH=/vrt-browsers \
    -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
    node:22-bookworm bash -ec "
        corepack enable >/dev/null

        # --config.verify-deps-before-run=false on EVERY pnpm call here, and it
        # is load-bearing rather than tidy.
        #
        # pnpm 11 verifies node_modules before each exec/run. node_modules is
        # the HOST's, bind-mounted, and .modules.yaml records the host's store
        # path - which does not exist inside this container. pnpm reads that as
        # a broken install and offers to purge node_modules; with no TTY it
        # aborts instead, with ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY. That
        # abort is the friendly outcome. Answering the prompt (CI=true, or
        # confirmModulesPurge=false) would let it DELETE THE HOST'S
        # node_modules, which is why this turns the check off rather than
        # satisfying it: the install is fine, only the recorded store path is
        # unreachable from in here.
        PNPM='pnpm --config.verify-deps-before-run=false'

        # Not silenced. This shells out to apt-get, so it is the step most
        # likely to fail on a machine with no network route to the Debian
        # mirrors - and when it did, set -e killed the run with an empty log
        # and a bare exit 1, which tells the operator nothing at all.
        if ! \$PNPM exec playwright install-deps chromium; then
            echo 'vrt-in-container: playwright install-deps chromium failed.' >&2
            echo 'Two things it does, either of which can be the cause:' >&2
            echo '  - apt-get for the Chromium system libraries: no network' >&2
            echo '    route to the Debian mirrors.' >&2
            echo '  - pnpm resolving the workspace first: read the error above' >&2
            echo '    for ERR_PNPM_*, which is a pnpm problem and not a network' >&2
            echo '    one however much this message used to insist otherwise.' >&2
            exit 1
        fi
        \$PNPM exec playwright install chromium
        trap 'chown -R \"\$HOST_UID:\$HOST_GID\" storybook-static .storybook/__image_snapshots__ /vrt-browsers 2>/dev/null || true' EXIT
        \$PNPM run build-storybook
        \$PNPM run $SCRIPT
    "
