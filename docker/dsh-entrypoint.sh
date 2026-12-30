#!/bin/sh
set -eu
if [ ! -f "$DSH_HOME/profiles/web/package.json" ]; then
  mkdir -p "$DSH_HOME"
  cp -a /opt/dsh-template/. "$DSH_HOME/"
fi
BIND=$(node -e 'const os=require("node:os");const ip=Object.values(os.networkInterfaces()).flat().find(x=>x.family==="IPv4"&&!x.internal);if(!ip)process.exit(1);console.log(ip.address)')
exec dsh --profile web --host "$BIND" --port 3080 --no-open --trusted-host "$DSH_TRUSTED_HOST"
