#!/bin/bash
# `npm run check`, its independent parts side by side: the same checks, one log each, 3-5 minutes. Red if any part is.
#   bash scripts/check.sh [folder for the logs]
L="${1:-$(mktemp -d)}/chk"; rm -rf "$L"; mkdir -p "$L"; echo "logs: $L"
r(){ n=$1; shift; "$@" > "$L/$n.log" 2>&1; echo "$n $?" >> "$L/rc"; }
r typecheck npm run -s typecheck & r server npm run -s typecheck:server & r lint npm run -s lint & r format npm run -s format:check & r len npm run -s check:filelength & 
wait
r balance npm run -s check:balance & r verify npm run -s check:verify & r grow npm run -s check:grow & 
wait
r coverage npm run -s coverage &
( r build npx vite build; r bundle npm run -s check:bundle ) &
wait
sort "$L/rc" | tr '\n' ' '; echo; grep -E "Tests  |Test Files" "$L/coverage.log"; tail -4 "$L/bundle.log"; for n in $(awk '$2!=0{print $1}' "$L/rc"); do echo "== $n"; tail -25 "$L/$n.log"; done
! grep -qv " 0$" "$L/rc"
