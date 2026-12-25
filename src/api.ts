/**
 * TokenNova API 客户端
 */

import { v4 as uuidv4 } from "uuid";
import type { TokenNovaConfig } from "./config.js";
import { assertConfigReady } from "./config.js";
import { signRequest, nowDateTimePlus8 } from "./signature.js";

export interface ApiCallOptions {
  method: "POST" | "GET" | "DELETE";
  path: string;           // 例如 /g2/v1/payment/mer/{sid}/paymentMethod
  body?: Record<string, unknown> | null;
  query?: Record<string, string>;
}

export interface ApiResult {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  data: unknown;
  requestMeta: {
    msgId: string;
    dateTime: string;
    authorization: string;
    pathWithQuery: string;
  };
}

function buildPathWithQuery(path: string, query?: Record<string, string>): string {
  if (!query || Object.keys(query).length === 0) return path;
  const qs = new URLSearchParams(query).toString();
  return `${path}?${qs}`;
}

/**
 * 发起已签名的 API 请求
 */
export async function callTokenNovaApi(
  config: TokenNovaConfig,
  options: ApiCallOptions
): Promise<ApiResult> {
  assertConfigReady(config, true);

  const path = options.path.replace("{sid}", config.sid);
  const pathWithQuery = buildPathWithQuery(path, options.query);
  const bodyStr = options.body ? JSON.stringify(options.body) : "";
  const msgId = uuidv4().replace(/-/g, "").slice(0, 32);
  const dateTime = nowDateTimePlus8();

  const { authorization } = signRequest({
    method: options.method,
    pathWithQuery,
    dateTime,
    secretKey: config.secretKey,
    msgId,
    body: bodyStr,
    signType: config.signType,
  });

  const url = `${config.baseUrl}${pathWithQuery}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    DateTime: dateTime,
    MsgID: msgId,
    KeyID: config.keyId,
    SignType: config.signType,
    Authorization: authorization,
  };

  const fetchOptions: RequestInit = {
    method: options.method,
    headers,
  };
  if (bodyStr && options.method !== "GET") {
    fetchOptions.body = bodyStr;
  }

  const res = await fetch(url, fetchOptions);
  const responseHeaders: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    responseHeaders[k] = v;
  });

  let data: unknown;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  return {
    ok: res.ok,
    status: res.status,
    headers: responseHeaders,
    data,
    requestMeta: {
      msgId,
      dateTime,
      authorization,
      pathWithQuery,
    },
  };
}

/** 创建 Network Token（绑卡） */
export async function createNetworkToken(
  config: TokenNovaConfig,
  params: {
    merchantTransID: string;
    merchantTransTime?: string;
    cardNumber: string;
    expiryDate: string;
    holderName?: string;
    cvc?: string;
    vaultID?: string;
    userReference?: string;
    platform?: "WEB" | "WAP" | "APP";
    webhook?: string;
    networkTokenOnly?: boolean;
  }
) {
  const body = {
    merchantTransInfo: {
      merchantTransID: params.merchantTransID,
      merchantTransTime: params.merchantTransTime || nowDateTimePlus8(),
    },
    networkTokenOnly: params.networkTokenOnly ?? true,
    paymentMethod: {
      type: "card",
      card: {
        cardInfo: {
          cardNumber: params.cardNumber,
          expiryDate: params.expiryDate,
          ...(params.holderName ? { holderName: params.holderName } : {}),
          ...(params.cvc ? { cvc: params.cvc } : {}),
        },
        vaultID: params.vaultID || "98421900",
        userReference: params.userReference || "network token",
      },
    },
    transInitiator: {
      platform: params.platform || "WEB",
    },
    // 优先使用调用时传入的 webhook；未传则使用配置中的默认 webhook；都没有则不带
    ...((params.webhook ?? config.defaultWebhook)
      ? { webhook: params.webhook ?? config.defaultWebhook }
      : {}),
  };

  return callTokenNovaApi(config, {
    method: "POST",
    path: `/g2/v1/payment/mer/{sid}/paymentMethod`,
    body,
  });
}

/** 查询 Network Token */
export async function queryNetworkToken(
  config: TokenNovaConfig,
  params: { merchantTransID: string }
) {
  return callTokenNovaApi(config, {
    method: "GET",
    path: `/g2/v1/payment/mer/{sid}/paymentMethod`,
    query: { merchantTransID: params.merchantTransID },
  });
}

/** 删除 Network Token */
export async function deleteNetworkToken(
  config: TokenNovaConfig,
  params: {
    networkTokenID: string;
    initiatingReason?: string;
    metadata?: string;
  }
) {
  return callTokenNovaApi(config, {
    method: "DELETE",
    path: `/g2/v1/payment/mer/{sid}/paymentMethod`,
    query: { networkTokenID: params.networkTokenID },
    body: {
      initiatingReason: params.initiatingReason || "shopper requested",
      metadata: params.metadata || "",
    },
  });
}

/** 获取 TAVV (Cryptogram) */
export async function getCryptogram(
  config: TokenNovaConfig,
  params: {
    merchantTransID: string;
    merchantTransTime?: string;
    tokenID: string;
    webhook?: string;
  }
) {
  const body = {
    merchantTransInfo: {
      merchantTransID: params.merchantTransID,
      merchantTransTime: params.merchantTransTime || nowDateTimePlus8(),
    },
    paymentMethod: {
      type: "networkToken",
      networkToken: {
        tokenID: params.tokenID,
      },
    },
    // 优先使用调用时传入的 webhook；未传则使用配置中的默认 webhook；都没有则不带
    ...((params.webhook ?? config.defaultWebhook)
      ? { webhook: params.webhook ?? config.defaultWebhook }
      : {}),
  };

  return callTokenNovaApi(config, {
    method: "POST",
    path: `/g2/v1/payment/mer/{sid}/cryptogram`,
    body,
  });
}
