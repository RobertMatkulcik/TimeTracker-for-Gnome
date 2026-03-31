#!/bin/bash

# --- CONFIGURATION ---
# Change the UUID according to your metadata.json
UUID="timetracker@matkulcik.sk"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

echo "🚀 Deploying extension: $UUID"

# 1. Create the destination directory if it doesn't exist
mkdir -p "$DEST_DIR"

# 2. Copy the required files
cp -v extension.js metadata.json stylesheet.css "$DEST_DIR/" 2>/dev/null
# If you have other files (e.g. prefs.js, icons), add them here

echo "✅ Files successfully copied to $DEST_DIR"

# 3. Check for errors in metadata.json (common issue)
if ! jq . "$DEST_DIR/metadata.json" >/dev/null 2>&1; then
    echo "⚠️  Warning: metadata.json does not seem to be valid JSON!"
fi

echo "ℹ️  Now log out and log back in (Wayland) or press Alt+F2 -> r (X11) to reload the GNOME Shell."