#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

for tool in ffmpeg ffprobe pdftoppm; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "warning: $tool not found; some thumbnail checks will be skipped" >&2
  fi
done

echo "== backend: cargo check =="
(cd "$root/backend" && cargo check --all-targets)

echo "== backend: clippy =="
(cd "$root/backend" && cargo clippy --all-targets -- -D warnings)

echo "== backend: tests =="
(cd "$root/backend" && cargo test)

echo "== frontend: typecheck =="
(cd "$root/frontend" && npx tsc --noEmit)

echo "== frontend: lint =="
(cd "$root/frontend" && npm run lint)

echo "all checks passed"
