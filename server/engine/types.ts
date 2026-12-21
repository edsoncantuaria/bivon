import type { ChannelType } from "../db.js";

/** Uma ação tocável: botão (Telegram/WhatsApp) ou linha de lista (WhatsApp). */
export interface Option { id: string; label: string; detail?: string }
/** Saída neutra: o adaptador do canal decide como desenhar as opções. */
export interface OutMessage { text: string; rows?: Option[][] }
export interface Inbound {
  kind: "text" | "action" | "command";
  value: string;
}
export interface Identity { chatId: string; name: string; username: string }
/** O que o motor precisa de um canal: enviar e saber se tem limite de opções. */
export interface Transport {
  channel: ChannelType;
  /** true quando o canal limita opções por mensagem (WhatsApp: 10 linhas). */
  limited: boolean;
  send(message: OutMessage): Promise<void>;
}
