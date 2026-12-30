#!/usr/bin/env bash
# Build script for macOS and Linux. Run ./build.sh help for the commands.
set -euo pipefail
cd "$(dirname "$0")"

DEVICE="${DEVICE:-epix2}"
KEY="${DEVELOPER_KEY:-developer_key.der}"
TYPECHECK="${TYPECHECK:-1}"
NAME=ClassicSand
# The beta is a separate app in the store, so it needs its own id. The production id is in manifest.xml.
BETA_ID=578e74d1-a4b1-4acf-9c4b-5ed9a2bd77e8

if [ "$(uname)" = Darwin ]; then CIQ="$HOME/Library/Application Support/Garmin/ConnectIQ"; else CIQ="$HOME/.Garmin/ConnectIQ"; fi

die() { echo "error: $*" >&2; exit 1; }

find_sdk() {
  SDK="${CONNECTIQ_SDK:-}"
  if [ -z "$SDK" ] && [ -f "$CIQ/current-sdk.cfg" ]; then SDK="$(tr -d '\r\n' < "$CIQ/current-sdk.cfg")"; fi
  [ -n "$SDK" ] && [ -x "${SDK%/}/bin/monkeyc" ] || die "Connect IQ SDK not found. Install it with Garmin's SDK Manager, or set CONNECTIQ_SDK to the SDK folder."
  SDK="${SDK%/}"
  java -version >/dev/null 2>&1 || die "Java is needed by the Garmin compiler. On macOS: brew install --cask temurin"
  [ -d "$CIQ/Devices/$DEVICE" ] || echo "warning: device '$DEVICE' was not found in $CIQ/Devices. Download it in the SDK Manager." >&2
}
make_key() {
  [ -f "$KEY" ] && return
  echo "Creating a developer key: $KEY (keep it: app updates must be signed with the same key)"
  openssl genrsa -out developer_key.pem 4096 2>/dev/null
  openssl pkcs8 -topk8 -inform PEM -outform DER -in developer_key.pem -out "$KEY" -nocrypt
}
deps() { [ -d node_modules ] || npm ci; }
image_tools() {
  for tool in pngquant oxipng; do
    command -v "$tool" >/dev/null || die "$tool is needed to compress the generated images. On macOS: brew install pngquant oxipng"
  done
}
compile() {
  find_sdk; make_key; mkdir -p bin
  "$SDK/bin/monkeyc" -f monkey.jungle -d "$DEVICE" -y "$KEY" -l "$TYPECHECK" -w "$@" \
    || die "Compilation failed. If only type checks fail, try: TYPECHECK=0 ./build.sh compile"
}
# package <output> <jungle file>: a signed .iq with every watch in the manifest
package() {
  find_sdk; make_key; mkdir -p bin
  "$SDK/bin/monkeyc" -f "$2" -y "$KEY" -e -r -l "$TYPECHECK" -o "$1" || die "Packaging failed"
}
# The production manifest and jungle with the beta id, made again for every build so that they always match.
# A second jungle cannot replace the manifest, and paths in a jungle are relative to it, so the copy is next
# to monkey.jungle until the build ends.
beta_files() {
  mkdir -p bin
  sed -E "s/(<iq:application id=\")[^\"]*/\1$BETA_ID/" manifest.xml > bin/manifest-beta.xml
  grep -q "<iq:application id=\"$BETA_ID\"" bin/manifest-beta.xml || die "Could not set the beta id in bin/manifest-beta.xml"
  trap 'rm -f beta.jungle' EXIT
  sed -E 's#^project\.manifest *=.*#project.manifest = bin/manifest-beta.xml#' monkey.jungle > beta.jungle
  grep -q '^project.manifest = bin/manifest-beta.xml$' beta.jungle || die "Could not set the manifest in beta.jungle"
}

case "${1:-all}" in
  assets)  deps; image_tools; npm run generate ;;
  preview) deps; npm run preview ;;
  test)    deps; npm test ;;
  compile) compile -o "bin/$NAME.prg"; echo "Compiled bin/$NAME.prg for $DEVICE" ;;
  release) compile -r -o "bin/$NAME.prg"; echo "Compiled release build bin/$NAME.prg for $DEVICE" ;;
  package) package "bin/$NAME.iq" monkey.jungle; echo "Store package: bin/$NAME.iq" ;;
  beta)    beta_files; package "bin/$NAME-beta.iq" beta.jungle; echo "Beta package: bin/$NAME-beta.iq (app id $BETA_ID)" ;;
  run)
    compile -o "bin/$NAME.prg"
    "$SDK/bin/connectiq" >/dev/null 2>&1 &
    sleep 6 # give the simulator time to open
    "$SDK/bin/monkeydo" "bin/$NAME.prg" "$DEVICE" ;;
  all)     deps; image_tools; npm run build; compile -o "bin/$NAME.prg"; echo "Compiled bin/$NAME.prg for $DEVICE" ;;
  *) cat <<'H'
./build.sh            Generate assets, make previews, run tests, compile
./build.sh compile    Compile only (the generated assets are already in the project)
./build.sh run        Compile and open in the Connect IQ simulator
./build.sh release    Optimized build without debug information
./build.sh package    .iq file for the Connect IQ Store
./build.sh beta       .iq file for a beta upload, with its own app id
./build.sh assets | preview | test

Variables: DEVICE=epix2  DEVELOPER_KEY=path  CONNECTIQ_SDK=path  TYPECHECK=0..3
           PNG_COLORS=2..256 (AMOLED dials, default 128)
H
  ;;
esac
