#!/usr/bin/env node
/**
 * TokenNova MCP Server
 * 帮助客户通过 AI 自助完成 Network Token 对接
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { signRequest, nowDateTimePlus8, buildSignMessage } from "./signature.js";
import {
  createNetworkToken,
  queryNetworkToken,
  deleteNetworkToken,
  getCryptogram,
} from "./api.js";
import { v4 as uuidv4 } from "uuid";

const config = loadConfig();

const server = new McpServer({
  name: "tokennova-mcp",
  version: "1.0.0",
});

// ==================== Tools ====================

/** 1. 生成签名 Header（不发请求，仅计算） */
server.tool(
  "generate_signature",
  "根据 TokenNova API 调用规范，生成请求所需的签名 Authorization 及相关 Header。适用于客户自己组装请求时使用。",
  {
    method: z.enum(["POST", "GET", "DELETE"]).describe("HTTP 方法"),
    path: z
      .string()
      .describe("API 路径（不含域名），例如 /g2/v1/payment/mer/S005395/paymentMethod"),
    body: z
      .string()
      .optional()
      .describe("请求体 JSON 字符串。GET 请求可省略或传空字符串"),
    msgId: z
      .string()
      .optional()
      .describe("可选，自定义 MsgID。不传则自动生成 UUID"),
    dateTime: z
      .string()
      .optional()
      .describe("可选，自定义 DateTime（ISO8601）。不传则使用当前时间 +08:00"),
  },
  async ({ method, path, body, msgId, dateTime }) => {
    if (!config.secretKey) {
      return {
        content: [
          {
            type: "text",
            text: "错误：未配置 TOKENNOVA_SECRET_KEY，无法计算签名。请在 MCP 配置的 env 中填写签名密钥。",
          },
        ],
        isError: true,
      };
    }

    const finalMsgId = msgId || uuidv4().replace(/-/g, "").slice(0, 32);
    const finalDateTime = dateTime || nowDateTimePlus8();
    const bodyStr = body || "";

    const { authorization, signMessage } = signRequest({
      method,
      pathWithQuery: path,
      dateTime: finalDateTime,
      secretKey: config.secretKey,
      msgId: finalMsgId,
      body: bodyStr,
      signType: config.signType,
    });

    const headers = {
      "Content-Type": "application/json",
      DateTime: finalDateTime,
      MsgID: finalMsgId,
      KeyID: config.keyId || "(请填写 TOKENNOVA_KEY_ID)",
      SignType: config.signType,
      Authorization: authorization,
    };

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              headers,
              signMessagePreview: signMessage.replace(config.secretKey, "***SECRET***"),
              tip: "将以上 headers 放入 HTTP 请求即可。Authorization 为最终签名值。",
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

/** 2. 创建 Network Token（绑卡） */
server.tool(
  "create_network_token",
  "调用 TokenNova Payment Method API 创建 Network Token（绑卡）。成功后请妥善保存 tokenID、value、paymentAccountReference。",
  {
    merchantTransID: z
      .string()
      .describe("商户侧交易订单号，需保证唯一性"),
    cardNumber: z.string().describe("卡号"),
    expiryDate: z
      .string()
      .describe("有效期，格式如 3112（YYMM 或文档要求的格式）"),
    holderName: z.string().optional().describe("持卡人姓名，可选"),
    cvc: z.string().optional().describe("CVC，可选"),
    platform: z
      .enum(["WEB", "WAP", "APP"])
      .optional()
      .describe("交易设备平台，默认 WEB"),
    webhook: z
      .string()
      .optional()
      .describe("Webhook 回调地址。不传时自动使用配置中的 TOKENNOVA_WEBHOOK（如有）。传空字符串可强制不带 webhook。"),
    vaultID: z.string().optional().describe("vaultID，默认使用文档推荐值"),
    userReference: z.string().optional().describe("userReference，默认 network token"),
  },
  async (params) => {
    try {
      const result = await createNetworkToken(config, params);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: result.ok,
                httpStatus: result.status,
                response: result.data,
                requestMeta: result.requestMeta,
              },
              null,
              2
            ),
          },
        ],
        isError: !result.ok,
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: `调用失败: ${err.message}` }],
        isError: true,
      };
    }
  }
);

/** 3. 查询 Network Token */
server.tool(
  "query_network_token",
  "使用创建时的 merchantTransID 查询 Network Token 状态。",
  {
    merchantTransID: z.string().describe("创建时使用的商户交易订单号"),
  },
  async ({ merchantTransID }) => {
    try {
      const result = await queryNetworkToken(config, { merchantTransID });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: result.ok,
                httpStatus: result.status,
                response: result.data,
                requestMeta: result.requestMeta,
              },
              null,
              2
            ),
          },
        ],
        isError: !result.ok,
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: `调用失败: ${err.message}` }],
        isError: true,
      };
    }
  }
);

