#!/bin/bash
# 在生产服务器上执行：bash deploy.sh <新镜像> <旧镜像>
# 前置：/opt/meshcentral/compose.yml 与四个数据卷（见 deploy/README.md）
# 流程: A 不停机用数据副本验证新镜像 -> B 停容器备份 -> C 切换 -> D 校验；失败自动回滚
# 可选: PUBLIC_URL=https://your.domain/ 时，最后额外探测一次外网地址
set -uo pipefail

NEWIMG="${1:?需要新镜像标签}"
OLDIMG="${2:?需要旧镜像标签}"

TS=$(date +%Y%m%d-%H%M%S)
D=/opt/meshcentral
T=$D/deploy
BK="$D/backups/predeploy-$TS"
LOG="$BK/deploy.log"
mkdir -p "$BK"
exec > >(tee -a "$LOG") 2>&1

say() { echo "[$(date '+%F %T')] $*"; }
cleanup_test() {
  docker rm -f mc-test >/dev/null 2>&1 || true
  rm -rf "$T/test-data" "$T/test-files" "$T/test-web" "$T/test-backups"
}
rollback() {
  say "!!! 失败：$*"
  cleanup_test
  say "回滚到旧镜像 $OLDIMG"
  if [ -f "$BK/compose.yml.bak" ]; then
    cp -a "$BK/compose.yml.bak" "$D/compose.yml" # B 阶段之后：原样还原，避免 sed 猜错
  else
    sed -i "s|image: .*meshcentral.*|image: $OLDIMG|" "$D/compose.yml" 2>/dev/null
  fi
  (cd "$D" && docker compose up -d) || true
  for i in $(seq 1 40); do
    curl -sk -o /dev/null --max-time 2 https://127.0.0.1:40001/ 2>/dev/null && break
    sleep 2
  done
  docker ps --filter name=meshcentral --format '    {{.Names}} | {{.Image}} | {{.Status}}'
  say "已回滚。备份：$BK"
  exit 1
}

say "===== 0. 参数 ====="
say "新镜像: $NEWIMG"
say "旧镜像: $OLDIMG"
docker image inspect "$NEWIMG" >/dev/null 2>&1 || { say "新镜像不存在"; exit 1; }
say "生产当前: $(docker ps --filter name=meshcentral --format '{{.Image}} {{.Status}}')"

say "===== A. 不停机：用实时数据副本验证新镜像 ====="
cleanup_test
mkdir -p "$T/test-data" "$T/test-files" "$T/test-web" "$T/test-backups"
cp -a "$D/meshcentral-data/." "$T/test-data/" || rollback "复制数据副本失败"
cp -a "$D/meshcentral-files/." "$T/test-files/" 2>/dev/null || true
say "数据副本: $(du -sh "$T/test-data" | cut -f1)"
[ -s "$T/test-data/meshcentral.db" ] || rollback "数据副本中没有 meshcentral.db"
say "副本内 config port: $(grep -o '\"port\":[0-9]*' "$T/test-data/config.json" | head -1)"

docker run -d --name mc-test -p 40002:40001 \
  -v "$T/test-data:/opt/meshcentral/meshcentral-data" \
  -v "$T/test-files:/opt/meshcentral/meshcentral-files" \
  -v "$T/test-web:/opt/meshcentral/meshcentral-web" \
  -v "$T/test-backups:/opt/meshcentral/meshcentral-backups" \
  -e TZ=Asia/Shanghai "$NEWIMG" >/dev/null || rollback "测试容器启动失败"

READY=0
for i in $(seq 1 60); do
  curl -sk -o /dev/null --max-time 2 https://127.0.0.1:40002/ 2>/dev/null && { READY=1; break; }
  docker ps --filter name=mc-test --format '{{.Names}}' | grep -q mc-test || break
  sleep 2
done
say "----- 测试容器日志 -----"
docker logs --tail 12 mc-test 2>&1 | sed 's/^/    /'
[ "$READY" = "1" ] || rollback "新镜像在 40002 未就绪（生产未受影响）"

say "----- 页面探测（测试容器 :40002）-----"
probe() {
  local desc="$1" url="$2" lang="$3" body code app
  body=$(curl -sk --max-time 15 -H "Accept-Language: $lang" "$url" 2>/dev/null)
  code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 15 -H "Accept-Language: $lang" "$url" 2>/dev/null)
  app=$(echo "$body" | grep -c 'appearance\.css')
  say "    $desc -> HTTP $code, ${#body}B, appearance=$app, $(echo "$body" | grep -o -E '<title>[^<]*</title>' | head -1)"
  [ "$code" = "200" ] && [ "$app" -ge 1 ]
}
probe "EN minify=1" "https://127.0.0.1:40002/?minify=1" "en"    || rollback "英文页异常（生产未受影响）"
probe "ZH minify=1" "https://127.0.0.1:40002/?minify=1" "zh-CN" || rollback "中文页异常（生产未受影响）"
probe "ZH minify=0" "https://127.0.0.1:40002/?minify=0" "zh-CN" || rollback "中文非压缩页异常（生产未受影响）"

say "----- 静态资源 -----"
BAD=0
for u in /styles/appearance.css /scripts/appearance.js /scripts/appearance-novnc.js \
         /remote-vnc.html /images/appearance/welcome.svg /images/appearance/desktop.svg \
         /styles/style.css /scripts/common-0.0.1-min.js /scripts/meshcentral-min.js; do
  c=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 "https://127.0.0.1:40002$u")
  say "    $u -> $c"
  [ "$c" = "200" ] || BAD=1
done
[ "$BAD" = "0" ] || rollback "有静态资源不可用（生产未受影响）"

say "----- 设备/用户是否读得到 -----"
docker exec mc-test sh -c 'ls -l /opt/meshcentral/meshcentral-data/meshcentral.db' | sed 's/^/    /'

say "----- 异常扫描 -----"
docker logs mc-test 2>&1 | grep -i -E 'uncaught|unhandled|TypeError|ReferenceError|Cannot find module' | grep -v 'Failed to sign' | head -5 | sed 's/^/    /' || say "    未发现异常"

cleanup_test
say "A 阶段通过：新镜像可正常运行"

say "===== B. 停容器并备份 ====="
(cd "$D" && docker compose stop) || rollback "停止容器失败"
cp -a "$D/compose.yml" "$BK/compose.yml.bak" || rollback "备份 compose 失败"
docker image inspect "$OLDIMG" --format '{{.Id}}' > "$BK/old-image-id.txt" 2>/dev/null || true
tar czf "$BK/predeploy-$TS.tar.gz" -C "$D" meshcentral-data meshcentral-files meshcentral-web compose.yml \
  || rollback "打包备份失败"
say "备份包: $(du -h "$BK/predeploy-$TS.tar.gz" | cut -f1)"

mkdir -p "$BK/check"
tar xzf "$BK/predeploy-$TS.tar.gz" -C "$BK/check" \
  meshcentral-data/meshcentral.db meshcentral-data/config.json \
  meshcentral-data/webserver-cert-public.crt meshcentral-data/agentserver-cert-public.crt \
  meshcentral-data/agentserver-cert-private.key meshcentral-data/root-cert-public.crt \
  || rollback "备份包解压校验失败"
for f in meshcentral.db config.json webserver-cert-public.crt agentserver-cert-public.crt agentserver-cert-private.key root-cert-public.crt; do
  p="$BK/check/meshcentral-data/$f"
  [ -s "$p" ] && say "    OK  $f ($(stat -c%s "$p") bytes)" || rollback "备份缺少 $f"
done
( cd "$BK/check/meshcentral-data" && md5sum webserver-cert-public.crt agentserver-cert-public.crt root-cert-public.crt agentserver-cert-private.key config.json meshcentral.db ) \
  | tee "$BK/hashes-before.txt" | sed 's/^/    /'
