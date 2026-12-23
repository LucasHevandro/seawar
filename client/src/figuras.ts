// Figuras dos itens de estoque, iguais na loja e nos prêmios das missões.
import type { StockKey } from '@seawar/shared';
import { harpoonIcon } from './itens.ts';

const emoji = (e: string) => `<span class="shop-emoji">${e}</span>`, ball = (k: string) => `<span class="ball ball-${k}"></span>`;
const BALL: Partial<Record<StockKey, string>> = { ferro: 'iron', corrente: 'chain', brasa: 'fire', peconha: 'poison', sangria: 'blood', presa: 'fang', geada: 'frost', cinza: 'ash', centelha: 'spark', lastro: 'stone' };
const EMOJI: Partial<Record<StockKey, string>> = { amuleto: '🔷', fumaca: '💨', sino: '🔔', gelo: '❄️', polvora: '⚫', placa: '🔩', marujo: '👥', sabre: '🗡️', remendo: '🪛', kit: '🧰', mina: '💣', foguete: '🚀', escudo: '🛡️', bilhete: '🎫', medalhao: '🏅' };
export const itemIcon = (k: StockKey) => (BALL[k] ? ball(BALL[k]!) : EMOJI[k] ? emoji(EMOJI[k]!) : harpoonIcon(k as Parameters<typeof harpoonIcon>[0]));
