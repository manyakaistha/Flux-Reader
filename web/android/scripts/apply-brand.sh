#!/usr/bin/env sh
# Copies launcher icon + splash art into the Android resources, resized per density (macOS `sips`).
# Usage: sh android/scripts/apply-brand.sh [source-dir]     (run from web/, or anywhere)
#   source-dir defaults to <repo>/brand/android if it exists, else android/brand-placeholder.
# Files in source-dir:
#   ic_launcher_foreground.png   432x432 transparent, artwork inside the centre 264px safe zone   (required)
#   ic_launcher_background.png   432x432 opaque background layer                                  (optional; else solid colour)
#   ic_launcher_monochrome.png   432x432 transparent silhouette (Android 13 themed icons)         (required)
#   ic_launcher.png              512x512 legacy square icon                                       (required)
#   ic_launcher_round.png        512x512 legacy round icon                                        (optional; falls back to ic_launcher.png)
#   splash.png                   square, large; shown as the window background while the WebView loads (optional)
#   background-color.txt         optional hex, e.g. "#0B0D14": adaptive bg fallback + system splash background
set -e
here="$(cd "$(dirname "$0")/.." && pwd)"
src="${1:-}"
if [ -z "$src" ]; then
  if [ -d "$here/../../brand/android" ]; then src="$(cd "$here/../../brand/android" && pwd)"; else src="$here/brand-placeholder"; fi
fi
res="$here/app/src/main/res"
echo "brand source: $src"
rs() { sips -z "$3" "$3" "$1" --out "$2" >/dev/null; }
round="$src/ic_launcher_round.png"; [ -f "$round" ] || round="$src/ic_launcher.png"
for d in mdpi:108:48 hdpi:162:72 xhdpi:216:96 xxhdpi:324:144 xxxhdpi:432:192; do
  dpi=${d%%:*}; rest=${d#*:}; layer=${rest%%:*}; legacy=${rest#*:}
  mkdir -p "$res/mipmap-$dpi"
  rs "$src/ic_launcher_foreground.png" "$res/mipmap-$dpi/ic_launcher_foreground.png" "$layer"
  rs "$src/ic_launcher_monochrome.png" "$res/mipmap-$dpi/ic_launcher_monochrome.png" "$layer"
  rs "$src/ic_launcher.png" "$res/mipmap-$dpi/ic_launcher.png" "$legacy"
  rs "$round" "$res/mipmap-$dpi/ic_launcher_round.png" "$legacy"
  if [ -f "$src/ic_launcher_background.png" ]; then rs "$src/ic_launcher_background.png" "$res/mipmap-$dpi/ic_launcher_background.png" "$layer"; else rm -f "$res/mipmap-$dpi/ic_launcher_background.png"; fi
done
color="#0B0D14"; [ -f "$src/background-color.txt" ] && color="$(tr -d ' \n\r' < "$src/background-color.txt")"
# Adaptive background: PNG layer when provided, else the solid colour.
if [ -f "$src/ic_launcher_background.png" ]; then bg='@mipmap/ic_launcher_background'; else bg='@color/ic_launcher_background'; fi
cat > "$res/values/ic_launcher_background.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">$color</color>
</resources>
XML
for f in ic_launcher ic_launcher_round; do
cat > "$res/mipmap-anydpi-v26/$f.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="$bg"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
XML
done
# Window background while the WebView loads: solid colour + centred splash art (if any).
mkdir -p "$res/drawable-nodpi" "$res/drawable"
if [ -f "$src/splash.png" ]; then
  sips -Z 1600 "$src/splash.png" --out "$res/drawable-nodpi/splash.png" >/dev/null
  cat > "$res/drawable/splash_window.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/ic_launcher_background"/>
    <item><bitmap android:src="@drawable/splash" android:gravity="center"/></item>
</layer-list>
XML
else
  rm -f "$res/drawable-nodpi/splash.png"
  cat > "$res/drawable/splash_window.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/ic_launcher_background"/>
</layer-list>
XML
fi
echo "done (background $color)"
