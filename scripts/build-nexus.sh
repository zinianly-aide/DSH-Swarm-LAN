#!/bin/sh
set -eu
: "${NODE_IMAGE:?Set NODE_IMAGE to your approved Nexus base image}"
: "${NPM_REGISTRY:?Set NPM_REGISTRY to your approved Nexus npm repository}"
case "$NODE_IMAGE" in *.*/*|*:*/*) ;; *) echo 'Specify an explicit internal registry image' >&2; exit 2;; esac
case "$NPM_REGISTRY" in https://*|http://*) ;; *) echo 'NPM_REGISTRY must be a URL' >&2; exit 2;; esac
test -f runtime/package-lock.json || { echo 'Missing runtime lock; create via npm install --package-lock-only in runtime using internal npm registry' >&2; exit 2; }
docker build --build-arg NODE_IMAGE="$NODE_IMAGE" -t dsh-swarm-lan:0.2.0 .
if [ -n "${NPMRC_FILE:-}" ]; then
  docker build --secret "id=npmrc,src=$NPMRC_FILE" --build-arg NODE_IMAGE="$NODE_IMAGE" --build-arg NPM_REGISTRY="$NPM_REGISTRY" -f Dockerfile.dsh -t dsh-a2a-lan:0.2.2-rc.3 .
else
  docker build --build-arg NODE_IMAGE="$NODE_IMAGE" --build-arg NPM_REGISTRY="$NPM_REGISTRY" -f Dockerfile.dsh -t dsh-a2a-lan:0.2.2-rc.3 .
fi
