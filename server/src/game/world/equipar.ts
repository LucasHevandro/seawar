// Janela do navio: equipar e guardar por categoria, encaixes extras, predefinições completas e o perfil.
import {
  DECKS, DECK_KEYS, DESIGNS, EQUIP_CATS, EXTENSIONS, EXTRA_SLOTS, GEMS, MODULES, PETS, PIECES, PRESET_MAX, PRESET_NAME_MAX, SHIP_MODELS,
  bestBattery, cannonSlots, countCannons, fitCannons, isCannonKey, spareCannons,
  extFitted, extSlots, extraSlotCost, fittedCount, isAvatarKey, isDesignKey, isEquipCat, isExtKey, isModuleKey, isPetKey, isPieceKey, modSlots,
  parseGem, presetsOf, swapDesign, type CannonCount, type EquipCat, type EquipPreset, type ExtKey, type GemId, type ModuleKey, type PetKey, type PieceKey,
} from '@seawar/shared';
import type { PlayerShip } from './comum.ts';
import { Loja } from './loja.ts';

const sum = (b: Partial<Record<string, number>>) => Object.values(b).reduce((a: number, v) => a + (v ?? 0), 0);
/** Lista de encaixes com o tamanho certo (o que passar do tamanho já não vale). */
const sized = <T>(list: (T | null)[] | undefined, n: number) => Array.from({ length: n }, (_, i) => list?.[i] ?? null);

export abstract class Equipar extends Loja {
  private extOf(s: PlayerShip) { return (s.gear.ext.fit[s.model] = sized(s.gear.ext.fit[s.model], extSlots(s.gear, s.model))); }
  private modOf(s: PlayerShip) { return (s.modules.fit[s.model] = sized(s.modules.fit[s.model], modSlots(s.modules, s.model))); }

  /** Recalcula os atributos mantendo a proporção de casco e Couraça: tirar e pôr peças não repara o navio. */
  private refit(s: PlayerShip, hp: number, ward: number) {
    this.refreshStats(s);
    s.hp = Math.max(1, Math.round(s.maxHp * hp)); s.ward = Math.round(s.maxWard * ward);
    this.ev.progress(s);
  }

