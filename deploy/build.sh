#!/usr/bin/env bash
# 在仓库根目录构建镜像。
#   用法: ./deploy/build.sh [镜像标签]
#   默认标签: meshcentral:custom-YYYYmmdd-HHMM
set -euo pipefail

TAG="${1:-meshcentral:custom-$(date +%Y%m%d-%H%M)}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$ROOT"
echo "repo:  $ROOT"
echo "image: $TAG"
docker build --progress=plain -t "$TAG" -f Dockerfile .
echo "done: $TAG"
