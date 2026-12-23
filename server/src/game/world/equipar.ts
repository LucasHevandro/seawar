// Janela do navio: equipar e guardar por categoria, encaixes extras, predefinições completas e o perfil.
import {
  DESIGNS, EQUIP_CATS, EXTRA_SLOTS, GEMS, GEM_SLOTS, PETS, PRESET_MAX, PRESET_NAME_MAX, SHIP_MODELS,
  bestBattery, cannonSlots, countCannons, fitCannons, isCannonKey, spareCannons,
  addPrice, countExt, extSlots, extraSlotCost, fillExt, fitExt, isExtId, spareExt, isAvatarKey, isDesignKey, isEquipCat, isPetKey,
  CASTLE, CASTLES, MODULES, MODULE_KEYS, isCastleKey, isModuleKey, moduleCost, newCastle, openSlots, slotLevel, slotOpenCost, slotUpCost, usableFit, type CastleFit,
  RIGS, RIG_SLOT_KEYS, bestRig, fitRig, isRigKey, isRigSlot, gemFreeSlot, parseGem, presetsOf, swapDesign, type CannonCount, type EquipCat, type EquipPreset, type GemId, type PetKey,
} from '@seawar/shared';
import type { PlayerShip } from './comum.ts';
import { Loja } from './loja.ts';

export abstract class Equipar extends Loja {
  /** Recalcula os atributos mantendo a proporção de casco e Couraça: tirar e pôr peças não repara o navio. */
  private refit(s: PlayerShip, hp: number, ward: number) {
    this.refreshStats(s);
    s.hp = Math.max(1, Math.round(s.maxHp * hp)); s.ward = Math.round(s.maxWard * ward);
    this.ev.progress(s);
  }

