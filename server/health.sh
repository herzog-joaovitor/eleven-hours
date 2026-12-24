#!/usr/bin/env bash
# Asks the server whether it and its database are well. The Java image has no curl, so bash opens the connection.
set -euo pipefail
exec 3<> /dev/tcp/127.0.0.1/8080
printf 'GET /actuator/health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' >&3
grep -q '"status":"UP"' <&3
