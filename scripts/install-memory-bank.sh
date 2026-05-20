#!/usr/bin/env bash
# 在本项目安装/更新 Memory Bank（mb-* 命令，不与全局 ECC 冲突）
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP_REPO="${TMP_REPO:-/tmp/cursor-memory-bank}"
SRC_REPO="${SRC_REPO:-https://github.com/vanzan01/cursor-memory-bank.git}"

if [ ! -d "$TMP_REPO/.git" ]; then
  git clone --depth 1 "$SRC_REPO" "$TMP_REPO"
else
  git -C "$TMP_REPO" pull --ff-only
fi

mkdir -p "$PROJECT_ROOT/.cursor/rules" "$PROJECT_ROOT/.cursor/commands"
cp -R "$TMP_REPO/.cursor/rules/"* "$PROJECT_ROOT/.cursor/rules/"

for cmd in van plan creative build reflect archive; do
  cp "$TMP_REPO/.cursor/commands/${cmd}.md" "$PROJECT_ROOT/.cursor/commands/mb-${cmd}.md"
  sed -i '' \
    -e 's|/archive|/mb-archive|g' \
    -e 's|/reflect|/mb-reflect|g' \
    -e 's|/creative|/mb-creative|g' \
    -e 's|/build|/mb-build|g' \
    -e 's|/plan|/mb-plan|g' \
    -e 's|/van|/mb-van|g' \
    "$PROJECT_ROOT/.cursor/commands/mb-${cmd}.md"
done

MAIN="$PROJECT_ROOT/.cursor/rules/isolation_rules/main.mdc"
if [ -f "$MAIN" ]; then
  sed -i '' \
    -e 's|VAN command|mb-van command|g' \
    -e 's|/archive|/mb-archive|g' \
    -e 's|/reflect|/mb-reflect|g' \
    -e 's|/creative|/mb-creative|g' \
    -e 's|/build|/mb-build|g' \
    -e 's|/plan|/mb-plan|g' \
    -e 's|/van|/mb-van|g' \
    "$MAIN"
fi

mkdir -p "$PROJECT_ROOT/memory-bank"/{creative,reflection,archive}
touch "$PROJECT_ROOT/memory-bank/tasks.md" 2>/dev/null || true

echo "Memory Bank 已同步到 $PROJECT_ROOT"
echo "命令: /mb-van /mb-plan /mb-creative /mb-build /mb-reflect /mb-archive"
