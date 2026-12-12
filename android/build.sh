#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${ANDROID_SDK_ROOT:?Set ANDROID_SDK_ROOT to an Android SDK with platform and build tools 35 installed}"
: "${MUSK_APK_KEYSTORE:?Set MUSK_APK_KEYSTORE to the signing keystore path}"
: "${MUSK_APK_STORE_PASSWORD:?Set MUSK_APK_STORE_PASSWORD to the signing keystore password}"
output="${1:-$PWD/Musk-Market-1.0.0.apk}"
tools="${ANDROID_BUILD_TOOLS:-$ANDROID_SDK_ROOT/build-tools/35.0.0}"
platform="$ANDROID_SDK_ROOT/platforms/android-35/android.jar"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp"/{res/drawable-nodpi,java,classes,dex} "$(dirname "$output")"
cp -a "$repo/android/res/." "$tmp/res/"
cp "$repo/public/images/musk-192.png" "$tmp/res/drawable-nodpi/app_icon.png"
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$repo/android/AndroidManifest.xml" \
  --java "$tmp/java" -o "$tmp/unsigned.apk" "$tmp/res.zip"
javac --release 8 -classpath "$platform" -d "$tmp/classes" \
  "$tmp/java/kr/muskmarket/app/R.java" "$repo/android/src/kr/muskmarket/app/MarketActivity.java"
jar cf "$tmp/classes.jar" -C "$tmp/classes" .
"$tools/d8" --lib "$platform" --min-api 23 --output "$tmp/dex" "$tmp/classes.jar"
(cd "$tmp/dex" && zip -q "$tmp/unsigned.apk" classes.dex)
"$tools/zipalign" -p -f 4 "$tmp/unsigned.apk" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$MUSK_APK_KEYSTORE" --ks-key-alias musk-market \
  --ks-pass env:MUSK_APK_STORE_PASSWORD --out "$output" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$output"
rm -f "$output.idsig"
