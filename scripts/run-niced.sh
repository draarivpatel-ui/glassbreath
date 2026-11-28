#!/bin/sh
set -eu
load=$(sysctl -n vm.loadavg | awk '{print $2}')
awk -v x="$load" 'BEGIN { exit !(x < 8) }' || { echo "load gate blocked: $load" >&2; exit 75; }
exec taskpolicy -c background nice -n 15 "$@"