  /** Põe uma peça no primeiro encaixe livre. Devolve o motivo se não der. */
  private putOn(s: PlayerShip, cat: EquipCat, id: unknown): string | null {
    const none = 'Nenhuma peça dessas na armazenagem.';
    const ws = s.ws;
    switch (cat) {
      case 'gemas': {
        const g = parseGem(id), k = id as GemId;
        if (!g || !ws.bag[k]) return none;
        const i = gemFreeSlot(ws.ship, k);
        if (i < 0) return `Sem encaixe de ${GEM_SLOTS[GEMS[g.k].slot]} livre: tire uma gema dele primeiro.`;
        ws.ship[i] = k;
        if (!(ws.bag[k]! -= 1)) delete ws.bag[k];
        return null;
      }
      case 'mascote': if (!isPetKey(id) || !ws.pets.includes(id)) return none; ws.on = id; return null;
      case 'proa': case 'velas': case 'nucleo': // encaixe único: a peça nova toma o lugar da outra
        if (!isRigKey(id) || RIGS[id].slot !== cat || !s.gear.rig.own[id]) return none;
        (s.gear.rig.fit[s.model] ??= {})[cat] = id;
        return null;
      case 'canhoes': case 'extensoes': return null; // vão por quantidade (equipCount)
    }
  }
  /** Guarda uma peça. */
  private takeOff(s: PlayerShip, cat: EquipCat, id: unknown) {
    const out = <T>(list: (T | null)[]) => { const i = list.lastIndexOf(id as T); if (i < 0 || id == null) return false; list[i] = null; return true; };
    const ws = s.ws;
    if (cat === 'gemas') { if (out(ws.ship)) ws.bag[id as GemId] = (ws.bag[id as GemId] ?? 0) + 1; }
    else if (cat === 'mascote') { if (ws.on === id) ws.on = null; }
    else if (isRigSlot(cat)) { const fit = s.gear.rig.fit[s.model]; if (fit?.[cat] === id) delete fit![cat]; }
  }
  /** Tudo o que está equipado na categoria. */
  private worn(s: PlayerShip, cat: EquipCat): unknown[] {
    const list = cat === 'gemas' ? s.ws.ship : cat === 'mascote' ? [s.ws.on] : isRigSlot(cat) ? [s.gear.rig.fit[s.model]?.[cat]] : [];
    return [...list].filter(Boolean);
  }
  /** O que o capitão tem na categoria, das melhores peças às mais simples. */
  private best(s: PlayerShip, cat: EquipCat): string[] {
    const ws = s.ws;
    if (cat === 'gemas') return (Object.keys(ws.bag) as GemId[]).sort((a, b) => parseGem(b)!.lvl - parseGem(a)!.lvl);
    if (cat === 'mascote') return ws.on ? [] : [...ws.pets] as PetKey[];
    if (isRigSlot(cat)) { const k = bestRig(s.gear.rig, cat); return k && !s.gear.rig.fit[s.model]?.[cat] ? [k] : []; }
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

  /** Extensões: o mesmo, mas encher usa um tipo só (misturar dilui a média). Devolve o motivo se não der. */
  private equipExt(s: PlayerShip, action: unknown, id: unknown, count: unknown): string | null {
    const g = s.gear, cur = { ...g.ext.fit[s.model] };
    if (action === 'fill') g.ext.fit[s.model] = fillExt(g, s.model);
    else if (action === 'clear') g.ext.fit[s.model] = {};
    else {
      if (!isExtId(id)) return null;
      const n = Math.max(1, Math.floor(Number(count)) || 1);
      if (action === 'remove') cur[id] = Math.max(0, (cur[id] ?? 0) - n);
      else {
        const free = extSlots(g, s.model) - countExt(cur), spare = spareExt(g, s.model, id);
        if (free <= 0) return 'Sem encaixe livre: tire uma peça primeiro.';
        if (spare <= 0) return 'Nenhuma peça dessas na armazenagem.';
        cur[id] = (cur[id] ?? 0) + Math.min(n, free, spare);
      }
      g.ext.fit[s.model] = fitExt(g, s.model, cur);
    }
    return null;
  }

  commandEquip(s: PlayerShip, msg: { action?: unknown; cat?: unknown; id?: unknown; n?: unknown; gun?: unknown; ext?: unknown; }) {
    if (s.dead) return;
    if (msg.action === 'slots') return this.buySlots(s, msg.gun, msg.ext);
    if (msg.action === 'crew') return this.embark(s, msg.id, msg.n);
    const cat = msg.cat, hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    if (msg.action === 'clearAll') {
      if (this.fighting(s)) return;
      for (const c of Object.keys(EQUIP_CATS) as EquipCat[]) if (EQUIP_CATS[c].loadout) for (const id of this.worn(s, c)) this.takeOff(s, c, id);
      this.fitGuns(s, {}); s.gear.ext.fit[s.model] = {};
      return this.refit(s, hp, ward);
    }
    if (!isEquipCat(cat) || !['add', 'remove', 'fill', 'clear'].includes(msg.action as string) || this.fighting(s)) return;
    if (cat === 'canhoes' || cat === 'extensoes') {
      const err = cat === 'canhoes' ? this.equipGuns(s, msg.action, msg.id, msg.n) : this.equipExt(s, msg.action, msg.id, msg.n);
      if (err) { this.ev.notify(s, err, 'bad'); return; }
    } else if (msg.action === 'add') {
      const err = this.putOn(s, cat, msg.id);
      if (err) { this.ev.notify(s, err, 'bad'); return; }
    } else if (msg.action === 'remove') this.takeOff(s, cat, msg.id);
    else if (msg.action === 'clear') for (const id of this.worn(s, cat)) this.takeOff(s, cat, id);
    else for (const id of this.best(s, cat)) while (!this.putOn(s, cat, id) && cat === 'gemas'); // enche até faltar peça ou encaixe
    this.refit(s, hp, ward);
  }

  /** Quantos marujos ou sabres embarcam neste navio; null = todos os que couberem. */
  private embark(s: PlayerShip, id: unknown, count: unknown) {
    if ((id !== 'marujo' && id !== 'sabre') || (count !== null && !(typeof count === 'number' && count >= 0)) || this.fighting(s)) return;
    const key = id === 'marujo' ? 'm' : 's', all = (s.gear.crew ??= {}), want = { ...all[s.model] };
    if (count === null) delete want[key]; else want[key] = Math.min(s.def.crew, Math.floor(count as number));
    if (Object.keys(want).length) all[s.model] = want; else delete all[s.model];
    this.ev.progress(s);
  }

  // ---------- castelos ----------
  /** Abre e melhora nichos, melhora módulos e escolhe quais vão em cada castelo. */
  commandCastle(s: PlayerShip, msg: { action?: unknown; castle?: unknown; slot?: unknown; to?: unknown; mod?: unknown }) {
    const no = (t: string) => { this.ev.notify(s, t, 'bad'); };
    if (s.dead) return;
    if (s.level < CASTLE.level) return no(`Os castelos abrem no nível ${CASTLE.level}.`);
    const c = s.gear.castle ?? newCastle(), hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    if (msg.action === 'mod') {
      const k = msg.mod;
      if (!isModuleKey(k)) return;
      const cur = c.mods[k] ?? 0;
      if (cur >= CASTLE.max) return no(`${MODULES[k].name} já está no nível máximo.`);
      if (!this.pay(s, moduleCost(cur))) return;
      c.mods[k] = cur + 1; s.gear.castle = c;
      this.ev.notify(s, `${MODULES[k].name} no nível ${cur + 1}.`, 'good');
      return this.refit(s, hp, ward);
    }
    const k = msg.castle, i = Number(msg.slot);
    if (!isCastleKey(k)) return;
    const list = c.fit[k] ?? [null, null, null], put = (l: CastleFit[typeof k]) => { c.fit = usableFit(c, { ...c.fit, [k]: l }); s.gear.castle = c; this.refit(s, hp, ward); };
    if (msg.action === 'fill') { // os módulos de nível mais alto nos nichos de nível mais alto
      if (this.fighting(s)) return;
      const mods = MODULE_KEYS.filter((m) => MODULES[m].castle === k && c.mods[m]).sort((a, b) => c.mods[b]! - c.mods[a]!), out: typeof list = [null, null, null];
      [0, 1, 2].filter((x) => slotLevel(c, k, x)).sort((a, b) => slotLevel(c, k, b) - slotLevel(c, k, a)).forEach((x, n) => { out[x] = mods[n] ?? null; });
      return put(out);
    }
    if (!Number.isInteger(i) || i < 0 || i >= CASTLE.slots) return;
    const lvl = slotLevel(c, k, i);
    if (msg.action === 'open') {
      if (lvl) return;
      if (!this.pay(s, slotOpenCost(openSlots(c)))) return;
      const sl = c.slots[k] ??= [0, 0, 0];
      sl[i] = 1; s.gear.castle = c;
      this.ev.notify(s, `${CASTLES[k].name}: nicho ${i + 1} aberto.`, 'good');
      return this.ev.progress(s);
    }
    if (!lvl) return no('Abra este nicho primeiro.');
    if (msg.action === 'up') {
      const to = Math.floor(Number(msg.to));
      if (!(to > lvl && to <= CASTLE.max) || !this.pay(s, slotUpCost(lvl, to))) return;
      c.slots[k]![i] = to;
      this.ev.notify(s, `${CASTLES[k].name}: nicho ${i + 1} no nível ${to}.`, 'good');
      return this.refit(s, hp, ward);
    }
    if (msg.action === 'fit') {
      if (this.fighting(s)) return;
      const m = msg.mod;
      if (m !== null && (!isModuleKey(m) || MODULES[m].castle !== k)) return;
      if (m && !c.mods[m]) return no(`Você ainda não tem: ${MODULES[m].name}.`);
      put([0, 1, 2].map((x) => (x === i ? m : list[x] === m ? null : list[x] ?? null)));
    }
  }

  /** Compra encaixes extras: tudo ou nada. */
  private buySlots(s: PlayerShip, gun: unknown, ext: unknown) {
    const c = s.gear.cn, g = s.gear.ext, n = (v: unknown, have: number, max: number) => { const x = Math.floor(Number(v)); return x > 0 ? Math.min(x, max - have) : 0; };
    const u = n(gun, c.x ?? 0, EXTRA_SLOTS.gun.cost.length), e = n(ext, g.x ?? 0, EXTRA_SLOTS.ext.cost.length);
    if (u + e <= 0) return;
    if (!this.pay(s, [extraSlotCost('gun', c.x ?? 0, u), extraSlotCost('ext', g.x ?? 0, e)].reduce(addPrice))) return;
    if (u) c.x = (c.x ?? 0) + u;
    if (e) g.x = (g.x ?? 0) + e;
    this.ev.notify(s, `Encaixes novos: ${u + e}. Valem em todos os seus navios.`, 'good');
    this.ev.progress(s);
  }

  // ---------- predefinições ----------
  /** O navio como está agora: modelo, canhões, peças, mascote e design (as gemas acompanham o design). */
  private capture(s: PlayerShip, n: string): EquipPreset {
    return { n, ship: s.model, cn: { ...s.gear.cn.fit[s.model] }, ext: { ...s.gear.ext.fit[s.model] }, rig: { ...s.gear.rig.fit[s.model] }, pet: s.ws.on, dsn: s.designs.on, cr: s.gear.crew?.[s.model] ?? null, ca: structuredClone(s.gear.castle?.fit ?? {}) };
  }
  /** Veste uma predefinição. O que ela não diz fica como está; devolve o que faltou. */
  private wear(s: PlayerShip, p: EquipPreset) {
    const miss: string[] = [];
    if (p.ship && p.ship !== s.model) { if (s.fleet.includes(p.ship)) this.commandSwitchShip(s, p.ship, true); else miss.push(SHIP_MODELS[p.ship].name); }
    if (p.cn) { this.fitGuns(s, p.cn); if (countCannons(s.gear.cn.fit[s.model]) < countCannons(p.cn)) miss.push('canhões'); }
    const hp = s.hp / s.maxHp, ward = s.maxWard ? s.ward / s.maxWard : 0;
    s.gear.ext.fit[s.model] = fitExt(s.gear, s.model, p.ext);
    if (countExt(s.gear.ext.fit[s.model]) < countExt(p.ext)) miss.push('extensões');
    if (p.rig) { const fit = s.gear.rig.fit[s.model] = fitRig(s.gear.rig, p.rig); for (const slot of RIG_SLOT_KEYS) if (p.rig[slot] && !fit[slot]) miss.push(RIGS[p.rig[slot]!].name); }
    if (p.pet !== undefined) { if (!p.pet || s.ws.pets.includes(p.pet)) s.ws.on = p.pet; else miss.push(PETS[p.pet].name); }
    if (p.dsn !== undefined) { if (!p.dsn || s.designs.owned.includes(p.dsn)) swapDesign(s.designs, s.ws, p.dsn); else miss.push(DESIGNS[p.dsn].name); }
    if (p.cr) (s.gear.crew ??= {})[s.model] = { ...p.cr }; else if (p.cr === null && s.gear.crew) delete s.gear.crew[s.model];
    if (p.ca && s.gear.castle) s.gear.castle.fit = usableFit(s.gear.castle, structuredClone(p.ca));
    this.refit(s, hp, ward);
    return miss;
  }
  /** Mexer no navio mexe na predefinição ativa: ela só é fotografada ao sair dela. */
  commandPreset(s: PlayerShip, action: unknown, slot?: unknown, name?: unknown) {
    if (s.dead) return;
    const m = s.presets, list = presetsOf(m), on = m.on ?? 0, i = Math.floor(Number(slot ?? NaN));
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
