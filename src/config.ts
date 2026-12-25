/**
 * TokenNova MCP 配置
 * 从环境变量读取，客户在 MCP 配置文件中通过 env 传入
 */

export type Environment = "sandbox" | "production";
export type SignType = "SHA256" | "SHA512" | "HMAC-SHA256" | "HMAC-SHA512";

export interface TokenNovaConfig {
  env: Environment;
  sid: string;
  keyId: string;
  secretKey: string;
  signType: SignType;
  baseUrl: string;
  defaultWebhook?: string;   // 默认 webhook 地址，文档示例中有，客户可配置
}

const BASE_URLS: Record<Environment, string> = {
  sandbox: "https://api-sandbox.tokennova.co",
  production: "https://api.tokennova.co",
};

export function loadConfig(): TokenNovaConfig {
  const env = (process.env.TOKENNOVA_ENV || "sandbox") as Environment;
  const sid = process.env.TOKENNOVA_SID || "";
  const keyId = process.env.TOKENNOVA_KEY_ID || "";
  const secretKey = process.env.TOKENNOVA_SECRET_KEY || "";
  const signType = (process.env.TOKENNOVA_SIGN_TYPE || "SHA256") as SignType;
  const defaultWebhook = process.env.TOKENNOVA_WEBHOOK || "";

  if (!["sandbox", "production"].includes(env)) {
    throw new Error(`TOKENNOVA_ENV 必须是 sandbox 或 production，当前值: ${env}`);
  }

  if (!["SHA256", "SHA512", "HMAC-SHA256", "HMAC-SHA512"].includes(signType)) {
    throw new Error(`TOKENNOVA_SIGN_TYPE 不支持: ${signType}`);
  }

  return {
    env,
    sid,
    keyId,
    secretKey,
    signType,
    baseUrl: BASE_URLS[env],
    defaultWebhook: defaultWebhook || undefined,
  };
}

/** 检查必要配置是否已填写（用于工具调用前校验） */
export function assertConfigReady(config: TokenNovaConfig, requireSecret = true): void {
  if (!config.sid) {
    throw new Error("未配置 TOKENNOVA_SID，请在 MCP 配置的 env 中填写店铺编号");
  }
  if (!config.keyId) {
    throw new Error("未配置 TOKENNOVA_KEY_ID，请在 MCP 配置的 env 中填写 KeyID");
  }
  if (requireSecret && !config.secretKey) {
    throw new Error("未配置 TOKENNOVA_SECRET_KEY，请在 MCP 配置的 env 中填写签名密钥");
  }
}
