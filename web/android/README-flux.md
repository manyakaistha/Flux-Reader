# Flux Reader — Android Shell (`web/android`)

Capacitor 9 Android wrapper around the Vite/React app in `web/`.

- **`applicationId`**: `com.anonymous.rsvp_doc_reader_final`
- **App name**: `Flux`
- **SDK levels**: `minSdkVersion` 26, `compileSdkVersion` 37, `targetSdkVersion` 37 (see `variables.gradle`)
- **Platform helpers**: `web/src/lib/platform.ts` (hardware back button, system bars, edge-to-edge, wake lock, file picker `accept` helper, old-WebView polyfills)

## Prerequisites

- Node.js + npm (`cd web && npm install`)
- JDK **21+** (Capacitor 9 / AGP 9 compile with Java 21 source level; `scripts/build-apk.sh` auto-selects `/usr/libexec/java_home -v 21+` on macOS if `JAVA_HOME` is unset or `< 21`)
- Android SDK (`ANDROID_HOME`, defaults to `$HOME/Library/Android/sdk`)

## Release Signing (Secrets Outside Repo)

`app/build.gradle` reads release signing credentials in this order:

1. Environment variables: `FLUX_KEYSTORE_FILE`, `FLUX_KEYSTORE_PASSWORD`, `FLUX_KEY_ALIAS`, `FLUX_KEY_PASSWORD`
2. Properties file: `~/.flux-release/keystore.properties` with keys `storeFile`, `storePassword`, `keyAlias`, `keyPassword`

Never commit keystores or `keystore.properties` to git. To generate a new local release keystore:

```sh
mkdir -p ~/.flux-release && chmod 700 ~/.flux-release
keytool -genkeypair -v \
  -keystore ~/.flux-release/flux-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias flux
cat > ~/.flux-release/keystore.properties <<'EOF'
storeFile=/absolute/path/to/.flux-release/flux-release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=flux
keyPassword=YOUR_KEY_PASSWORD
EOF
chmod 600 ~/.flux-release/keystore.properties ~/.flux-release/flux-release.jks
```

If neither env vars nor `~/.flux-release/keystore.properties` exist, `assembleRelease` produces an unsigned APK (`app-release-unsigned.apk`).

## Brand Icons & Splash

Adaptive launcher icons (mdpi..xxxhdpi + `mipmap-anydpi-v26` foreground/background/monochrome), legacy icons, and splash (`drawable-nodpi/splash.png` + `drawable/splash_window.xml`) are generated from `brand/android/` via:

```sh
cd web
sh android/scripts/apply-brand.sh
```

## Build Signed Release APK

From `web/`:

```sh
npm run android:apk
```

This runs:
1. `npm run build` (`tsc -b && vite build`)
2. `cap sync android`
3. `sh android/scripts/build-apk.sh` (`./gradlew --console=plain assembleRelease` + `apksigner verify --print-certs`)

Output APK:
`web/android/app/build/outputs/apk/release/app-release.apk`

## Install & Test on Emulator / Device

```sh
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"

# Install release APK
"$ADB" install -r web/android/app/build/outputs/apk/release/app-release.apk

# Launch Flux
"$ADB" shell am start -n com.anonymous.rsvp_doc_reader_final/.MainActivity

# Push test fixtures for import via Android picker
sh web/e2e/fetch-fixtures.sh
"$ADB" push web/e2e/fixtures/pride-and-prejudice.epub /sdcard/Download/
"$ADB" push web/e2e/fixtures/attention.pdf /sdcard/Download/

# Tail WebView console logs if debugging
"$ADB" logcat | grep -i chromium
```

## Android File Picker Note

On Android (`DocumentsUI`), passing a strict `accept` filter on `<input type="file">` can grey out `.epub` files (often reported as `application/octet-stream`). `pickerAccept()` in `web/src/lib/platform.ts` returns `undefined` on native so all files are selectable, while `web/src/lib/import.ts` detects PDF/EPUB by magic bytes.
