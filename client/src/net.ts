// Conexão WebSocket com o servidor de jogo (/ws).
import type { ClientMsg, ServerMsg } from '@seawar/shared';
import { BUILD } from './update.ts';

let ws: WebSocket | null = null;
let handlers: NetHandlers | null = null;

export interface NetHandlers {
  onMessage(m: ServerMsg): void;
  onClose(code: number): void;
}

export function connect(token: string, h: NetHandlers) {
  handlers = h;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => send({ type: 'auth', token, build: BUILD });
  ws.onmessage = (ev) => h.onMessage(JSON.parse(ev.data as string) as ServerMsg);
  ws.onclose = (ev) => h.onClose(ev.code);
}

export function send(m: ClientMsg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
}

/** Sai de propósito: avisa na hora, sem esperar a resposta do servidor (que não chega se a rede caiu). */
export function disconnect() {
  const old = ws;
  if (!old) return;
  ws = null;
  old.onopen = old.onmessage = old.onclose = null;
  old.close();
  handlers?.onClose(1000);
}
