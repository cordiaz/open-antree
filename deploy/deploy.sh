#!/usr/bin/env bash
# Updates the production checkout to origin/main, builds it, applies database
# migrations and restarts the services. Run as root: sudo deploy/deploy.sh
set -euo pipefail

APP_DIR=${APP_DIR:-/srv/open-antree}
APP_USER=${APP_USER:-antree}
ENV_FILE=${ENV_FILE:-/etc/open-antree/production.env}
BRANCH=${BRANCH:-main}

as_app() { runuser -u "$APP_USER" -- "$@"; }

cd "$APP_DIR"
as_app git fetch --quiet origin "$BRANCH"
as_app git reset --quiet --hard "origin/$BRANCH"
echo "Deploying $(as_app git log --oneline -1)"

# Without NODE_ENV=production, so the build tools are installed.
as_app pnpm install --frozen-lockfile
# Built per app rather than through turbo, whose cache and env filtering
# would ignore the production API_URL.
as_app pnpm --filter api build
as_app env API_URL="$(grep '^API_URL=' "$ENV_FILE" | cut -d= -f2-)" pnpm --filter web build
as_app bash -c "set -a; . '$ENV_FILE'; set +a; pnpm --filter api db:migrate"

systemctl restart open-antree-api open-antree-web
sleep 3
systemctl is-active --quiet open-antree-api open-antree-web
echo "Deployed."
