#!/bin/bash
# Builds qsd for the host architecture AND, when the cross toolchain is available, for aarch64.
# Copies both into the plugin's bin/ as qsd-<arch>. Needs Rust (rustup) and git.
set -euo pipefail
cd "$(dirname "$0")"

./setup-vendor.sh

CARGO="${CARGO:-$HOME/.cargo/bin/cargo}"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-target}"
LOG="$CARGO_TARGET_DIR/build.log"
mkdir -p "$CARGO_TARGET_DIR"

host_arch="$(uname -m)"

echo "== building for $host_arch ==" | tee -a "$LOG"
"$CARGO" build --release >>"$LOG" 2>&1
rc=$?
tail -3 "$LOG"

# aarch64 cross-build (for Armada on ARM handhelds) when the cross linker is present
if [ "$host_arch" != "aarch64" ] && command -v aarch64-linux-gnu-gcc >/dev/null 2>&1; then
  echo "== cross-building for aarch64 ==" | tee -a "$LOG"
  if "$CARGO" build --release --target aarch64-unknown-linux-gnu >>"$LOG" 2>&1; then
    cp "$CARGO_TARGET_DIR/aarch64-unknown-linux-gnu/release/qsd" "$CARGO_TARGET_DIR/qsd-aarch64"
  else
    echo "aarch64 cross-build failed (see $LOG) — continuing with host binary only"
  fi
fi

if [ $rc -eq 0 ]; then
  mkdir -p ../bin
  cp "$CARGO_TARGET_DIR/release/qsd" "../bin/qsd-$host_arch"
  [ -f "$CARGO_TARGET_DIR/qsd-aarch64" ] && cp "$CARGO_TARGET_DIR/qsd-aarch64" ../bin/qsd-aarch64
  chmod 755 ../bin/qsd-*
  ls -la ../bin/
else
  grep -E "^(error|warning: unused)" -A6 "$LOG" | head -60 || true
fi
exit $rc