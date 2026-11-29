#!/bin/bash
# Samples memory, swap activity and load every 2 s until killed. usage: sample.sh <out>
out=$1; echo "time memAvailMB swapUsedMB si so load1 webMB workerMB pgMB" > $out
while true; do
  read -r si so < <(vmstat 1 2 | tail -1 | awk '{print $7, $8}')
  m=$(awk '/MemAvailable/{a=int($2/1024)}/SwapTotal/{t=$2}/SwapFree/{f=$2}END{print a, int((t-f)/1024)}' /proc/meminfo)
  s=$(sudo docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' talk-staging-web-1 talk-staging-worker-1 talk-staging-postgres-1 2>/dev/null | awk '{v=$2; if (v ~ /GiB/) {sub(/GiB/,"",v); v=v*1024} else {sub(/MiB/,"",v)}; printf "%d ", v}')
  echo "$(date -u +%T) $m $si $so $(cut -d' ' -f1 /proc/loadavg) $s" >> $out
  sleep 1
done
