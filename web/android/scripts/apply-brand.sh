#!/usr/bin/env sh
# Copies launcher icon art into the Android resources, resized per density (macOS `sips`).
# Usage: sh android/scripts/apply-brand.sh [source-dir]
#   source-dir defaults to <repo>/brand/android if it exists, else android/brand-placeholder.
# Expected files in source-dir:
#   ic_launcher_foreground.png   432x432 transparent, artwork inside the centre 264px safe zone
#   ic_launcher_monochrome.png   432x432 transparent, single-colour silhouette (Android 13 themed icons)
#   ic_launcher.png              512x512 full-bleed square (legacy/round icon, also used for the splash)
#   background-color.txt         optional, e.g. "#0D0F1A" (adaptive background + splash background)
set -e
here="$(cd "$(dirname "$0")/.." && pwd)"
src="${1:-}"
if [ -z "$src" ]; then
  if [ -d "$here/../../brand/android" ]; then src="$here/../../brand/android"; else src="$here/brand-placeholder"; fi
fi
res="$here/app/src/main/res"
echo "brand source: $src"
rs() { sips -z "$3" "$3" "$1" --out "$2" >/dev/null; }
for d in mdpi:108:48 hdpi:162:72 xhdpi:216:96 xxhdpi:324:144 xxxhdpi:432:192; do
  dpi=${d%%:*}; rest=${d#*:}; layer=${rest%%:*}; legacy=${rest#*:}
  mkdir -p "$res/mipmap-$dpi"
  rs "$src/ic_launcher_foreground.png" "$res/mipmap-$dpi/ic_launcher_foreground.png" "$layer"
  rs "$src/ic_launcher_monochrome.png" "$res/mipmap-$dpi/ic_launcher_monochrome.png" "$layer"
  rs "$src/ic_launcher.png" "$res/mipmap-$dpi/ic_launcher.png" "$legacy"
  rs "$src/ic_launcher.png" "$res/mipmap-$dpi/ic_launcher_round.png" "$legacy"
done
color="#0D0F1A"; [ -f "$src/background-color.txt" ] && color="$(tr -d ' \n\r' < "$src/background-color.txt")"
cat > "$res/values/ic_launcher_background.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">$color</color>
</resources>
XML
echo "done (background $color)"