  /** Põe uma peça no primeiro encaixe livre. Devolve o motivo se não der. */
  private putOn(s: PlayerShip, cat: EquipCat, id: unknown): string | null {
    const full = 'Sem encaixe livre: tire uma peça primeiro.', none = 'Nenhuma peça dessas na armazenagem.';
    const into = <T>(list: (T | null)[], k: T) => { const i = list.indexOf(null); if (i < 0) return full; list[i] = k; return null; };
    const ws = s.ws;
    switch (cat) {
      case 'extensoes': return !isExtKey(id) || (s.gear.ext.owned[id] ?? 0) <= extFitted(s.gear, id, s.model) ? none : into(this.extOf(s), id);
      case 'modulos': return !isModuleKey(id) || (s.modules.owned[id] ?? 0) <= fittedCount(s.modules, id, s.model) ? none : into(this.modOf(s), id);
      case 'gemas': {
        const g = parseGem(id), k = id as GemId;
        if (!g || !ws.bag[k]) return none;
        const err = into(ws.ship, k);
        if (!err && !(ws.bag[k]! -= 1)) delete ws.bag[k];
        return err;
      }
      case 'conves': {
        if (!isPieceKey(id) || !ws.pieces[id]) return none;
        const d = PIECES[id].deck;
        if (ws.fit[d].includes(id)) return none;
        const i = ws.fit[d].findIndex((k, j) => !k && ws.slots[d][j]! > 0);
        if (i < 0) return `Sem encaixe aberto em ${DECKS[d].name}. Abra mais em Oficina › Conveses.`;
        ws.fit[d][i] = id;
        return null;
      }
      case 'mascote': if (!isPetKey(id) || !ws.pets.includes(id)) return none; ws.on = id; return null;
      case 'canhoes': return null; // os canhões vão por quantidade (fitGuns)
    }
  }
  /** Guarda uma peça. */
  private takeOff(s: PlayerShip, cat: EquipCat, id: unknown) {
    const out = <T>(list: (T | null)[]) => { const i = list.lastIndexOf(id as T); if (i < 0 || id == null) return false; list[i] = null; return true; };
    const ws = s.ws;
    if (cat === 'extensoes') out(this.extOf(s));
    else if (cat === 'modulos') out(this.modOf(s));
    else if (cat === 'gemas') { if (out(ws.ship)) ws.bag[id as GemId] = (ws.bag[id as GemId] ?? 0) + 1; }
    else if (cat === 'conves') { for (const d of DECK_KEYS) if (out(ws.fit[d])) break; }
    else if (cat === 'mascote') { if (ws.on === id) ws.on = null; }
  }
  /** Tudo o que está equipado na categoria. */
  private worn(s: PlayerShip, cat: EquipCat): unknown[] {
    const list = cat === 'extensoes' ? this.extOf(s) : cat === 'modulos' ? this.modOf(s) : cat === 'gemas' ? s.ws.ship
      : cat === 'conves' ? DECK_KEYS.flatMap((d) => s.ws.fit[d]) : cat === 'mascote' ? [s.ws.on] : [];
    return [...list].filter(Boolean);
  }
  /** O que o capitão tem na categoria, das melhores peças às mais simples. */
  private best(s: PlayerShip, cat: EquipCat): string[] {
    const by = <T extends string>(ks: T[], v: (k: T) => number) => [...ks].sort((a, b) => v(b) - v(a));
    const ws = s.ws;
    if (cat === 'extensoes') return by(Object.keys(s.gear.ext.owned) as ExtKey[], (k) => sum(EXTENSIONS[k].bonus));
    if (cat === 'modulos') return by(Object.keys(s.modules.owned) as ModuleKey[], (k) => sum(MODULES[k].bonus));
    if (cat === 'gemas') return by(Object.keys(ws.bag) as GemId[], (id) => { const g = parseGem(id)!; return g.lvl * 100 + GEMS[g.k].per; });
    if (cat === 'conves') return by(Object.keys(ws.pieces) as PieceKey[], (k) => ws.pieces[k]!);
    if (cat === 'mascote') return ws.on ? [] : by([...ws.pets] as PetKey[], (k) => sum(PETS[k].bonus));
    return [];
  }

  /** Põe esta bateria no navio em uso, até onde há peças e slots. */
  private fitGuns(s: PlayerShip, want: CannonCount) { s.gear.cn.fit[s.model] = fitCannons(s.gear.cn, s.model, want); }
  /** Canhões: equipar ou guardar `n` de um tipo, encher com os melhores ou esvaziar. Devolve o motivo se não der. */
  private equipGuns(s: PlayerShip, action: unknown, id: unknown, count: unknown): string | null {
    const g = s.gear.cn, cur = { ...g.fit[s.model] };
    if (action === 'fill') this.fitGuns(s, bestBattery(g, s.model));
    else if (action === 'clear') this.fitGuns(s, {});
    else {
      if (!isCannonKey(id)) return null;
      const n = Math.max(1, Math.floor(Number(count)) || 1);
      if (action === 'remove') cur[id] = Math.max(0, (cur[id] ?? 0) - n);
      else {
        const free = cannonSlots(g, s.model) - countCannons(cur), spare = spareCannons(g, s.model, id);
        if (free <= 0) return 'Sem slot livre: guarde canhões primeiro.';
        if (spare <= 0) return 'Nenhuma peça dessas na armazenagem.';
        cur[id] = (cur[id] ?? 0) + Math.min(n, free, spare);
      }
      this.fitGuns(s, cur);
    }
    return null;
  }

