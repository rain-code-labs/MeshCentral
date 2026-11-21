# 工具

## generate-chinese.cjs

把 `views/*.handlebars` 里的英文显示文案替换为简体中文，输出到
`views/translations/<页面>_zh-chs.handlebars`。译文来源：

- `translate/translate.json`（上游多语言词条）
- `translate/appearance-zh-chs.json`（本项目补充的界面词条）

生成过程有结构断言：注释、`{{...}}` 占位符、非文案 token 数量与类型必须与原文一致，
因此不会改动事件、ID、表单地址和程序常量。

### 准备

```bash
cd tools
npm install          # 安装 playwright（首次会下载浏览器内核）
npx playwright install chromium
```

### 运行

```bash
node generate-chinese.cjs
```

- 如果本机已有 Chrome，可设 `CHROME_PATH` 复用，避免再下载内核：
  - Windows: `set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`
  - Linux/macOS: `export CHROME_PATH=/usr/bin/google-chrome`
- 运行后会打印替换数量、占位符告警与未翻译词条数，并覆盖 `views/translations/` 下的文件。

### 注意

- 该脚本用于**维护**中文模板，不参与构建；`Dockerfile` 直接使用仓库中已生成的模板。
- 脚本用 `process.binding('natives')` 取内置 acorn 解析器，属于 Node 私有 API；
  升级 Node 主版本后若报错，改用 `npm i acorn` 并 `require('acorn')` 即可。
