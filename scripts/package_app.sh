#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 || $# -gt 4 ]]; then
    echo "usage: $0 <binary> <out.app> <bundle_id> [display_name]" >&2
    exit 2
fi

BIN_PATH="$1"
OUT_APP="$2"
BUNDLE_ID="$3"

if [[ ! -f "$BIN_PATH" ]]; then
    echo "error: binary not found: $BIN_PATH" >&2
    exit 1
fi

APP_BASE="$(basename "$OUT_APP" .app)"
DISPLAY_NAME="${4:-$APP_BASE}"
EXEC_NAME="$(basename "$BIN_PATH")"

rm -rf "$OUT_APP"
mkdir -p "$OUT_APP/Contents/MacOS" "$OUT_APP/Contents/Resources"
cp "$BIN_PATH" "$OUT_APP/Contents/MacOS/$EXEC_NAME"
chmod 755 "$OUT_APP/Contents/MacOS/$EXEC_NAME"

cat > "$OUT_APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>en</string>
    <key>CFBundleDisplayName</key>
    <string>${DISPLAY_NAME}</string>
    <key>CFBundleExecutable</key>
    <string>${EXEC_NAME}</string>
    <key>CFBundleIdentifier</key>
    <string>${BUNDLE_ID}</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>${APP_BASE}</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>0.1.0</string>
    <key>CFBundleVersion</key>
    <string>1</string>
    <key>LSMinimumSystemVersion</key>
    <string>14.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
EOF

codesign --force --deep --sign - "$OUT_APP"
echo "packaged: $OUT_APP ($BUNDLE_ID -> $EXEC_NAME)"
