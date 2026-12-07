#!/usr/bin/env sh
# Builds the signed release APK and prints its path. Run via `npm run android:apk` (from web/).
# Capacitor 9 / AGP 9 compile with Java 21 source level => needs a JDK >= 21 (not 17).
set -e
cd "$(dirname "$0")/.."
major() { "$1/bin/java" -version 2>&1 | sed -n '1s/.*"\([0-9]*\).*/\1/p'; }
if [ -z "${JAVA_HOME:-}" ] || [ "$(major "$JAVA_HOME")" -lt 21 ]; then
  if command -v /usr/libexec/java_home >/dev/null 2>&1; then JAVA_HOME="$(/usr/libexec/java_home -v 21+)"; export JAVA_HOME; fi
fi
echo "JAVA_HOME=$JAVA_HOME"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
./gradlew --console=plain assembleRelease
apk="$(pwd)/app/build/outputs/apk/release/app-release.apk"
[ -f "$apk" ] || { echo "ERROR: $apk not produced (unsigned build gives app-release-unsigned.apk)"; exit 1; }
"$ANDROID_HOME"/build-tools/*/apksigner verify --print-certs "$apk" 2>/dev/null | head -3 || true
echo "APK: $apk"
