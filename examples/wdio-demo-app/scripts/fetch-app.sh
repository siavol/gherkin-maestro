#!/usr/bin/env sh
# Downloads the pinned release of the app under test into app/.
set -eu
VERSION=2.2.0
cd "$(dirname "$0")/.."
mkdir -p app
curl -fL -o "app/android.wdio.native.app.v$VERSION.apk" \
  "https://github.com/webdriverio/native-demo-app/releases/download/v$VERSION/android.wdio.native.app.v$VERSION.apk"
