#!/usr/bin/env bash
# Build a signed ClipNest APK without Gradle or Android Studio.
#
# Requirements:
#   - Android SDK command-line tools with platforms;android-35 and
#     build-tools;35.0.0 (set ANDROID_SDK_ROOT or install to .android-sdk)
#   - JDK 17+ (keytool, javac, apksigner)
#
# The debug signing key lives in .apk-secrets/ so rebuilds keep the same
# signature. It is intentionally gitignored; keep it if you want in-place
# updates, otherwise Android will ask you to uninstall the old app first.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-$ROOT/.android-sdk}"
BUILD_TOOLS="${BUILD_TOOLS_VERSION:-35.0.0}"
PLATFORM="${PLATFORM_VERSION:-android-35}"

BT="$SDK/build-tools/$BUILD_TOOLS"
ANDROID_JAR="$SDK/platforms/$PLATFORM/android.jar"
BUILD="$ROOT/.apk-build"
OUT="$ROOT/dist"
SECRETS="$ROOT/.apk-secrets"
KEYSTORE="$SECRETS/clipnest.keystore"

for tool in aapt2 d8 zipalign apksigner; do
  [ -x "$BT/$tool" ] || {
    echo "Missing $BT/$tool" >&2
    echo "Install it with: sdkmanager \"build-tools;$BUILD_TOOLS\" \"platforms;$PLATFORM\"" >&2
    exit 1
  }
done
[ -f "$ANDROID_JAR" ] || {
  echo "Missing $ANDROID_JAR" >&2
  echo "Install it with: sdkmanager \"platforms;$PLATFORM\"" >&2
  exit 1
}
command -v javac >/dev/null 2>&1 || { echo "javac is required." >&2; exit 1; }
command -v keytool >/dev/null 2>&1 || { echo "keytool is required." >&2; exit 1; }

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/gen" "$OUT" "$SECRETS"

echo "==> Compiling resources"
"$BT/aapt2" compile --dir "$ROOT/android/res" -o "$BUILD/resources.zip"

echo "==> Linking resources"
"$BT/aapt2" link \
  -o "$BUILD/app-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT/android/AndroidManifest.xml" \
  --java "$BUILD/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code 2 \
  --version-name 1.1 \
  "$BUILD/resources.zip"

echo "==> Compiling Java"
find "$ROOT/android/src" "$BUILD/gen" -name '*.java' -print0 \
  | xargs -0 javac -encoding UTF-8 -source 8 -target 8 \
      -bootclasspath "$ANDROID_JAR" -d "$BUILD/classes"

echo "==> Creating classes.dex"
find "$BUILD/classes" -name '*.class' -print0 \
  | xargs -0 "$BT/d8" --lib "$ANDROID_JAR" --min-api 24 --output "$BUILD/dex"
(cd "$BUILD/dex" && zip -q "$BUILD/app-unsigned.apk" classes.dex)

echo "==> Aligning"
"$BT/zipalign" -f -p 4 "$BUILD/app-unsigned.apk" "$BUILD/app-aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating signing key"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass clipnest \
    -keypass clipnest \
    -alias clipnest \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=ClipNest, OU=Mobile, O=ClipNest, L=Internet, ST=Internet, C=IN" \
    >/dev/null 2>&1
fi

echo "==> Signing"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:clipnest \
  --key-pass pass:clipnest \
  --out "$OUT/ClipNest.apk" \
  "$BUILD/app-aligned.apk"

echo "==> Verifying"
"$BT/apksigner" verify --print-certs "$OUT/ClipNest.apk"
"$BT/aapt2" dump badging "$OUT/ClipNest.apk" | sed -n '1,5p'

ls -lh "$OUT/ClipNest.apk"
echo "Built $OUT/ClipNest.apk"
