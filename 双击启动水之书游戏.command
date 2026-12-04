#!/bin/bash
cd "$(dirname "$0")" || exit 1
PORT=8889
if ! lsof -i :$PORT >/dev/null 2>&1; then
  nohup python3 -m http.server $PORT --bind 0.0.0.0 >/tmp/avatar-water-server.log 2>&1 &
  sleep 1
fi
open "http://localhost:$PORT/"
