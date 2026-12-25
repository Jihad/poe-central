#!/bin/sh
# Starts the app in its container. The first time, it also reads the item facts and picture names from the wiki.
# If the wiki does not answer, the app starts without them: the button at the bottom of the Currency atlas tries again.
for part in library icons; do
  [ -f "$POE_CENTRAL_SAVED/$part.json" ] || node "scripts/refresh-$part.ts" || echo "The wiki did not give the $part. The app starts without."
done
exec node_modules/.bin/next start -H 0.0.0.0 -p 3737
