#!/usr/bin/env bash
set -euo pipefail

TARGET="all"
MODE="copy"
SKIP_EXISTING=false

usage() {
  echo "Usage: $0 [--target all|cursor|codex|claude] [--mode copy|link] [--skip-existing]" >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      [[ $# -ge 2 ]] || usage
      TARGET="$2"
      shift 2
      ;;
    --mode)
      [[ $# -ge 2 ]] || usage
      MODE="$2"
      shift 2
      ;;
    --skip-existing)
      SKIP_EXISTING=true
      shift
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      ;;
  esac
done

case "$TARGET" in all|cursor|codex|claude) ;; *) usage ;; esac
case "$MODE" in copy|link) ;; *) usage ;; esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILLS_SRC="$REPO_ROOT/skills"
skills=()
for entry in "$SKILLS_SRC"/*/SKILL.md; do
  [[ -f "$entry" ]] && skills+=("${entry%/*}")
done
if [[ ${#skills[@]} -eq 0 ]]; then
  echo "No skills found in $SKILLS_SRC" >&2
  exit 1
fi

install_item() {
  local src="$1"
  local dest="$2"

  if [[ -e "$dest" || -L "$dest" ]]; then
    if [[ "$SKIP_EXISTING" == true ]]; then
      echo "[SKIP] $dest"
      return
    fi
    rm -rf -- "$dest"
  fi
  if [[ "$MODE" == "link" ]]; then
    ln -s "$src" "$dest"
    echo "[LINK] $dest -> $src"
  else
    cp -R "$src" "$dest"
    echo "[COPY] $src -> $dest"
  fi
}

sync_target() {
  local name="$1"
  local skills_dest="$2"

  echo ""
  echo "=== Syncing to $name ($MODE) ==="
  mkdir -p "$skills_dest"

  local dir
  for dir in "${skills[@]}"; do
    install_item "$dir" "$skills_dest/${dir##*/}"
  done
}

if [[ "$TARGET" == "all" || "$TARGET" == "cursor" ]]; then
  sync_target "Cursor" "$HOME/.cursor/skills"
fi

if [[ "$TARGET" == "all" || "$TARGET" == "codex" ]]; then
  sync_target "Codex" "$HOME/.agents/skills"
fi

if [[ "$TARGET" == "all" || "$TARGET" == "claude" ]]; then
  sync_target "Claude Code" "$HOME/.claude/skills"
fi

echo ""
echo "Done."
