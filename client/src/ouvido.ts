// Escolhe o som de cada acontecimento do jogo: quem atirou, o que foi atingido, o que o aviso conta.
import { MONSTERS, SHIP_MODELS, isShipKey, type MonsterKey, type ServerMsg, type ShipSnap } from '@seawar/shared';
import type { Mood, Sfx, Voice } from './sons.ts';

type Pick = [Sfx, Voice?];
const beast = (s: ShipSnap) => { const d = MONSTERS[s.m as MonsterKey]; return d && !d.pirate && !d.fort && !d.admiral && s.m !== 'mercenario' ? d : null; };
/** Porte (0,6 a 2): canhões do navio ou tamanho do desenho. */
export const sizeFor = (s: ShipSnap) => isShipKey(s.m) ? Math.min(2, 0.6 + SHIP_MODELS[s.m].cannons / 30) : Math.min(2, Math.max(0.6, (MONSTERS[s.m as MonsterKey]?.scale ?? 1.4) / 1.5));
/** Cada espécie tem a sua altura de voz, sempre a mesma. */
export const pitchFor = (key: string) => { let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 0.8 + (h % 100) / 200; };

export function shotSound(s: ShipSnap | undefined, ammo: string): Pick {
  if (!s) return ['canhao', { ammo }];
  if (s.fo) return ['torre', { ammo }];
  if (beast(s)) return ['bicho', { size: sizeFor(s), pitch: pitchFor(s.m) }];
  return ['canhao', { ammo, size: sizeFor(s) }];
}
export function hitSound(m: Extract<ServerMsg, { type: 'hit' }>, target?: ShipSnap): Pick | null {
  if (m.miss) return m.ammo === 'arpao' || m.ammo === 'mina' ? null : ['agua'];
  if (m.ammo === 'mina') return null; // a explosão já soou
  if (m.ammo === 'foguete') return ['explosao'];
  if (m.wd && m.wd >= m.dmg) return ['couraca'];
  if (m.ammo === 'arpao') return ['arpaoAcerto'];
  if (target?.fo) return ['pedra'];
  return [target && beast(target) ? 'arpaoAcerto' : m.crit ? 'critico' : 'casco'];
}
export const sinkSound = (s: ShipSnap): Pick => s.fo ? ['torreCaiu'] : beast(s) ? [s.b ? 'chefe' : 'bichoMorto', { size: sizeFor(s), pitch: pitchFor(s.m) }] : ['naufragio'];
/** Aviso só deste capitão (texto em português, como o servidor manda). */
export function noticeSound(text: string, kind?: 'good' | 'bad'): Sfx | null {
  if (/^Ganchos lançados|lançou ganchos/.test(text)) return 'abordagem';
  if (/^Águas do clã/.test(text)) return 'trompa';
  if (/Conquista:/.test(text)) return 'nivel';
  if (!kind) return null;
  return kind === 'bad' ? 'ruim' : /ouro|Saque|moedas|Baú/.test(text) ? 'moedas' : 'bom';
}
/** Notícia para o mundo todo. */
export function announceSound(text: string, kind?: 'boss' | 'good'): Sfx {
  return kind === 'boss' ? (/escolta/.test(text) ? 'trompa' : 'chefe') : /tomou a Fortaleza/.test(text) ? 'conquista' : /declarou guerra/.test(text) ? 'trompa' : 'sino';
}
/** Perigo em volta: luta, ou luta com um chefão à vista. */
export const moodOf = (combat: number, ships: Iterable<{ info: ShipSnap }>): Mood => {
  if (combat <= 0) return 0;
  for (const s of ships) if (s.info.b && !s.info.d) return 2;
  return 1;
};
