#!/bin/bash
# Range une version dans son .zip : build/zip.sh mac|win. Ce qu'on dézippe porte le nom de la version.
set -e
cd "$(dirname "$0")/.."
V=$(node -p "require('./package.json').version")
if [ "$1" = mac ]; then
  NOM="Launcher-$V-Mac-Neo"; DE=dist-mac/mac-arm64; QUOI="$NOM.app"
  if [ -d "$DE/Launcher.app" ]; then rm -rf "${DE:?}/$QUOI"; mv "$DE/Launcher.app" "$DE/$QUOI"; fi # le nom du dossier ne compte pas dans la signature
else
  NOM="Launcher-$V-Windows"; DE=dist; QUOI="Installer-Launcher-$V-Windows.exe"
fi
rm -f "dist/$NOM.zip"
(cd "$DE" && zip -qry "$OLDPWD/dist/$NOM.zip" "$QUOI")
unzip -tq "dist/$NOM.zip"