/** 4. 删除 Network Token（解绑） */
server.tool(
  "delete_network_token",
  "删除已创建的 Network Token。注意：如果是「共享 TRID」模式，请不要调用此接口，仅在本地删除映射关系即可。",
  {
    networkTokenID: z.string().describe("要删除的 networkTokenID / tokenID"),
    initiatingReason: z
      .string()
      .optional()
      .describe("发起原因，默认 shopper requested"),
    metadata: z.string().optional().describe("可选元数据"),
  },
  async (params) => {
    try {
      const result = await deleteNetworkToken(config, params);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: result.ok,
                httpStatus: result.status,
                response: result.data,
                requestMeta: result.requestMeta,
              },
              null,
              2
            ),
          },
        ],
        isError: !result.ok,
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: `调用失败: ${err.message}` }],
        isError: true,
      };
    }
  }
);

/** 5. 获取 TAVV (Cryptogram) */
server.tool(
  "get_cryptogram",
  "获取一次性 TAVV（tokenCryptogram）。每次与 PSP 交易前都需要重新调用此接口获取新的 TAVV。",
  {
    merchantTransID: z.string().describe("本次交易的商户订单号"),
    tokenID: z
      .string()
      .describe("创建 Network Token 时返回的 tokenID"),
    webhook: z.string().optional().describe("可选 Webhook 地址"),
  },
  async (params) => {
    try {
      const result = await getCryptogram(config, params);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                success: result.ok,
                httpStatus: result.status,
                response: result.data,
                requestMeta: result.requestMeta,
                tip: "请使用 response 中的 tokenCryptogram (TAVV) 和 token value 向 PSP 发起交易。TAVV 为一次性使用。",
              },
              null,
              2
            ),
          },
        ],
        isError: !result.ok,
      };
    } catch (err: any) {
      return {
        content: [{ type: "text", text: `调用失败: ${err.message}` }],
        isError: true,
      };
    }
  }
);

