#!/usr/bin/env bash
# Runs on the macOS build machine, after `npx cap add ios`.
# Sets the things the generated Xcode project does not know about:
# version numbers, the Face ID prompt text, Files-app access, portrait only.
set -euo pipefail

PLIST="ios/App/App/Info.plist"
VERSION="$(node -p "require('./package.json').version")"
BUILD="${BUILD_NUMBER:-1}"
PB=/usr/libexec/PlistBuddy

set_key() { # key type value
  "$PB" -c "Set :$1 $3" "$PLIST" 2>/dev/null || "$PB" -c "Add :$1 $2 $3" "$PLIST"
}

set_key CFBundleDisplayName string "Rost"
set_key CFBundleShortVersionString string "$VERSION"
set_key CFBundleVersion string "$BUILD"
set_key CFBundleDevelopmentRegion string "ro"
set_key NSFaceIDUsageDescription string "Rost uses Face ID to keep your finances and notes private."
# The app has no encryption of its own; this skips an export-compliance question.
set_key ITSAppUsesNonExemptEncryption bool false
# Show the app's Documents folder in the Files app, so the automatic backup
# file can be copied out.
set_key UIFileSharingEnabled bool true
set_key LSSupportsOpeningDocumentsInPlace bool true

"$PB" -c "Delete :CFBundleLocalizations" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :CFBundleLocalizations array" "$PLIST"
"$PB" -c "Add :CFBundleLocalizations:0 string ro" "$PLIST"
"$PB" -c "Add :CFBundleLocalizations:1 string en" "$PLIST"

# iPhone: portrait only.
"$PB" -c "Delete :UISupportedInterfaceOrientations" "$PLIST" 2>/dev/null || true
"$PB" -c "Add :UISupportedInterfaceOrientations array" "$PLIST"
"$PB" -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait" "$PLIST"

echo "Configured $PLIST for version $VERSION ($BUILD)"
"$PB" -c "Print" "$PLIST" | head -60
