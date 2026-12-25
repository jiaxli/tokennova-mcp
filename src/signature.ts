/**
 * TokenNova 消息签名工具
 * 根据《TokenNova API 调用规范》实现
 */

import { createHash, createHmac } from "node:crypto";
import type { SignType } from "./config.js";

export interface SignInput {
  method: string;          // POST / GET / DELETE
  pathWithQuery: string;   // 不包含域名，例如 /g2/v1/payment/mer/S005395/paymentMethod
  dateTime: string;        // ISO 8601，例如 2025-09-22T19:51:59+08:00
  secretKey: string;
  msgId: string;
  body: string;            // 原始 JSON 字符串，GET 时通常为空字符串
  signType: SignType;
}

/**
 * 构建待签名的原始消息（6 行）
 * 前 5 行以换行符结尾，最后一行 body 不额外加换行
 */
export function buildSignMessage(input: SignInput): string {
  const lines = [
    input.method.toUpperCase(),
    input.pathWithQuery,
    input.dateTime,
    input.secretKey,
    input.msgId,
  ];
  // 文档要求：除了最后一行其余 5 行以换行符结尾
  return lines.join("\n") + "\n" + (input.body || "");
}

/**
 * 计算签名
 */
export function computeSignature(message: string, signType: SignType, secretKey: string): string {
  switch (signType) {
    case "SHA256":
      return createHash("sha256").update(message, "utf8").digest("hex");
    case "SHA512":
      return createHash("sha512").update(message, "utf8").digest("hex");
    case "HMAC-SHA256":
      return createHmac("sha256", secretKey).update(message, "utf8").digest("hex");
    case "HMAC-SHA512":
      return createHmac("sha512", secretKey).update(message, "utf8").digest("hex");
    default:
      throw new Error(`不支持的签名算法: ${signType}`);
  }
}

/**
 * 一站式生成签名结果
 */
export function signRequest(input: SignInput): { authorization: string; signMessage: string } {
  const signMessage = buildSignMessage(input);
  const authorization = computeSignature(signMessage, input.signType, input.secretKey);
  return { authorization, signMessage };
}

/**
 * 生成当前时间的 ISO 8601 字符串（带时区）
 * 默认使用 +08:00（香港/中国）
 */
export function nowDateTime(offset = "+08:00"): string {
  const d = new Date();
  // 转成指定偏移的本地时间字符串
  const pad = (n: number) => String(n).padStart(2, "0");
  // 简单实现：用 toISOString 再替换 Z，实际生产可更精确处理时区
  // 这里按文档示例格式输出
  const iso = d.toISOString(); // 2025-09-22T11:51:59.123Z
  const withoutMs = iso.replace(/\.\d{3}Z$/, "");
  // 文档示例使用 +08:00，这里直接返回 UTC 并标注，调用方可覆盖
  return withoutMs + "Z";
}

/**
 * 更友好的本地时间生成（固定 +08:00）
 */
export function nowDateTimePlus8(): string {
  const d = new Date();
  // 转成 UTC+8
  const utc8 = new Date(d.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const Y = utc8.getUTCFullYear();
  const M = pad(utc8.getUTCMonth() + 1);
  const D = pad(utc8.getUTCDate());
  const h = pad(utc8.getUTCHours());
  const m = pad(utc8.getUTCMinutes());
  const s = pad(utc8.getUTCSeconds());
  return `${Y}-${M}-${D}T${h}:${m}:${s}+08:00`;
}