  commandEquip(s: PlayerShip, msg: { action?: unknown; cat?: unknown; id?: unknown; n?: unknown; gun?: unknown; ext?: unknown; mod?: unknown }) {
    if (s.dead) return;
    if (msg.action === 'slots') return this.buySlots(s, msg.gun, msg.ext, msg.mod);
    const cat = msg.cat, hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    if (msg.action === 'clearAll') {
      if (this.fighting(s)) return;
      for (const c of Object.keys(EQUIP_CATS) as EquipCat[]) if (EQUIP_CATS[c].loadout) for (const id of this.worn(s, c)) this.takeOff(s, c, id);
      this.fitGuns(s, {});
      return this.refit(s, hp, ward);
    }
    if (!isEquipCat(cat) || !['add', 'remove', 'fill', 'clear'].includes(msg.action as string) || this.fighting(s)) return;
    if (cat === 'canhoes') {
      const err = this.equipGuns(s, msg.action, msg.id, msg.n);
      if (err) { this.ev.notify(s, err, 'bad'); return; }
    } else if (msg.action === 'add') {
      const err = this.putOn(s, cat, msg.id);
      if (err) { this.ev.notify(s, err, 'bad'); return; }
    } else if (msg.action === 'remove') this.takeOff(s, cat, msg.id);
    else if (msg.action === 'clear') for (const id of this.worn(s, cat)) this.takeOff(s, cat, id);
    else for (const id of this.best(s, cat)) while (!this.putOn(s, cat, id) && cat !== 'mascote'); // enche até faltar peça ou encaixe
    this.refit(s, hp, ward);
  }

  /** Compra encaixes extras: tudo ou nada. */
  private buySlots(s: PlayerShip, gun: unknown, ext: unknown, mod: unknown) {
    const no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    const c = s.gear.cn, g = s.gear.ext, m = s.modules, n = (v: unknown, have: number, max: number) => { const x = Math.floor(Number(v)); return x > 0 ? Math.min(x, max - have) : 0; };
    const u = n(gun, c.x ?? 0, EXTRA_SLOTS.gun.cost.length), e = n(ext, g.x ?? 0, EXTRA_SLOTS.ext.cost.length), d = n(mod, m.x ?? 0, EXTRA_SLOTS.mod.cost.length);
    if (u + e + d <= 0) return;
    const costs = [extraSlotCost('gun', c.x ?? 0, u), extraSlotCost('ext', g.x ?? 0, e), extraSlotCost('mod', m.x ?? 0, d)];
    const gold = costs.reduce((a, x) => a + x.gold, 0), pearls = costs.reduce((a, x) => a + x.pearls, 0);
    if (s.gold < gold) return no(`Ouro insuficiente: custa ${gold}.`);
    if (s.pearls < pearls) return no(`Pérolas insuficientes: custa ${pearls}.`);
    s.gold -= gold; s.pearls -= pearls;
    if (u) c.x = (c.x ?? 0) + u;
    if (e) g.x = (g.x ?? 0) + e;
    if (d) m.x = (m.x ?? 0) + d;
    this.ev.notify(s, `Encaixes novos: ${u + e + d}. Valem em todos os seus navios.`, 'good');
    this.ev.progress(s);
  }

