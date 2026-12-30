export type ChannelType = "whatsapp" | "telegram";
export interface Channel { type: ChannelType; status: string; publicId: string; externalId: string }
export interface ChannelsInfo {
  channels: Channel[];
  whatsappEnv: { token: boolean; appSecret: boolean; verifyToken: boolean };
  whatsappDefaultPhoneNumberId: boolean;
  webhookUrl: string;
}
export interface ChannelStats {
  channel: ChannelType; conversations: number; orders: number; deliveredCents: number; conversionPct: number;
}
export interface User { id: number; name: string; email: string; plan: string }
export interface Store {
  id: number; name: string; description: string; hours: string; locale: string;
  deliveryFeeCents: number; minOrderCents: number; hasLogo: boolean;
  botConfigured: boolean; botUsername: string; webhookStatus: string; paused: boolean;
  channels: Record<ChannelType, string>; createdAt: string;
}
export interface Counters {
  unread: number; humanWaiting: number; newOrders: number; items: number; faqs: number;
  conversations: number; orders: number;
}
export interface Report {
  byStatus: Record<string, number>; deliveredCents: number; paidCents: number; openCents: number;
  topItems: { name: string; qty: number }[];
  byChannel: ChannelStats[];
}
export interface Category { id: number; storeId: number; name: string; sort: number }
export interface Item {
  id: number; storeId: number; categoryId: number | null; name: string; description: string;
  priceCents: number; stock: number; available: boolean; hasPhoto: boolean;
}
export interface Faq { id: number; storeId: number; question: string; answer: string }
export interface Conversation {
  id: number; storeId: number; channel: ChannelType; chatId: string; customerName: string; username: string;
  mode: string; unread: number; lastAt: string; createdAt: string;
}
export interface Message { id: number; direction: string; sender: string; text: string; createdAt: string }
export interface OrderItem { id: number; itemId: number | null; name: string; priceCents: number; qty: number }
export interface Order {
  id: number; storeId: number; conversationId: number | null; chatId: string; channel: ChannelType;
  customerName: string; status: string; fulfillment: string; address: string;
  subtotalCents: number; feeCents: number; totalCents: number; paidCents: number;
  note: string; createdAt: string; updatedAt: string; items: OrderItem[];
}
export interface AppConfig {
  smtpConfigured: boolean; openRouterConfigured: boolean; encryptionConfigured: boolean;
  appUrlConfigured: boolean;
  whatsapp: { token: boolean; appSecret: boolean; verifyToken: boolean };
  providers: { stripe: boolean; mercadopago: boolean };
  plans: { id: string; priceCents: number; storeLimit: number }[];
}
export interface Billing {
  plan: string;
  providers: { stripe: boolean; mercadopago: boolean };
  subscriptions: {
    id: number; plan: string; status: string; provider: string; installments: number;
    totalCents: number; paidCents: number; createdAt: string;
  }[];
  payments: {
    id: number; kind: string; subscriptionId: number | null; orderId: number | null;
    amountCents: number; status: string; provider: string; providerRef: string;
    createdAt: string; paidAt: string | null;
  }[];
}

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body && typeof options.body === "string") headers["Content-Type"] = "application/json";
  // cancelamento (AbortController) sobe como está; falha de rede vira ApiError("network")
  let res: Response;
  try {
    res = await fetch(path, { ...options, headers: { ...headers, ...(options.headers ?? {}) } });
  } catch (e) {
    if (options.signal?.aborted) throw e;
    throw new ApiError("network");
  }
  const data = (await res.json().catch((e: unknown) => {
    if (options.signal?.aborted) throw e;
    return {};
  })) as { error?: string } & T;
  if (!res.ok) throw new ApiError(data.error ?? "request-failed");
  return data;
}
export const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });
