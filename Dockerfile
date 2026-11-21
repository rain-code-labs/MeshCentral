# ---------------------------------------------------------------------------
# MeshCentral（定制界面版）镜像
#
# 基于官方镜像构建：保留其 Node 运行时、entrypoint.sh 与 config.json.template，
# 只替换 /opt/meshcentral/meshcentral 下的应用代码，并按本仓库 package.json 重装依赖。
#
# 构建（在仓库根目录执行）：
#   docker build -t meshcentral:custom -f Dockerfile .
# ---------------------------------------------------------------------------
FROM ghcr.io/ylianst/meshcentral:latest

# 1) 覆盖应用代码，并按 package.json 安装生产依赖
COPY . /tmp/src/
RUN set -eux; \
    cd /tmp/src; \
    npm install --omit=dev --no-audit --no-fund --registry=https://registry.npmmirror.com; \
    rm -rf /opt/meshcentral/meshcentral; \
    mv /tmp/src /opt/meshcentral/meshcentral

# 2) 生成压缩模板（views/*-min.handlebars）与压缩脚本（public/scripts/*-min.js）
RUN set -eux; \
    mkdir -p /tmp/mt; \
    cd /tmp/mt; \
    npm install --no-audit --no-fund --registry=https://registry.npmmirror.com \
        html-minifier-terser@7.2.0 jsdom@26.0.0 esprima@4.0.1; \
    cd /opt/meshcentral/meshcentral/translate; \
    NODE_PATH=/tmp/mt/node_modules node translate.js minifyall

# 3) 为翻译模板生成 -min 变体（minifyall 只处理 views/*.handlebars，不覆盖 views/translations）
RUN set -eux; \
    cd /opt/meshcentral/meshcentral/views/translations; \
    for f in *.handlebars; do \
        case "$f" in *-min_*) continue ;; esac; \
        case "$f" in *_*) ;; *) continue ;; esac; \
        base="${f%_*}"; lang="${f##*_}"; \
        cp "$f" "${base}-min_${lang}"; \
    done; \
    echo "translations files:"; ls -1 | wc -l

# 4) 清理构建工具，避免进入镜像层
RUN rm -rf /tmp/mt /var/cache/* /root/.npm

# 5) 自检：关键文件必须存在
RUN set -eux; \
    test -f /opt/meshcentral/meshcentral/meshcentral.js; \
    test -d /opt/meshcentral/meshcentral/node_modules/express-handlebars; \
    test -f /opt/meshcentral/meshcentral/views/login-min.handlebars; \
    test -f /opt/meshcentral/meshcentral/views/translations/login-min_zh-chs.handlebars; \
    test -f /opt/meshcentral/meshcentral/public/scripts/common-0.0.1-min.js; \
    test -f /opt/meshcentral/meshcentral/public/styles/appearance.css; \
    echo "self-check OK"

LABEL description="MeshCentral 1.3.1 with custom UI (3 themes + zh-chs) and Authenticode fixes"
