# 部署脚本

本目录只放"重建/上线"用的脚本，不含任何密钥或生产数据。

| 文件 | 用途 | 运行位置 |
|---|---|---|
| `build.sh` | 从仓库根目录构建镜像 | 任意装有 Docker 的机器 |
| `deploy.sh` | A/B/C/D 四阶段上线：不停机验证 → 停机备份 → 切换 → 校验，失败自动回滚 | **生产服务器** |
| `compose.example.yml` | `docker compose` 运行示例（四个 bind mount） | 生产服务器 |
| `verify-db.cjs` | 按 `_id` 比对 NeDB 备份与当前库，确认数据零缺失 | 容器内或宿主 |

## 构建

```bash
./deploy/build.sh meshcentral:custom-20261121
```

构建过程会：替换 `/opt/meshcentral/meshcentral` → 按 `package.json` 安装生产依赖 →
`translate.js minifyall` 生成压缩模板 → 为翻译模板补齐 `-min_<lang>` → 自检关键文件。
需要外网访问 `registry.npmmirror.com` 与基础镜像仓库。

## 上线

脚本按服务器既有约定工作，假设：

- 编排文件：`/opt/meshcentral/compose.yml`
- 数据卷：`meshcentral-data` / `meshcentral-files` / `meshcentral-web` / `meshcentral-backups`
- 备份目录：`/opt/meshcentral/backups/predeploy-<时间戳>/`

```bash
bash deploy.sh meshcentral:custom-20261121 meshcentral:custom-20261115
#              ^新镜像                      ^旧镜像（回滚目标）
```

失败时脚本会自动回滚到旧镜像，并保留备份目录。回滚目标镜像必须是**当前正在运行**的那一版。

## 回滚（手工）

```bash
cd /opt/meshcentral
sed -i 's|image: .*meshcentral.*|image: meshcentral:custom-20261115|' compose.yml
docker compose up -d
```

数据不需要回滚；若要连数据一起回退，先停容器，把 `meshcentral-data` 改名留存，
再从 `backups/predeploy-*/` 解包恢复。
