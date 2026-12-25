# TokenNova MCP Server

TokenNova Network Token 对接助手。帮助客户在 Grok Build、Cursor、Claude Desktop、Windsurf 等支持 MCP 的 IDE/工具中，用自然语言完成签名生成、绑卡、查询、解绑、获取 TAVV 等操作，显著提升自助对接效率。

## 功能一览

| 类型 | 名称 | 说明 |
|------|------|------|
| Tool | `generate_signature` | 按规范生成签名 Header（不发真实请求） |
| Tool | `create_network_token` | 创建 Network Token（绑卡） |
| Tool | `query_network_token` | 查询 Token 状态 |
| Tool | `delete_network_token` | 删除 Token（解绑） |
| Tool | `get_cryptogram` | 获取一次性 TAVV |
| Tool | `get_config_status` | 查看当前配置是否就绪（不暴露密钥） |
| Tool | `verify_signature` | 验证 API 响应或 Webhook 的签名 |
| Resource | `docs://api-signing` | 签名规范摘要 |
| Resource | `docs://network-token-guide` | 对接要点（含测试卡号） |
| Resource | `docs://signature-verification` | 响应与 Webhook 验签方法 |
| Resource | `docs://faq` | TokenNova 常见问题（FAQ） |
| Prompt | `start_integration` | 新手对接引导 |
| Prompt | `debug_signature` | 签名问题排查引导 |

## 快速开始

### 方式一：使用 npm 包（推荐，客户无需下载源码）

在 MCP 客户端配置中直接使用：

```json
{
  "mcpServers": {
    "tokennova": {
      "command": "npx",
      "args": ["-y", "tokennova-mcp"],
      "env": {
        "TOKENNOVA_ENV": "sandbox",
        "TOKENNOVA_SID": "你的SID",
        "TOKENNOVA_KEY_ID": "你的KeyID",
        "TOKENNOVA_SECRET_KEY": "你的32位密钥",
        "TOKENNOVA_SIGN_TYPE": "SHA256",
        "TOKENNOVA_WEBHOOK": "https://your-webhook.example.com/tokennova"
      }
    }
  }
}
```

客户执行一次 `npx -y tokennova-mcp` 即可自动安装并运行，无需手动下载或 build。

### 方式二：从源码安装（开发者）

```bash
git clone https://github.com/jiaxli/tokennova-mcp.git
cd tokennova-mcp
npm install
npm run build
```

然后在 MCP 配置中指向本地路径：

```json
{
  "mcpServers": {
    "tokennova": {
      "command": "node",
      "args": ["/绝对路径/tokennova-mcp/dist/index.js"],
      "env": { ... }
    }
  }
}
```

### 配置环境变量

在 MCP 客户端配置里通过 `env` 传入（推荐），或本地使用 `.env`（开发时）：

| 变量 | 必填 | 说明 |
|------|------|------|
| `TOKENNOVA_ENV` | 否 | `sandbox`（默认）或 `production` |
| `TOKENNOVA_SID` | 是 | 店铺编号，联系客户经理获取 |
| `TOKENNOVA_KEY_ID` | 是 | 签名密钥标识 |
| `TOKENNOVA_SECRET_KEY` | 是 | 32 位签名密钥（沙箱/生产不同） |
| `TOKENNOVA_SIGN_TYPE` | 否 | `SHA256`（默认）/ `SHA512` / `HMAC-SHA256` / `HMAC-SHA512` |
| `TOKENNOVA_WEBHOOK` | 否 | 默认 Webhook 地址。创建 Token / 获取 Cryptogram 时，如果调用未指定 webhook，会自动带上此地址。留空则默认不带（适合快速测试）。 |

### 3. 在 Grok Build 中使用

**方式 A：命令行添加**

```bash
grok mcp add tokennova -- env TOKENNOVA_ENV=sandbox TOKENNOVA_SID=你的SID TOKENNOVA_KEY_ID=你的KeyID TOKENNOVA_SECRET_KEY=你的密钥 npx -y tsx /绝对路径/tokennova-mcp/src/index.ts
```

或先 build 再运行：

```bash
npm run build
grok mcp add tokennova -- env TOKENNOVA_SID=... TOKENNOVA_KEY_ID=... TOKENNOVA_SECRET_KEY=... node /绝对路径/tokennova-mcp/dist/index.js
```

**方式 B：写配置文件（推荐团队共享）**

在项目根目录创建 `.cursor/mcp.json` 或 `.mcp.json`：

```json
{
  "mcpServers": {
    "tokennova": {
      "command": "npx",
      "args": ["-y", "tsx", "/绝对路径/tokennova-mcp/src/index.ts"],
      "env": {
        "TOKENNOVA_ENV": "sandbox",
        "TOKENNOVA_SID": "S005395",
        "TOKENNOVA_KEY_ID": "你的KeyID",
        "TOKENNOVA_SECRET_KEY": "你的32位密钥",
        "TOKENNOVA_SIGN_TYPE": "SHA256",
        "TOKENNOVA_WEBHOOK": "https://your-webhook.example.com/tokennova"
      }
    }
  }
}
```

> 密钥请勿提交到 git。可把真实值放在本机全局配置，或使用环境变量引用。

### 4. 在 Claude Desktop / Cursor 等中使用

配置格式与上面类似，把 `command` + `args` + `env` 写入对应客户端的 MCP 配置即可。

## 开发调试

```bash
# 直接用 tsx 跑（推荐开发）
npm run dev

# 或编译后跑
npm run build
npm start
```

MCP 通过 stdio 通信，直接终端运行时会等待客户端连接。

## 安全提示

- 签名密钥仅保存在客户本地 MCP 配置中，不会上传。
- 生产环境密钥与沙箱不同，请严格隔离。
- 共享 TRID 模式下，请勿调用 `delete_network_token`。

## 文档来源

基于 TokenNova 官方文档：
- 《TokenNova API 调用规范》
- 《TokenNova Network Token 对接手册》

---

© TokenNova
