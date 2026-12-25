<!--
维护说明（仅供内部）：
- 本文件是 GitHub 版 README，只写 GitHub 安装方式，不包含 npm 安装说明
- 与 README.github.md 内容保持一致（GitHub 仓库首页显示的是 README.md）
- 如需修改 npm 安装说明，请改 README.npm.md 并重新发布 npm 包
-->
# TokenNova MCP Server

TokenNova Network Token 对接助手。在支持 MCP 的 AI 编程工具（Grok Build、Cursor、Claude Desktop、Windsurf 等）中，用自然语言完成签名生成、绑卡、查询、解绑、获取 TAVV 等操作。

## 客户快速开始（推荐：从 GitHub 安装）

按下面 5 步操作即可完成安装。开始前请确认电脑上已安装 Node.js 18 或更高版本（安装 Node.js 时会同时安装 npm）。

### 第 1 步：从 GitHub 获取源码并构建

打开终端，依次执行：

```bash
git clone https://github.com/jiaxli/tokennova-mcp.git
cd tokennova-mcp
npm install
npm run build
```

执行完成后，`tokennova-mcp` 目录下会生成 `dist/index.js`，这就是 MCP 客户端要启动的文件。

### 第 2 步：创建配置文件

在你的项目根目录创建文件 **`.cursor/mcp.json`**（Grok Build / Cursor 使用此文件名）。

如果是其他工具，文件名可能不同：
- Claude Desktop：通常在应用设置里添加，或使用 `claude_desktop_config.json`
- Windsurf / 其他：参考对应工具的 MCP 配置文档

如果配置文件已经存在，不要覆盖整个文件，只需在已有的 `mcpServers` 中加入下面的 `tokennova` 这一项。

### 第 3 步：填入以下内容

把下面的 JSON 复制到配置文件中，并替换成你自己的值：

```json
{
  "mcpServers": {
    "tokennova": {
      "command": "node",
      "args": ["/absolute/path/to/tokennova-mcp/dist/index.js"],
      "env": {
        "TOKENNOVA_ENV": "sandbox",
        "TOKENNOVA_SID": "你的店铺编号",
        "TOKENNOVA_KEY_ID": "你的KeyID",
        "TOKENNOVA_SECRET_KEY": "你的32位签名密钥",
        "TOKENNOVA_SIGN_TYPE": "SHA256",
        "TOKENNOVA_WEBHOOK": "https://your-webhook.example.com/tokennova"
      }
    }
  }
}
```

`/absolute/path/to/tokennova-mcp/dist/index.js` 是一个占位路径，需要换成你电脑上 `dist/index.js` 的完整路径。获取方法：在终端进入第 1 步克隆下来的 `tokennova-mcp` 目录，执行 `pwd`，把输出的路径后面加上 `/dist/index.js`。例如 `pwd` 输出 `/Users/yourname/tokennova-mcp`，这里就填 `/Users/yourname/tokennova-mcp/dist/index.js`。

另外，把 `你的店铺编号`、`你的KeyID`、`你的32位签名密钥` 换成你自己的值，`TOKENNOVA_WEBHOOK` 换成你的 Webhook 地址；暂时没有 Webhook 地址时，可以删掉 `TOKENNOVA_WEBHOOK` 这一行。

### 第 4 步：重启 MCP

在 IDE 中刷新或重启 MCP 服务，使配置生效。

### 第 5 步：验证

在对话中说：「请调用 get_config_status」，确认返回 `ready: true`。

---

## 配置项说明

| 变量 | 必填 | 说明 |
|------|------|------|
| `TOKENNOVA_ENV` | 否 | `sandbox`（默认）或 `production` |
| `TOKENNOVA_SID` | 是 | 店铺编号，联系 TokenNova 客户经理获取 |
| `TOKENNOVA_KEY_ID` | 是 | 签名密钥标识，联系客户经理获取 |
| `TOKENNOVA_SECRET_KEY` | 是 | 32 位签名密钥（沙箱和生产不同），请妥善保管 |
| `TOKENNOVA_SIGN_TYPE` | 否 | `SHA256`（默认）/ `SHA512` / `HMAC-SHA256` / `HMAC-SHA512` |
| `TOKENNOVA_WEBHOOK` | 否 | 默认 Webhook 地址。创建 Token 或获取 Cryptogram 时，如果调用未指定 webhook，会自动带上此地址。不填或留空则不带（适合快速测试） |

> **安全提示**：签名密钥仅保存在你本地的配置文件中，不会上传。请勿将包含真实密钥的配置文件提交到 Git。

---

## 功能一览

| 类型 | 名称 | 说明 |
|------|------|------|
| Tool | `generate_signature` | 按规范生成签名 Header（不发真实请求） |
| Tool | `create_network_token` | 创建 Network Token（绑卡） |
| Tool | `query_network_token` | 查询 Token 状态 |
| Tool | `delete_network_token` | 删除 Token（解绑）。共享 TRID 模式请勿调用 |
| Tool | `get_cryptogram` | 获取一次性 TAVV |
| Tool | `get_config_status` | 查看当前配置是否就绪（不暴露密钥） |
| Tool | `verify_signature` | 验证 API 响应或 Webhook 的签名 |
| Resource | `docs://api-signing` | 签名规范摘要 |
| Resource | `docs://network-token-guide` | 对接要点（含测试卡号） |
| Resource | `docs://signature-verification` | 响应与 Webhook 验签方法 |
| Resource | `docs://faq` | TokenNova 常见问题 |
| Prompt | `start_integration` | 新手对接引导 |
| Prompt | `debug_signature` | 签名问题排查引导 |

---

## 注意事项

- **Webhook 更新是必须的**：Network Token 的特点之一是发卡行换卡时会推送新 Token。请订阅 `NetworkTokenStatusUpdated` webhook，并在收到时更新本地存储的 Token 信息。
- **共享 TRID 模式**：请勿调用 `delete_network_token`，仅在本地删除映射关系即可。
- **测试卡号**：沙箱环境可使用 `512034******0747`（Mastercard）或 `462294******7099`（Visa）进行测试。
- **重复绑卡**：使用创建返回的 `paymentAccountReference` 进行去重，同一卡号该值不变。

---

## 文档来源

基于 TokenNova 官方文档：
- 《TokenNova API 调用规范》
- 《TokenNova Network Token 对接手册》

---

© TokenNova
