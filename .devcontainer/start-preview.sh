#!/usr/bin/env bash
set -eu
if ! curl -fsS http://localhost:4000/ >/dev/null 2>&1; then
  nohup npm run start:development -- --host 0.0.0.0 --allowed-hosts .app.github.dev > /tmp/cockpitcad-preview.log 2>&1 < /dev/null &
fi
