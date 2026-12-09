set -eu
dest="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Studio"
staging=$(mktemp -d "$TEMP_DIR/ipad-assets.XXXXXX")
trap 'rm -rf "$staging"' EXIT
root="$SRCROOT/.."
python=/usr/bin/python3
set -- "$root/desktop/stage_web.py" "$staging/Studio"
case "${AFTERHOURS_CONTENT:-public}" in
    public) ;;
    private)
        python="$root/.context/music-analysis-venv/bin/python"
        export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
        if [ ! -x "$python" ]; then python=$(command -v python3.11 || command -v python3); fi
        pack=$("$python" "$root/local_content.py")
        if [ -z "$pack" ]; then
            echo "Configure the private pack with npm run setup:private before building." >&2
            exit 1
        fi
        set -- "$@" --content-pack "$pack" --instruments
        ;;
    *) echo "AFTERHOURS_CONTENT must be public or private." >&2; exit 1 ;;
esac
"$python" "$@"
cp "$SRCROOT/Swifter-LICENSE.txt" "$SRCROOT/../LICENSE" "$SRCROOT/../NOTICE" "$SRCROOT/../THIRD_PARTY.md" "$staging/Studio/"
# Remove stale recordings when switching between private and public builds.
mkdir -p "$dest"
/usr/bin/rsync -a --delete "$staging/Studio/" "$dest/"
