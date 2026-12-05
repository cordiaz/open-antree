#!/usr/bin/env bash
# Checks the live site the way a visitor reaches it (DNS, Caddy, certificate,
# API, database and Redis) and the free disk space, then reports to
# HEALTH_PING_URL: the plain URL when all is well, /fail with the reason
# otherwise. The monitoring service alerts on a failure, and also when pings
# stop arriving, which covers the whole server being down.
# Runs every 5 minutes from open-antree-healthcheck.timer, with settings from
# /etc/open-antree/ops.env (see ops.env.example).
set -uo pipefail

HEALTH_URL=${HEALTH_URL:?set HEALTH_URL, e.g. https://antree.example.com/api/health}
HEALTH_PING_URL=${HEALTH_PING_URL:-}
DISK_MAX_PERCENT=${DISK_MAX_PERCENT:-90}

problems=()
body=$(curl -fsS -m 15 "$HEALTH_URL" 2>&1)
if [[ $? -ne 0 ]]; then
  problems+=("site: $body")
elif [[ $body != *'"status":"ok"'* ]]; then
  problems+=("health: $body")
fi
disk=$(df --output=pcent / | tail -1 | tr -dc '0-9')
if ((disk > DISK_MAX_PERCENT)); then
  problems+=("disk: ${disk}% used")
fi

if ((${#problems[@]})); then
  report=$(printf '%s\n' "${problems[@]}")
  echo "Unhealthy: $report" >&2
  path=/fail
else
  report="ok, disk ${disk}%"
  echo "$report"
  path=
fi
if [[ -n $HEALTH_PING_URL ]]; then
  curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$report" \
    "$HEALTH_PING_URL$path" || echo "Could not reach $HEALTH_PING_URL" >&2
fi
[[ -z $path ]]
