#!/usr/bin/env bash
# Diagnose Docker Hub connectivity before trying to pull container images.
# Intended for Git Bash on Windows, macOS, and Linux.
set -u

request_status() {
  local url="$1"
  local status
  status="$(curl --silent --show-error --output /dev/null \
    --connect-timeout 8 --max-time 15 \
    --write-out '%{http_code}' "$url" 2>/dev/null)" || status="000"
  printf '%s' "${status:-000}"
}

auth_url='https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/postgres:pull'
registry_url='https://registry-1.docker.io/v2/'
auth_status="$(request_status "$auth_url")"
registry_status="$(request_status "$registry_url")"

printf '%s\n' 'Docker Hub connectivity diagnostics' '-----------------------------------'
printf '%-18s HTTP %s  %s\n' 'Auth token' "$auth_status" 'https://auth.docker.io/token'
printf '%-18s HTTP %s  %s\n' 'Registry API' "$registry_status" "$registry_url"

if [[ "$auth_status" == '200' && "$registry_status" == '401' ]]; then
  printf '\n%s\n' 'Expected responses received. Retry: docker pull postgres:18-alpine'
  exit 0
fi

if [[ "$auth_status" != '000' && "$registry_status" != '000' ]]; then
  cat <<MESSAGE

Both endpoints were reachable over HTTPS, but at least one returned an unexpected status.
Inspect proxy/filtering rules and retry later. Expected Auth token HTTP 200 and Registry API HTTP 401.
Observed: Auth token HTTP ${auth_status}; Registry API HTTP ${registry_status}.
MESSAGE
  exit 1
fi

cat <<'MESSAGE'

One or more Docker Hub endpoints timed out or could not be reached.
This is a host/Docker Desktop network issue, not evidence of a source-code error.
Do not delete Docker volumes or database data to fix a registry timeout.
Check Docker Desktop > Settings > Proxies, VPN/firewall/DNS, then retry from a second network.
MESSAGE
exit 1
