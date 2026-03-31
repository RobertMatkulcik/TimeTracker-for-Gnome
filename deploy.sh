#!/bin/bash

# --- KONFIGURÁCIA ---
# Zmeň UUID podľa toho, čo máš v metadata.json
UUID="timetracker@matkulcik.sk"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

echo "🚀 Nasadzujem rozšírenie: $UUID"

# 1. Vytvorenie cieľového priečinka, ak neexistuje
mkdir -p "$DEST_DIR"

# 2. Kopírovanie súborov (vynecháme samotný skript a git ak tam je)
cp -v extension.js metadata.json stylesheet.css "$DEST_DIR/" 2>/dev/null
# Ak máš aj iné súbory (napr. prefs.js), pridaj ich sem

echo "✅ Súbory skopírované do $DEST_DIR"

# 3. Kontrola chýb v metadata.json (častý problém)
if ! jq . "$DEST_DIR/metadata.json" >/dev/null 2>&1; then
    echo "⚠️  Varovanie: metadata.json nevyzerá ako validný JSON!"
fi

echo "ℹ️  Teraz sa odhlás a prihlás (Wayland) alebo stlač Alt+F2 -> r (X11) pre načítanie zmien."