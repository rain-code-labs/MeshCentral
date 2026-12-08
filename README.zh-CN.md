<div align="center">

# MeshCentral 定制界面版

[English](./README.md) · **简体中文**

**远程设备管理与运维平台 · 三套主题 · 完整简体中文 · Agent 代码签名修复**

[![Version](https://img.shields.io/badge/version-1.3.1%2Bcustom-blue.svg)](#)
[![Node](https://img.shields.io/badge/node-%E2%89%A522.21.1-339933?logo=node.js&logoColor=white)](#)
[![Docker](https://img.shields.io/badge/docker-ready-2496ED?logo=docker&logoColor=white)](#)
[![License](https://img.shields.io/badge/license-Apache--2.0-green.svg)](LICENSE)

[界面](#-界面) · [特性](#-特性) · [快速开始](#-快速开始) · [目录结构](#-目录结构) · [文档](#-文档)

</div>

> 本项目是 [Ylianst/MeshCentral](https://github.com/Ylianst/MeshCentral) **v1.3.1 的非官方定制分支**。
> 只改界面层与 agent 代码签名，**不改**权限模型、数据库结构、远程控制协议和业务消息。

## 📖 项目简介

MeshCentral 是一套自托管的远程设备管理平台：在网页上管理设备、远程桌面、终端、文件、
电源与 Intel AMT。上游界面偏工程化、中文覆盖不完整，因此本分支针对实际运维场景做了三件事：

1. **重做外观**：云白 / 雾松 / 深空三套主题 + 可随时退回原始界面；
2. **补齐中文**：24 个页面模板的简体中文版本，以及第三方控件（日期、下拉搜索）的中文文案；
3. **修好 agent 签名**：解决 Windows 安装包未签名被杀软拦截的问题（含容器内 `pwrite` 限制的兼容处理）。

| 项 | 上游 MeshCentral | 本分支 |
|---|---|---|
| 版本 | 1.3.1 | 1.3.1（同版本号，内容不同） |
| 界面 | 原始主题 | 三套主题 + 中文文案，可切回原始界面 |
| 中文 | 部分翻译 | 24 个模板完整简体中文 |
| Agent 签名 | 默认时间戳服务已失效，中文站点标题会导致 ASN.1 编码失败 | 已修复并验证签名成功 |
| 依赖版本 | `express-handlebars` 7.x、Node ≥ 20 | `express-handlebars` 8.x、Node ≥ 22.21.1 |

## 📷 界面

![三套外观：云白 / 雾松 / 深空](docs/images/themes.png)

| 登录页（云白） | 设备列表（云白） |
|:---:|:---:|
| ![登录页](docs/images/login.png) | ![设备列表](docs/images/dashboard.png) |

主题偏好保存在浏览器 `localStorage`（键 `meshcentral.appearance.v1`），不写服务器、不入库；
同一站点多标签页自动同步；第四项“原始界面”会停用新增样式，恢复上游主题设置；已更新的默认图片仍使用本分支版本。

## ✨ 特性

| | 说明 |
|---|---|
| 🎨 **三套主题** | `cloud` 云白、`grove` 雾松、`midnight` 深空，纯 CSS 变量实现，作用域限定在 `html[data-mc-appearance]` |
| 🈶 **简体中文** | 24 个 `views/translations/*_zh-chs.handlebars`，保留模板结构与程序常量 |
| 🔌 **无侵入** | Bootstrap / Select2 / flatpickr / OpenLayers / noVNC / xterm 等第三方库均未修改 |
| 🔐 **签名修复** | 修正 UTF-16BE 描述编码、容器 `pwrite` 退化写入、失效时间戳服务 |
| 🐳 **一条命令构建** | 基于官方镜像替换应用代码，复用其 Node 运行时与 entrypoint |
| 🧪 **可校验** | `deploy/verify-db.cjs` 按 `_id` 比对 NeDB 记录；`deploy/deploy.sh` 失败自动回滚 |

## 🚀 快速开始

### 方式一：Docker（推荐）

```bash
# 1. 构建镜像（在仓库根目录）
./deploy/build.sh meshcentral:custom

# 2. 准备编排文件与数据目录
cp deploy/compose.example.yml compose.yml
mkdir -p meshcentral-data meshcentral-files meshcentral-web meshcentral-backups
#    按需修改 compose.yml 中的镜像标签与端口（端口需与 config.json 的 settings.port 一致）

# 3. 启动
docker compose up -d
```

首次启动会在 `meshcentral-data` 生成 `config.json`、自签证书与数据库，浏览器访问
`https://<主机>:<端口>/` 即可。**升级时只替换镜像，四个数据卷保持不变。**

### 方式二：本地 Node

```bash
npm install
node meshcentral.js            # 默认读取 ./meshcentral-data/config.json
node meshcentral.js --help     # 查看全部参数
```

要求 Node.js ≥ 22.21.1（见 `package.json` 的 `engines`）。

## 🗂 目录结构

```
.
├── Dockerfile                  # 镜像构建（基于官方镜像替换应用代码）
├── deploy/                     # 构建、上线、校验脚本
│   ├── build.sh                #   构建镜像
│   ├── deploy.sh               #   A/B/C/D 上线流程，失败自动回滚
│   ├── compose.example.yml     #   运行示例（四个 bind mount）
│   └── verify-db.cjs           #   NeDB 记录逐条比对
├── docs/                       # 文档与截图
│   ├── appearance.md           #   界面定制说明与复验结论
│   └── signing-fix.patch       #   代码签名补丁（git apply 可用）
├── tools/
│   └── generate-chinese.cjs    # 中文模板生成器（维护用，不参与构建）
├── agents/  amt/  bin/  emails/  public/  rdp/  translate/  views/
├── meshcentral.js              # 服务主入口
├── web*.js / db.js / ...       # 服务端模块
└── package.json
```

## 🎨 自定义说明

- **主题切换**：右下角「外观」按钮；仅在普通页面显示，独立会话页（桌面、终端、VNC、分享）
  自动隐藏以避免遮挡操作。
- **样式文件**：`public/styles/appearance.css`（约 75 KB）、`public/scripts/appearance.js`（约 10 KB），
  由 24 个页面模板各追加两个引用加载。
- **新增语言**：在当前 Node 版本下运行 `tools/generate-chinese.cjs`（见 [tools/README.md](tools/README.md)），
  该脚本带结构断言，保证注释、占位符、事件与常量不被改写。
- **第三方控件**：日期、下拉搜索的中文通过库的公开 API 注入，不改库文件本身。

## 🔐 代码签名

容器内为 Windows agent 做 Authenticode 签名时有三个叠加问题，均已修复（详见
[docs/signing-fix.patch](docs/signing-fix.patch)）：

| 问题 | 修复 |
|---|---|
| 中文签名描述按 UTF-16BE 编码错误，PKCS#7 声明长度与实际不符 | 按 code unit 正确输出高位/低位字节 |
| Docker 默认 seccomp 下 `pwrite` 返回 `EPERM`，写 PE 校验和失败 | 对带 position 的写入提供读-改-写退化实现 |
| 默认时间戳服务 `timestamp.comodoca.com` 已 404 | 默认不依赖外部 TSA（自签证书有效期至 2049） |

补丁可用 `git apply docs/signing-fix.patch` 应用到其他 1.3.1 副本。

客户端信任（可选）：MeshCentral 用自己的自签证书给 agent 签名。如需配置 Windows 的发布者信任，从**你自己的服务器** `meshcentral-data/` 目录取出 `root-cert-public.crt`，
复制到客户端后导入：

```powershell
Import-Certificate -FilePath .\root-cert-public.crt -CertStoreLocation Cert:\LocalMachine\TrustedPublisher
```

> 「受信任的发布者」用于配置发布者信任，证书链是否受信任仍取决于客户端的信任策略。不建议把自签根证书装进「受信任的根证书颁发机构」——
> 那会把该服务器的签名能力扩展到整台客户端，相当于给运维主机装了一枚通用代码签名 CA。
> 本仓库不附带任何服务器的根证书，请只信任你自己部署的那一份。

## 🛠 运维

| 场景 | 做法 |
|---|---|
| 每日备份 | 打包 `meshcentral-data` 到 `meshcentral-backups`，保留最近 N 份 |
| 升级 | `./deploy/build.sh` → `deploy.sh <新镜像> <旧镜像>`（A 阶段不停机验证，B 阶段停机备份） |
| 回滚 | `deploy.sh` 失败自动回滚；手工回滚见 [deploy/README.md](deploy/README.md) |
| 数据校验 | `node deploy/verify-db.cjs <备份db> <当前db>`，按 `_id` 统计各类型记录数 |

## ⚠️ 已知限制

- 构建依赖外网：基础镜像 `ghcr.io/ylianst/meshcentral:latest` 与 npm 源均需可访问；
  基镜像使用浮动 `latest` 标签，长期重建前建议先固定 digest。
- 中文 `-min` 模板由构建时复制生成（未真正压缩），首屏体积偏大；如需优化，可在构建期对
  翻译模板单独跑一次压缩。
- 仓库不包含 `public/scripts/*-min.js` 等压缩产物（`.gitignore` 已忽略），Docker 构建会自动
  生成；若在本地直接 `node meshcentral.js` 且 `minify=true`，需先运行
  `node translate/translate.js minifyall`，否则这些脚本会 404。
- 上游升级需要手工合并：本分支改动集中在 91 个文件（24 个视图模板、24 个中文模板、
  `appearance.css/js`、`remote-vnc.html`、`authenticode.js`、`meshcentral.js` 等）。

## 📚 文档

- [界面定制说明](docs/appearance.md)
- [部署脚本说明](deploy/README.md)
- [中文模板生成器](tools/README.md)
- 上游文档：<https://ylianst.github.io/MeshCentral/>

## 🙏 致谢与许可

- 上游项目：[Ylianst/MeshCentral](https://github.com/Ylianst/MeshCentral)（Apache-2.0）
- noVNC、Bootstrap、jQuery、Select2、flatpickr、OpenLayers、xterm.js 等第三方组件版权归各自作者所有
- 本分支同样以 [Apache-2.0](LICENSE) 发布；使用前请自行评估远程控制类软件的安全与合规要求
