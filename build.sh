#!/usr/bin/env bash
# Build script for macOS and Linux. Run ./build.sh help for the commands.
set -euo pipefail
cd "$(dirname "$0")"

DEVICE="${DEVICE:-epix2}"
KEY="${DEVELOPER_KEY:-developer_key.der}"
TYPECHECK="${TYPECHECK:-1}"
export FACE="${FACE:-classic-sand}"
FACE_DIR="faces/$FACE"

if [ "$(uname)" = Darwin ]; then CIQ="$HOME/Library/Application Support/Garmin/ConnectIQ"; else CIQ="$HOME/.Garmin/ConnectIQ"; fi

die() { echo "error: $*" >&2; exit 1; }

[ -f "$FACE_DIR/face.env" ] || die "No watch face '$FACE'. There are: $(ls faces | tr '\n' ' ')"
. "$FACE_DIR/face.env" # NAME, TITLE and BETA_ID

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
# A face that is not painted by the theme generators has its own tools.
generate() { if [ -f "$FACE_DIR/tools/generate.js" ]; then node "$FACE_DIR/tools/generate.js"; else image_tools; npm run generate; fi; }
preview() { if [ -f "$FACE_DIR/tools/preview.js" ]; then node "$FACE_DIR/tools/preview.js"; else npm run preview; fi; }
compile() {
  find_sdk; make_key; mkdir -p bin
  "$SDK/bin/monkeyc" -f "$FACE_DIR/monkey.jungle" -d "$DEVICE" -y "$KEY" -l "$TYPECHECK" -w "$@" \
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
  local manifest="bin/manifest-$NAME-beta.xml" jungle="$FACE_DIR/beta.jungle"
  mkdir -p bin
  sed -E "s/(<iq:application id=\")[^\"]*/\1$BETA_ID/" "$FACE_DIR/manifest.xml" > "$manifest"
  grep -q "<iq:application id=\"$BETA_ID\"" "$manifest" || die "Could not set the beta id in $manifest"
  trap 'rm -f "$FACE_DIR/beta.jungle"' EXIT
  sed -E "s#^project\.manifest *=.*#project.manifest = ../../$manifest#" "$FACE_DIR/monkey.jungle" > "$jungle"
  grep -q "^project.manifest = ../../$manifest\$" "$jungle" || die "Could not set the manifest in $jungle"
}

case "${1:-all}" in
  assets)  deps; generate ;;
  preview) deps; preview ;;
  test)    deps; npm test ;;
  compile) compile -o "bin/$NAME.prg"; echo "Compiled bin/$NAME.prg for $DEVICE" ;;
  release) compile -r -o "bin/$NAME.prg"; echo "Compiled release build bin/$NAME.prg for $DEVICE" ;;
  package) package "bin/$NAME.iq" "$FACE_DIR/monkey.jungle"; echo "Store package: bin/$NAME.iq" ;;
  beta)    beta_files; package "bin/$NAME-beta.iq" "$FACE_DIR/beta.jungle"; echo "Beta package: bin/$NAME-beta.iq (app id $BETA_ID)" ;;
  run)
    compile -o "bin/$NAME.prg"
    "$SDK/bin/connectiq" >/dev/null 2>&1 &
    sleep 6 # give the simulator time to open
    "$SDK/bin/monkeydo" "bin/$NAME.prg" "$DEVICE" ;;
  all)     deps; generate; preview; npm test; compile -o "bin/$NAME.prg"; echo "Compiled bin/$NAME.prg for $DEVICE" ;;
  *) cat <<'H'
./build.sh            Generate assets, make previews, run tests, compile
./build.sh compile    Compile only (the generated assets are already in the project)
./build.sh run        Compile and open in the Connect IQ simulator
./build.sh release    Optimized build without debug information
./build.sh package    .iq file for the Connect IQ Store
./build.sh beta       .iq file for a beta upload, with its own app id
./build.sh assets | preview | test

Variables: FACE=classic-sand (a folder in faces/)
           DEVICE=epix2  DEVELOPER_KEY=path  CONNECTIQ_SDK=path  TYPECHECK=0..3
           PNG_COLORS=2..256 (AMOLED dials, default 128)
H
  ;;
esac