  // ---------- predefinições ----------
  /** O navio como está agora: modelo, canhões, peças, mascote e design (as gemas acompanham o design). */
  private capture(s: PlayerShip, n: string): EquipPreset {
    return { n, ship: s.model, cn: { ...s.gear.cn.fit[s.model] }, ext: [...this.extOf(s)], mod: [...this.modOf(s)], pet: s.ws.on, dsn: s.designs.on,
      deck: Object.fromEntries(DECK_KEYS.map((d) => [d, [...s.ws.fit[d]]])) as EquipPreset['deck'] };
  }
  /** Veste uma predefinição. O que ela não diz fica como está; devolve o que faltou. */
  private wear(s: PlayerShip, p: EquipPreset) {
    const miss: string[] = [];
    if (p.ship && p.ship !== s.model) { if (s.fleet.includes(p.ship)) this.commandSwitchShip(s, p.ship, true); else miss.push(SHIP_MODELS[p.ship].name); }
    if (p.cn) { this.fitGuns(s, p.cn); if (countCannons(s.gear.cn.fit[s.model]) < countCannons(p.cn)) miss.push('canhões'); }
    const hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    for (const c of ['extensoes', 'modulos'] as const) for (const id of this.worn(s, c)) this.takeOff(s, c, id);
    for (const k of p.ext) if (k && this.putOn(s, 'extensoes', k)) miss.push(EXTENSIONS[k].name);
    for (const k of p.mod) if (k && this.putOn(s, 'modulos', k)) miss.push(MODULES[k].name);
    if (p.deck) for (const d of DECK_KEYS) {
      s.ws.fit[d] = s.ws.fit[d].map(() => null);
      for (const k of p.deck[d] ?? []) if (k && this.putOn(s, 'conves', k)) miss.push(PIECES[k].name);
    }
    if (p.pet !== undefined) { if (!p.pet || s.ws.pets.includes(p.pet)) s.ws.on = p.pet; else miss.push(PETS[p.pet].name); }
    if (p.dsn !== undefined) { if (!p.dsn || s.designs.owned.includes(p.dsn)) swapDesign(s.designs, s.ws, p.dsn); else miss.push(DESIGNS[p.dsn].name); }
    this.refit(s, hp, ward);
    return miss;
  }
  /** Mexer no navio mexe na predefinição ativa: ela só é fotografada ao sair dela. */
  commandPreset(s: PlayerShip, action: unknown, slot?: unknown, name?: unknown) {
    if (s.dead) return;
    const m = s.modules, list = presetsOf(m), on = m.on ?? 0, i = Math.floor(Number(slot ?? NaN));
    const n = String(typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX);
    const store = (l: EquipPreset[], at: number) => { m.pre = l; m.on = at; };
    if (action === 'new') {
      if (list.length >= PRESET_MAX) { this.ev.notify(s, `Você já tem ${PRESET_MAX} predefinições. Exclua uma para criar outra.`, 'bad'); return; }
      let k = list.length + 1;
      while (list.some((p) => p.n === `Predefinição ${k}`)) k++;
      list[on] = this.capture(s, list[on]!.n);
      store([...list, this.capture(s, n || `Predefinição ${k}`)], list.length);
      this.ev.notify(s, 'Predefinição criada com o que está no navio. O que você mudar agora fica só nela. As gemas seguem o design.', 'good');
      this.ev.progress(s);
      return;
    }
    if (!(i >= 0 && i < list.length)) return;
    if (action === 'rename') { if (!n) return; list[i] = { ...list[i]!, n }; store(list, on); this.ev.progress(s); return; }
    if (action === 'delete') {
      if (list.length < 2) { this.ev.notify(s, 'É a sua única predefinição.', 'bad'); return; }
      if (i === on) { this.ev.notify(s, 'Troque de predefinição antes de excluir esta.', 'bad'); return; }
      store(list.filter((_, j) => j !== i), on > i ? on - 1 : on);
      this.ev.progress(s);
      return;
    }
    if (action !== 'use' || i === on || this.fighting(s)) return;
    list[on] = this.capture(s, list[on]!.n);
    store(list, i);
    const miss = this.wear(s, list[i]!);
    this.ev.notify(s, miss.length ? `Predefinição "${list[i]!.n}" em uso, mas faltou: ${miss.join(', ')}.` : `Predefinição "${list[i]!.n}" em uso.`, miss.length ? undefined : 'good');
  }

  // ---------- perfil ----------
  /** Retrato do capitão e designs favoritos. */
  commandProfile(s: PlayerShip, msg: { avatar?: unknown; fav?: unknown }) {
    const d = s.designs;
    if (isAvatarKey(msg.avatar)) d.av = msg.avatar;
    else if (isDesignKey(msg.fav) && d.owned.includes(msg.fav)) {
      const k = msg.fav, fav = d.fav ?? [];
      d.fav = fav.includes(k) ? fav.filter((x) => x !== k) : [...fav, k];
    } else return;
    this.ev.progress(s);
  }
}
