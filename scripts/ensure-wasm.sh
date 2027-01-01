#!/usr/bin/env bash
# Ensures WASM runtime files exist in the brepjs-opencascade workspace package
# and match the version in packages/brepjs-opencascade/package.json.
#
# These files are not tracked in git (gitignored) and are distributed via npm only.
# This script downloads them from the published npm package if they are missing
# or outdated (version mismatch from a release bump). When npm does not have the
# version yet, it takes the latest one.

set -e

WASM_DIR="packages/brepjs-opencascade/src"
MARKER="$WASM_DIR/brepjs_single.js"
VERSION_FILE="$WASM_DIR/.wasm-version"

# Empty when package.json is not readable
EXPECTED_VERSION=$(node -p "require('./packages/brepjs-opencascade/package.json').version" 2>/dev/null || echo "")

CURRENT_VERSION=""
if [ -f "$MARKER" ] && [ -f "$VERSION_FILE" ]; then
  CURRENT_VERSION=$(cat "$VERSION_FILE")
fi
if [ -n "$CURRENT_VERSION" ] && [ "$CURRENT_VERSION" = "$EXPECTED_VERSION" ]; then
  exit 0
fi

published() { npm view "brepjs-opencascade@$1" "$2" 2>/dev/null || true; }

VERSION=""
[ -z "$EXPECTED_VERSION" ] || VERSION=$(published "$EXPECTED_VERSION" version)
[ -n "$VERSION" ] || VERSION=$(published latest version)
if [ -z "$VERSION" ]; then
  # CI runs this script again when it fails.
  if [ -n "$CURRENT_VERSION" ] && [ -z "$CI" ]; then
    echo "⚠ npm gives no version of brepjs-opencascade, so the WASM files stay at v$CURRENT_VERSION"
    exit 0
  fi
  echo "❌ Failed to find brepjs-opencascade@${EXPECTED_VERSION:-latest} on npm"
  exit 1
fi
if [ -n "$EXPECTED_VERSION" ] && [ "$VERSION" != "$EXPECTED_VERSION" ]; then
  echo "⚠ npm does not have brepjs-opencascade@$EXPECTED_VERSION, so the WASM files are v$VERSION"
fi
if [ "$VERSION" = "$CURRENT_VERSION" ]; then
  exit 0
fi

# Use a unique temp directory to avoid race conditions on shared runners
WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT

echo "⬇ Downloading WASM runtime files v$VERSION (not tracked in git)..."
# Download directly from npm registry via curl (avoids monorepo workspace resolution issues with npm pack)
TARBALL_URL=$(published "$VERSION" dist.tarball)
if [ -z "$TARBALL_URL" ]; then
  echo "❌ Failed to resolve tarball URL for brepjs-opencascade@$VERSION"
  exit 1
fi
for attempt in 1 2 3; do
  curl -fsSL "$TARBALL_URL" -o "$WORK_DIR/package.tgz" && break
  [ "$attempt" -lt 3 ] || exit 1
  sleep 2
done
tar -xzf "$WORK_DIR/package.tgz" -C "$WORK_DIR"
cp "$WORK_DIR"/package/src/*.js "$WORK_DIR"/package/src/*.wasm "$WASM_DIR/"
cp "$WORK_DIR"/package/src/*.d.ts "$WASM_DIR/" 2>/dev/null || true
echo "$VERSION" > "$VERSION_FILE"
echo "✅ WASM runtime files restored to $WASM_DIR (v$VERSION)"