cp "$BK/check/meshcentral-data/meshcentral.db" "$BK/db-before.db"
rm -rf "$BK/check"

say "===== C. 切换到新镜像 ====="
sed -i "s|image: .*meshcentral.*|image: $NEWIMG|" "$D/compose.yml" || rollback "修改 compose 失败"
grep -Fq "image: $NEWIMG" "$D/compose.yml" || rollback "compose.yml 未指向新镜像"
say "compose: $(grep 'image:' "$D/compose.yml")"
(cd "$D" && docker compose up -d) || rollback "启动失败"

OK=0
for i in $(seq 1 60); do
  curl -sk -o /dev/null --max-time 2 https://127.0.0.1:40001/ 2>/dev/null && { OK=1; break; }
  sleep 2
done
[ "$OK" = "1" ] || rollback "生产容器未响应"
docker ps --filter name=meshcentral --format '    {{.Names}} | {{.Image}} | {{.Status}}'

say "===== D. 校验 ====="
say "指纹（应与部署前一致）："
( cd "$D/meshcentral-data" && md5sum webserver-cert-public.crt agentserver-cert-public.crt root-cert-public.crt agentserver-cert-private.key config.json meshcentral.db ) \
  | tee "$BK/hashes-after.txt" | sed 's/^/    /'
say "差异（证书/配置应无差异）："
diff "$BK/hashes-before.txt" "$BK/hashes-after.txt" | sed 's/^/    /' || true

say "数据库记录比对（按 _id 去重）："
if [ -s "$BK/db-before.db" ] && [ -s "$D/deploy/verify-db.cjs" ]; then
  docker run --rm --entrypoint node -v "$D:/m" -v "$BK/db-before.db:/bk.db" -v "$D/deploy/verify-db.cjs:/v.cjs" \
    "$NEWIMG" /v.cjs /bk.db /m/meshcentral-data/meshcentral.db 2>&1 | sed 's/^/    /'
else
  say "    跳过"
fi

say "生产页面："
for lang in en zh-CN; do
  for m in 1 0; do
    body=$(curl -sk --max-time 15 -H "Accept-Language: $lang" "https://127.0.0.1:40001/?minify=$m")
    code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 15 -H "Accept-Language: $lang" "https://127.0.0.1:40001/?minify=$m")
    say "    $lang minify=$m -> $code, appearance=$(echo "$body" | grep -c 'appearance\.css'), $(echo "$body" | grep -o -E '<title>[^<]*</title>' | head -1)"
  done
done
say "新资源："
for u in /styles/appearance.css /scripts/appearance-novnc.js /remote-vnc.html /images/appearance/welcome.svg; do
  say "    $u -> $(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 https://127.0.0.1:40001$u)"
done

say "设备回连情况（等待 60 秒后检查）："
sleep 60
docker run --rm --entrypoint node -v "$D:/m" "$NEWIMG" -e '
const fs=require("fs");const docs={};
for(const l of fs.readFileSync("/m/meshcentral-data/meshcentral.db","utf8").split("\n")){if(!l.trim())continue;let d;try{d=JSON.parse(l)}catch(e){continue}if(d._id)docs[d._id]=d}
const now=Date.now();const lc=Object.values(docs).filter(d=>d.type==="lastconnect");
let r=0;for(const x of lc){if(now-(x.time||0)<600000)r++;}
console.log("  最近10分钟内回连的设备: "+r+" / "+lc.length);
' 2>&1 | sed 's/^/  /'

if [ -n "${PUBLIC_URL:-}" ]; then
  say "外网: $(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 "$PUBLIC_URL")"
else
  say "外网: 跳过（未设置 PUBLIC_URL）"
fi
say "日志："
docker logs --tail 10 meshcentral 2>&1 | sed 's/^/    /'

say "===== 完成 ====="
say "新镜像: $NEWIMG"
say "回滚: sed -i 's|image: .*meshcentral.*|image: $OLDIMG|' $D/compose.yml && cd $D && docker compose up -d"
say "备份: $BK"
