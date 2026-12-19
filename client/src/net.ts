// Conexão WebSocket com o servidor de jogo (/ws).
import type { ClientMsg, ServerMsg } from '@seawar/shared';

let ws: WebSocket | null = null;

export interface NetHandlers {
  onMessage(m: ServerMsg): void;
  onClose(code: number): void;
}

export function connect(token: string, h: NetHandlers) {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => send({ type: 'auth', token });
  ws.onmessage = (ev) => h.onMessage(JSON.parse(ev.data as string) as ServerMsg);
  ws.onclose = (ev) => h.onClose(ev.code);
}

export function send(m: ClientMsg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
}

export function disconnect() { ws?.close(); ws = null; }
