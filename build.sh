#!/usr/bin/env bash
# Build script for macOS and Linux. Run ./build.sh help for the commands.
set -euo pipefail
cd "$(dirname "$0")"

DEVICE="${DEVICE:-epix2}"
KEY="${DEVELOPER_KEY:-developer_key.der}"
TYPECHECK="${TYPECHECK:-1}"
NAME=ClassicSand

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

case "${1:-all}" in
  assets)  deps; image_tools; npm run generate ;;
  preview) deps; npm run preview ;;
  test)    deps; npm test ;;
  compile) compile -o "bin/$NAME.prg"; echo "Compiled bin/$NAME.prg for $DEVICE" ;;
  release) compile -r -o "bin/$NAME.prg"; echo "Compiled release build bin/$NAME.prg for $DEVICE" ;;
  package) find_sdk; make_key; mkdir -p bin; "$SDK/bin/monkeyc" -f monkey.jungle -y "$KEY" -e -r -l "$TYPECHECK" -o "bin/$NAME.iq"; echo "Store package: bin/$NAME.iq" ;;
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
./build.sh assets | preview | test

Variables: DEVICE=epix2  DEVELOPER_KEY=path  CONNECTIQ_SDK=path  TYPECHECK=0..3
           PNG_COLORS=2..256 (AMOLED dials, default 128)
H
  ;;
esac