/** 6. 获取当前配置状态（不暴露密钥） */
server.tool(
  "get_config_status",
  "查看当前 MCP 已加载的 TokenNova 配置状态（不会返回真实密钥）。",
  {},
  async () => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              env: config.env,
              baseUrl: config.baseUrl,
              sid: config.sid ? `${config.sid.slice(0, 3)}***` : "(未配置)",
              keyId: config.keyId ? `${config.keyId.slice(0, 6)}***` : "(未配置)",
              secretKeyConfigured: Boolean(config.secretKey),
              signType: config.signType,
              defaultWebhook: config.defaultWebhook || "(未配置)",
              ready: Boolean(config.sid && config.keyId && config.secretKey),
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

/** 7. 验签（API 响应 / Webhook） */
server.tool(
  "verify_signature",
  "验证 TokenNova 返回的 API 响应或 Webhook 的签名是否正确。按官方文档《API 调用规范》中的「响应消息验签」步骤执行。",
  {
    method: z.enum(["POST", "GET", "DELETE"]).describe("原始请求的 HTTP 方法"),
    path: z
      .string()
      .describe("Request URL（不含域名）。如果是 Webhook，填客户传给 TokenNova 的 webhook 地址的 path 部分；如果 webhook 没有 path，则此行不参与签名（传空字符串）"),
    dateTime: z.string().describe("响应 Header 中的 DateTime"),
    msgId: z.string().describe("响应 Header 中的 MsgID"),
    signType: z
      .enum(["SHA256", "SHA512", "HMAC-SHA256", "HMAC-SHA512"])
      .describe("响应 Header 中的 SignType"),
    authorization: z.string().describe("响应 Header 中的 Authorization（待校验的签名值）"),
    body: z.string().describe("响应体的原始 JSON 字符串（必须与收到的完全一致，包括空格和顺序）"),
  },
  async (params) => {
    if (!config.secretKey) {
      return {
        content: [
          {
            type: "text",
            text: "错误：未配置 TOKENNOVA_SECRET_KEY，无法验签。请在 MCP 配置中填写签名密钥。",
          },
        ],
        isError: true,
      };
    }

    const { authorization: computed } = signRequest({
      method: params.method,
      pathWithQuery: params.path || "",
      dateTime: params.dateTime,
      secretKey: config.secretKey,
      msgId: params.msgId,
      body: params.body,
      signType: params.signType,
    });

    const match = computed === params.authorization;

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              verified: match,
              computedSignature: computed,
              receivedAuthorization: params.authorization,
              message: match
                ? "签名验证通过，响应可信。"
                : "签名验证失败。请检查：1) 签名密钥是否正确；2) body 是否被修改（空格、换行、字段顺序）；3) path 是否正确（Webhook 无 path 时传空）。",
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// ==================== Resources（文档知识） ====================

server.resource(
  "docs://api-signing",
  "TokenNova API 签名规范摘要",
  async () => ({
    contents: [
      {
        uri: "docs://api-signing",
        mimeType: "text/markdown",
        text: `# TokenNova API 签名规范

## 必须携带的 HTTP Header
- Content-Type: application/json
- DateTime: ISO 8601，例如 2025-09-22T19:51:59+08:00
- MsgID: 客户生成的追踪 ID，建议 UUID，长度 ≤32
- KeyID: TokenNova 提供的密钥标识
- SignType: SHA256 / SHA512 / HMAC-SHA256 / HMAC-SHA512
- Authorization: 计算出的签名值

## 签名消息构建（6 行）
1. HTTP Method（POST/GET/DELETE）
2. Request URL（不含域名，含 query）
3. DateTime
4. 签名密钥（Secret Key）
5. MsgID
6. HTTP Body（原始 JSON 字符串）

前 5 行以换行符结尾，第 6 行不加额外换行。

## 域名
- 沙箱: https://api-sandbox.tokennova.co
- 生产: https://api.tokennova.co
`,
      },
    ],
  })
);

server.resource(
  "docs://network-token-guide",
  "Network Token 对接要点",
  async () => ({
    contents: [
      {
        uri: "docs://network-token-guide",
        mimeType: "text/markdown",
        text: `# Network Token 对接要点

## 核心接口
1. **创建（绑卡）** POST /g2/v1/payment/mer/{sid}/paymentMethod
2. **查询** GET 同上
3. **删除** DELETE 同上（共享 TRID 模式请勿调用）
4. **获取 TAVV** POST /g2/v1/payment/mer/{sid}/cryptogram

## 关键字段（创建成功后必须保存）
- tokenID：后续获取 TAVV 使用
- value：Token 号，给 PSP 交易使用
- paymentAccountReference：用于重复绑卡去重
- expiryDate：Token 有效期

## 测试卡号（沙箱）
- Visa: 4622943127487099
- Mastercard: 5120342233150747
- 其他卡号可测失败场景

## 支付流程
1. 创建 Network Token → 得到 tokenID + value
2. 每次交易前调用 get_cryptogram 获取新的 TAVV
3. 用 value + TAVV 向支持 Network Token 的 PSP 发起交易

## 重复绑卡
使用 paymentAccountReference 去重，同一卡号该值不变。

## Webhook 重要事件
- NetworkTokenStatusUpdated（必需订阅）：发卡行更新卡片时推送，需更新本地 value 和 expiryDate
- PaymentMethod：创建成功可选推送
- Cryptogram：获取 TAVV 后可选推送
`,
      },
    ],
  })
);

server.resource(
  "docs://faq",
  "TokenNova FAQ",
  async () => ({
    contents: [
      {
        uri: "docs://faq",
        mimeType: "text/markdown",
        text: `# TokenNova FAQ

**1: 获取Network Token接口和Cryptogram接口的P99响应时间是多少？**  
答：Network Token接口的P99响应时间是4.2秒，如果设置超时时间请设置在5-6秒  
获取Cryptogram接口的P99响应时间是1.15秒，如果设置超时时间请设置在2-3秒

**2: 什么场景下需要使用Network Token查询接口？**  
答：任何情况下需要确定Network Token的状态时使用。查询方法：使用创建 Network Token 时使用的merchantTransID查询某令牌的状态。使用 GET 访问 Payment Method Endpoint

**3: 什么场景下需要使用删除Network Token接口？**  
答：删除Network Token为非必须的操作。通常在CIT/MIT场景下消费者主动解绑后可执行删除操作。

**4: 如果消费者不慎重复绑定同一张卡片怎么处理？**  
答：如果希望从TokenNova的接口上去重，需要使用 “创建” Network Token 接口返回消息中的 *paymentAccountReference* 参数进行去重。在相同卡号重复绑定的过程中该值是不变的

**5: 如果用户提供的卡号是有问题的，能创建出来有效的Network Token吗？**  
答：因为Network Token是卡组的服务，所以无效的卡信息是没有办法创建Network Token的

**6: TokenNova的Network Token支持哪些卡组？**  
答：目前支持Visa和Mastercard。且并非所有Visa/Mastercard的卡片都支持network token，取决于发卡银行的支持力度。

**7: PSP/收单网关/收单机构的测试卡和TokenNova的测试卡号不一样怎么办，如何测试？**  
答：TokenNova和上述支付公司/机构天然是2套不同的产品，测试卡号上无法做到公用。建议：  
1）确保在我们这里能正常获得token以及cryptogram  
2）渠道那边用渠道的测试卡测通token+cryptogram进行交易的链路  
3）有fallback逻辑，如果实际生产中在TokenNova这边不能成功获取network token可fallback成存储卡号或者上述支付公司/网关的token

**8: 获取Network Token时CVV是否是必须？**  
答：非必须。但是如果有则建议传，从卡组的角度来说对获取Network Token的成功率可能会有帮助

**9: Network Token具体的端到端的使用信息流流程是怎样的？**  
答：具体信息流流程见官方文档配图。大致流程：创建 Network Token → 获取 Cryptogram (TAVV) → 使用 Token + TAVV 向 PSP 发起交易。

**10: PSP/收单网关/收单机构那边需要做什么相应的调整才能使用Network Token？**  
答：使用Network Token和使用卡号/收单机构的token在支付请求字段上的要求通常是不同的，是否需要打开Network Token交易的功能或者具体的使用Network Token进行交易的请求字段需和客户自己的PSP/收单网关/收单机构确认。

**11: Network Token 更新这个webhook是必须的么？这个webhook有什么作用？**  
答：是必须的。Network Token的其中一个特点就是如果消费者到期换卡等，发卡银行/卡组会推送新的Network Token以保证换卡之后Network Token依然可用。监听此webhook，当收到时更新已存储的Network Token信息会让后续支付不中断，提升成功率（特别是MIT场景中）。
`,
      },
    ],
  })
);
server.resource(
  "docs://signature-verification",
  "响应与 Webhook 验签方法",
  async () => ({
    contents: [
      {
        uri: "docs://signature-verification",
        mimeType: "text/markdown",
        text: `# 响应消息验签（API 响应 & Webhook）

TokenNova 强烈建议对收到的响应进行验签，包括 API 响应和 Webhook。

## 第 1 步：构建需签名的消息

从响应中取得 body，然后按「生成消息签名」的方式构建 6 行消息：

1. HTTP Method
2. Request URL（不含域名）
3. DateTime（响应 Header 中的值）
4. 签名密钥
5. MsgID（响应 Header 中的值）
6. Response Body（原始 JSON 字符串）

**Webhook 特殊说明：**
- Request URL 填客户传给 TokenNova 的 webhook 地址的 **path 部分**
- 如果 webhook 没有 path（例如只有域名），则这一行不参与签名（传空字符串）

## 第 2 步：签名计算

从响应 Header 中取得 \`SignType\`，使用对应算法计算签名。

## 第 3 步：签名对比

从响应 Header 中取得 \`Authorization\`，与自己计算的值对比：
- 完全一致 → 验签通过，可继续业务逻辑
- 不一致 → 停止处理，检查密钥是否正确

## 使用 MCP 工具

直接调用 \`verify_signature\` 工具，传入响应中的 Header 和 body，即可自动完成上述三步。
`,
      },
    ],
  })
);

// ==================== Prompts（引导流程） ====================

server.prompt(
  "start_integration",
  "开始 TokenNova Network Token 对接的引导流程",
  async () => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `我是 TokenNova 的客户，想对接 Network Token。请按以下步骤引导我：

1. 先检查当前 MCP 配置是否完整（调用 get_config_status）
2. 确认我是否已有 sid、KeyID、签名密钥
3. 如果配置齐全，用沙箱测试卡帮我走一遍「创建 Network Token → 获取 TAVV」流程
4. 解释返回字段中哪些必须保存
5. 提醒 Webhook 和共享 TRID 的注意事项

请用中文回复，步骤清晰。`,
        },
      },
    ],
  })
);

server.prompt(
  "debug_signature",
  "签名问题排查引导",
  async () => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `我在调用 TokenNova API 时签名校验失败，请帮我排查：

1. 使用 generate_signature 工具，让我提供 method、path、body，生成正确的 Header
2. 对比我现在的签名计算过程与规范是否一致
3. 检查 DateTime 格式、MsgID 长度、Body 是否被修改过（空格/换行）
4. 确认沙箱/生产密钥是否用错

请一步步引导我。`,
        },
      },
    ],
  })
);

// ==================== 启动 ====================

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("TokenNova MCP Server 已启动");
}

main().catch((err) => {
  console.error("启动失败:", err);
  process.exit(1);
});
