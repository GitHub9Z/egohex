#!/usr/bin/env bash
# 由 Actions 在同步源码之前执行。只回收可重建的构建缓存，保留容器、镜像和卷。
set -euo pipefail

docker_root=$(docker info --format '{{.DockerRootDir}}')
# 使用 containerd 镜像存储时，快照可能与 DockerRootDir 分属不同文件系统。
set -- "$docker_root"
if [ -d /var/lib/containerd ]; then
  set -- "$@" /var/lib/containerd
fi

show_storage() {
  df -hP "$@"
  df -iP "$@"
}

# 先清理长期未使用的构建缓存，空间或 inode 紧张时再回收剩余闲置缓存。
show_storage "$@"
docker builder prune --all --force --filter 'until=72h'
minimum_free() {
  awk 'NR > 1 && $4 ~ /^[0-9]+$/ { if (min == "" || $4 < min) min = $4 } END { print min }'
}
free_kib=$(df -Pk "$@" | minimum_free)
free_inodes=$(df -Pi "$@" | minimum_free)
if [ "$free_kib" -lt 5242880 ] || [ "${free_inodes:-200000}" -lt 150000 ]; then
  docker builder prune --all --force
fi
show_storage "$@"
