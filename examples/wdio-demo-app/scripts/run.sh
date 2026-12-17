#!/usr/bin/env sh
# Runs the example on the device adb lists: installs the pinned app, generates
# the flows, runs them, and writes results/report.html. Exits non-zero when a
# scenario failed. GHERKIN_MAESTRO overrides the CLI (default: this checkout's).
set -eu
cd "$(dirname "$0")/.."
CLI="${GHERKIN_MAESTRO:-node ../../bin/gherkin-maestro.cjs}"
APK=app/android.wdio.native.app.v2.2.0.apk

[ -f "$APK" ] || scripts/fetch-app.sh
adb install -r "$APK"
$CLI generate --config gherkin-maestro.config.yaml --target android
rm -rf results

status=0
maestro test generated/ --test-output-dir results --format junit --output results/junit.xml || status=$?
$CLI report --config gherkin-maestro.config.yaml --target android --results results --output results/report.html
$CLI summary --config gherkin-maestro.config.yaml --target android --results results ${GITHUB_STEP_SUMMARY:+--github} || status=1
exit "$status"
