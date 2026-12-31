#!/usr/bin/env sh
# amperegen Linux installer — https://amperegen.dev
# Usage: curl -fsSL https://amperegen.dev/install.sh | sh
# Optional env vars:
#   AMPEREGEN_VERSION=v0.6.0    (default: latest GitHub release)
#   AMPEREGEN_VARIANT=full|slim (default: full — bundles CUDA/cuBLAS libs)
#   AMPEREGEN_PREFIX=$HOME/.local

set -eu

REPO="sunjeewa/amperegen"
VARIANT="${AMPEREGEN_VARIANT:-full}"
PREFIX="${AMPEREGEN_PREFIX:-$HOME/.local}"
OPT_DIR="${PREFIX}/opt/amperegen"
BIN_DIR="${PREFIX}/bin"

log() { printf '\033[1;32m[amperegen]\033[0m %s\n' "$*"; }
err() { printf '\033[1;31m[amperegen]\033[0m %s\n' "$*" >&2; exit 1; }

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || err "Required command not found: $1"
}

need_cmd curl
need_cmd tar
need_cmd uname

OS="$(uname -s)"
[ "$OS" = "Linux" ] || err "This script is for Linux (detected: $OS). On Windows, run: irm https://amperegen.dev/install.ps1 | iex"

RAW_ARCH="$(uname -m)"
case "$RAW_ARCH" in
  x86_64|amd64) ARCH="x86_64" ;;
  aarch64|arm64) ARCH="aarch64" ;;
  *) err "Unsupported Linux architecture: $RAW_ARCH" ;;
esac

case "$VARIANT" in
  full|slim) ;;
  *) err "AMPEREGEN_VARIANT must be 'full' or 'slim' (got: $VARIANT)" ;;
esac

if [ -n "${AMPEREGEN_VERSION:-}" ]; then
  API_URL="https://api.github.com/repos/${REPO}/releases/tags/${AMPEREGEN_VERSION}"
else
  API_URL="https://api.github.com/repos/${REPO}/releases/latest"
fi

log "Querying GitHub Releases (${REPO})..."
RELEASE_JSON="$(curl -fsSL -H 'Accept: application/vnd.github+json' "$API_URL")" \
  || err "Failed to fetch release metadata from $API_URL"

TAG="$(printf '%s\n' "$RELEASE_JSON" | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
[ -n "$TAG" ] || err "Could not determine release tag."

ASSET_URL="$(printf '%s\n' "$RELEASE_JSON" \
  | sed -n 's/.*"browser_download_url"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
  | grep -E "linux-${ARCH}-cu[0-9]+-${VARIANT}\.tar\.gz$" \
  | head -n 1 || true)"

[ -n "$ASSET_URL" ] || err "No matching asset found for linux-${ARCH} (${VARIANT}) in release ${TAG}."
ASSET_NAME="${ASSET_URL##*/}"

SUMS_URL="$(printf '%s\n' "$RELEASE_JSON" \
  | sed -n 's/.*"browser_download_url"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
  | grep -E '/SHA256SUMS\.txt$' \
  | head -n 1 || true)"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

log "Downloading ${ASSET_NAME} (${TAG})..."
curl -fL --progress-bar "$ASSET_URL" -o "${TMP_DIR}/${ASSET_NAME}"

if [ -n "$SUMS_URL" ]; then
  log "Verifying SHA-256 checksum..."
  curl -fsSL "$SUMS_URL" -o "${TMP_DIR}/SHA256SUMS.txt"
  EXPECTED="$(awk -v f="$ASSET_NAME" '$2 == f || $2 == ("*" f) { print $1; exit }' "${TMP_DIR}/SHA256SUMS.txt")"
  [ -n "$EXPECTED" ] || err "Checksum entry for ${ASSET_NAME} not found in SHA256SUMS.txt"

  if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL="$(sha256sum "${TMP_DIR}/${ASSET_NAME}" | awk '{ print $1 }')"
  elif command -v shasum >/dev/null 2>&1; then
    ACTUAL="$(shasum -a 256 "${TMP_DIR}/${ASSET_NAME}" | awk '{ print $1 }')"
  else
    err "Neither sha256sum nor shasum found to verify download integrity."
  fi

  [ "$EXPECTED" = "$ACTUAL" ] || err "SHA-256 mismatch! Expected ${EXPECTED}, got ${ACTUAL}"
  log "Checksum verified."
fi

log "Extracting to ${OPT_DIR}..."
mkdir -p "${TMP_DIR}/extract" "$BIN_DIR"
tar -xzf "${TMP_DIR}/${ASSET_NAME}" -C "${TMP_DIR}/extract"

BIN_FOUND="$(find "${TMP_DIR}/extract" -type f -path '*/bin/amperegen' | head -n 1)"
[ -n "$BIN_FOUND" ] || err "Archive did not contain bin/amperegen"
SRC_ROOT="$(dirname "$(dirname "$BIN_FOUND")")"

rm -rf "$OPT_DIR"
mkdir -p "$(dirname "$OPT_DIR")"
mv "$SRC_ROOT" "$OPT_DIR"
chmod +x "${OPT_DIR}/bin/amperegen"
ln -sf "${OPT_DIR}/bin/amperegen" "${BIN_DIR}/amperegen"

log "Installed amperegen ${TAG} to ${BIN_DIR}/amperegen"

case ":${PATH}:" in
  *":${BIN_DIR}:"*) ;;
  *)
    printf '\nAdd amperegen to your PATH:\n'
    printf '  export PATH="%s:$PATH"\n' "$BIN_DIR"
    ;;
esac

printf '\nNext step — verify your NVIDIA GPU:\n'
printf '  %s --list-gpus\n\n' "${BIN_DIR}/amperegen"
