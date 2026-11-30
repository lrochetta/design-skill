#!/bin/sh
# Runs the visual-check fixtures in the official Playwright image, as the host user, with the
# repository mounted read-only. Run it on a host with Docker (CI or a test server), never a laptop:
#   sh tests/visual-check/run-docker.sh
set -eu
PW="${PW_VERSION:-1.55.0}"
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
docker run --rm --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT":/w:ro -w /w \
  "mcr.microsoft.com/playwright:v$PW-noble" sh -c "cd /tmp && npm i -s --no-audit --no-fund playwright@$PW >/dev/null \
  && cp /w/skills/design/scripts/visual-capture.mjs /tmp/ && node /w/tests/visual-check/run.mjs /tmp/visual-capture.mjs /tmp/vc"
