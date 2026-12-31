#!/usr/bin/env bash
# Cut a GitHub release for armada-quickshare, end to end.
#
# Usage:
#   ./release.sh v1.2.0                  # uses the newest armada-quickshare-v*.zip nearby
#   ./release.sh v1.2.0 path/to/build.zip
#
# Each release gets two assets: the versioned zip and a fixed-name copy
# (armada-quickshare-latest.zip), so the "latest" download URL never changes.
#
# Steps:
#   1. copy the build zip into releases/
#   2. commit it (if changed), create an annotated tag, push main + tag
#   3. create the GitHub release (notes = commits since the previous tag)
#   4. attach the zip as a downloadable asset
#
# Env:
#   GITHUB_TOKEN                  token with Contents: Read and write
#                                 (falls back to /root/.config/github-token)
#   GITHUB_OWNER / GITHUB_REPO    override owner/repo derived from origin

set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$REPO_DIR"

VERSION="${1:-}"
ZIP_IN="${2:-}"

if [ -z "$VERSION" ]; then
  echo "usage: $0 <version e.g. v1.2.0> [path/to/build.zip]" >&2
  exit 1
fi

# --- locate the build zip -----------------------------------------------------
if [ -z "$ZIP_IN" ]; then
  for cand in \
    "$REPO_DIR/armada-quickshare-${VERSION}.zip" \
    "$REPO_DIR/../armada-quickshare-${VERSION}.zip"
  do
    if [ -f "$cand" ]; then ZIP_IN="$cand"; break; fi
  done
fi
if [ -z "$ZIP_IN" ]; then
  # newest armada-quickshare build zip in the repo or its parent
  ZIP_IN="$(ls -t "$REPO_DIR"/../armada-quickshare-v*.zip "$REPO_DIR"/armada-quickshare-v*.zip 2>/dev/null | head -n1 || true)"
fi
if [ -z "$ZIP_IN" ] || [ ! -f "$ZIP_IN" ]; then
  echo "error: no build zip found for ${VERSION}" >&2
  exit 1
fi

ZIP_NAME="armada-quickshare-${VERSION}.zip"
SRC="$(realpath "$ZIP_IN")"
DST="$REPO_DIR/releases/$ZIP_NAME"
mkdir -p "$REPO_DIR/releases"
[ "$SRC" = "$(realpath -m "$DST")" ] || cp "$SRC" "$DST"
echo "==> build zip: $SRC -> $DST"

# --- commit, tag, push --------------------------------------------------------
git add "$DST"
if git diff --cached --quiet; then
  echo "==> nothing new to commit (zip already tracked unchanged)"
else
  git commit -m "Release ${VERSION}"
  echo "==> committed"
fi

if git rev-parse -q --verify "refs/tags/${VERSION}" >/dev/null; then
  echo "error: tag ${VERSION} already exists" >&2
  exit 1
fi
git tag -a "$VERSION" -m "QuickShare Universal ${VERSION}"
echo "==> tagged ${VERSION}"

git push origin main
git push origin "$VERSION"
echo "==> pushed main + ${VERSION}"

# --- token --------------------------------------------------------------------
TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -r /root/.config/github-token ]; then
  TOKEN="$(cat /root/.config/github-token)"
fi
if [ -z "$TOKEN" ]; then
  echo "error: set GITHUB_TOKEN or place a token in /root/.config/github-token" >&2
  exit 1
fi

# --- owner/repo ----------------------------------------------------------------
if [ -n "${GITHUB_OWNER:-}" ] && [ -n "${GITHUB_REPO:-}" ]; then
  OWNER_REPO="${GITHUB_OWNER}/${GITHUB_REPO}"
else
  OWNER_REPO="$(git remote get-url origin | sed -E 's#\.git$##; s#^git@github.com:##; s#^https://github.com/##' | awk -F/ '{print $(NF-1) "/" $NF}')"
fi
echo "==> repo: $OWNER_REPO"

# --- release notes: commits since the previous tag ------------------------------
PREV_TAG="$(git describe --tags --abbrev=0 "${VERSION}^" 2>/dev/null || true)"
if [ -n "$PREV_TAG" ]; then
  RANGE="${PREV_TAG}..${VERSION}"
  echo "==> notes: commits since ${PREV_TAG}"
else
  RANGE="$VERSION"
  echo "==> notes: full history (first release)"
fi
NOTES="$(git log --pretty=format='- %s (%h)' "$RANGE")"

BODY="${NOTES}

**Install:** download the zip below, unzip it into ~/homebrew/plugins/ so that plugin.json sits at the top of the plugin folder, then restart Decky."

PAYLOAD="$(node -e 'const [tag,name,body]=process.argv.slice(1);process.stdout.write(JSON.stringify({tag_name:tag,name,body}))' "$VERSION" "QuickShare Universal ${VERSION}" "$BODY")"

# --- create the release ----------------------------------------------------------
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

HTTP="$(curl -s -o "$TMP" -w '%{http_code}' -X POST "https://api.github.com/repos/${OWNER_REPO}/releases" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -d "$PAYLOAD")"
if [ "$HTTP" != "201" ]; then
  echo "error: release creation failed (HTTP ${HTTP}):" >&2
  cat "$TMP" >&2
  exit 1
fi

read -r RID UPLOAD_URL <<EOF
$(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(r.id+" "+r.upload_url.replace("{?name,label}",""))' "$TMP")
EOF
echo "==> release id: $RID"

# --- attach the zip (uploads.github.com is the endpoint that works) --------------
HTTP="$(curl -s -o "$TMP" -w '%{http_code}' -X POST "${UPLOAD_URL}?name=${ZIP_NAME}&label=Decky%20plugin%20build" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/zip" \
  --data-binary @"$DST")"
if [ "$HTTP" != "201" ]; then
  echo "error: asset upload failed (HTTP ${HTTP}):" >&2
  cat "$TMP" >&2
  exit 1
fi

DL_URL="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).browser_download_url)' "$TMP")"

# --- fixed-name "latest" copy: same zip under a constant asset name, so
#     .../releases/latest/download/armada-quickshare-latest.zip never changes
LATEST_NAME="armada-quickshare-latest.zip"
HTTP="$(curl -s -o "$TMP" -w '%{http_code}' -X POST "${UPLOAD_URL}?name=${LATEST_NAME}&label=Latest" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/zip" \
  --data-binary @"$DST")"
if [ "$HTTP" != "201" ]; then
  echo "error: latest-copy upload failed (HTTP ${HTTP}):" >&2
  cat "$TMP" >&2
  exit 1
fi

echo
echo "==> release: https://github.com/${OWNER_REPO}/releases/tag/${VERSION}"
echo "==> asset:   $DL_URL"
echo "==> stable:  https://github.com/${OWNER_REPO}/releases/latest/download/${LATEST_NAME}"
