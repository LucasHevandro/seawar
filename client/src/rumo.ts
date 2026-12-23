// Rumo do objetivo em destaque: o que a seta aponta e a frase que explica, embaixo da missão.
import { GUIDE_LEVEL, MAPS, MONSTERS, focusOf, missionDef, passageAt, passageSide, seaName, seaRoute, seekOf, visitSpot, type MissionKey, type MonsterKey } from '@seawar/shared';
import { keyLabel, settings } from './settings.ts';
import { state } from './state.ts';

/** `mark`: um navio à vista ou um ponto do mar. `label`: o que vai escrito junto da seta. */
export interface Heading { text: string; mark?: number | [number, number]; label?: string }

export function heading(): Heading | null {
  const me = state.me, mine = state.ships.get(state.myId ?? -1)?.next, world = state.world;
  if (!me || !mine || !world || !MAPS[state.mapKey].persistent) return null;
  const f = focusOf(me.ms, me.xp);
  if (!f) return null;
  const seek = seekOf(me.ms, me.xp);
  if (!seek) return { text: `Receba o prêmio na janela Missões (${keyLabel(settings.keys.missions)})` };
  if (seek.sea && seek.sea !== state.mapKey) {
    const to = seaRoute(state.mapKey, seek.sea, me.lvl)?.[0], p = state.passages.find((q) => q.to === to);
    if (!to || !p) return { text: `Fica ${seaName(seek.sea, 'no')}` };
    const side = passageSide(world, p), x = side === 'leste' ? world.w - 60 : side === 'oeste' ? 60 : mine.x, y = side === 'sul' ? world.h - 60 : side === 'norte' ? 60 : mine.y;
    const at = passageAt({ ...world, passages: state.passages }, mine)?.to === to;
    return { text: at ? `Aperte Viajar${settings.keys.cross ? ` (${keyLabel(settings.keys.cross)})` : ''}` : `Vá para a borda ${side}, rumo ${seaName(seek.sea, 'ao')}`, ...(at ? {} : { mark: [x, y], label: MAPS[to].name }) };
  }
  if (f !== 'teste') {
    const at = visitSpot(f as MissionKey, me.ms.active[f]!, state.mapKey);
    if (at) return { text: 'Siga a seta até o X da carta', mark: [at.x, at.y], label: missionDef(f).name };
  }
  if (!seek.prey) return null;
  if (me.lvl > GUIDE_LEVEL || !me.tu) return { text: me.lvl > GUIDE_LEVEL ? 'Procure neste mar' : 'Nenhuma por perto agora: ela volta logo' };
  // à vista, a seta acompanha o navio quadro a quadro; longe, o ponto que o servidor mandou
  let near: { id: number; d: number } | null = null;
  for (const [id, s] of state.ships) {
    if (s.info.k !== 1 || s.info.d || s.info.fo || s.info.mc || !Object.hasOwn(MONSTERS, s.info.m) || !seek.prey(s.info.m as MonsterKey, MONSTERS[s.info.m as MonsterKey])) continue;
    const d = Math.hypot(s.next.x - me.tu[0], s.next.y - me.tu[1]);
    if (d < 200 && (!near || d < near.d)) near = { id, d };
  }
  const name = near && state.ships.get(near.id)!.info.n;
  return { text: 'Siga a seta até a mais próxima', mark: near?.id ?? me.tu, label: name ?? 'Caça mais próxima' };
}
