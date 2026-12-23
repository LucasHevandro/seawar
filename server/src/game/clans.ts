// Serviço de clãs: guarda tudo em memória (poucos clãs) e grava cada mudança no banco.
// O combate (fogo amigo, guerra, ilhas) fica no World, que pergunta a relação por `relation`.
import {
  CLAN, CLAN_COLORS, FORT, FORTS, FORT_KEYS, FORT_PERKS, MAX_COINS, MAX_PEARLS, fortsIn, RANK_NAME, clanNameError, clanTagError, isOfficer,
  CLAN_XP, PERKS, PERK_MAX, TOWERS, clanLevel, isPerkKey, isTowerKey, isFortKey, towerCost, type Bonus, type FortSlots, type FortTower, normalizeTowers, noTowers, starterTowers,
  MERC, clanBonusOf, PROPOSAL_NAME, TAX, TOWER, taxCap, towerUpCost, type ClanBond,
  type ClanListEntry, type ClanRank, type ClanRelation, type ClanSnap, type FortKey, type FortOwner, type MapKey, type ProposalKind, type ServerMsg,
} from '@seawar/shared';
import { ClanTakenError, type ClanRow, type Progress, type Repo } from '../db/repo.ts';
import type { PlayerShip } from './world.ts';

interface Member { name: string; rank: ClanRank; joinedAt: number; cg: number; cp: number }
interface Clan extends ClanRow { members: Map<number, Member>; log: { at: number; text: string }[]; dirty?: boolean }

/** O que o serviço precisa do servidor de jogo. */
export interface ClanHooks {
  /** capitão online desta conta */
  online(accountId: number): PlayerShip | undefined;
  /** capitão online com este nome (sem diferenciar maiúsculas) */
  byName(name: string): PlayerShip | undefined;
  send(p: PlayerShip, msg: ServerMsg): void;
  broadcast(msg: ServerMsg): void;
  /** progresso atual do capitão (para gravar junto com o cofre) */
  progress(p: PlayerShip): Progress;
  /** o capitão mudou (ouro, pérolas, clã): salvar e atualizar */
  changed(p: PlayerShip): void;
  /** fila da conta: uma gravação por vez */
  order?(accountId: number, fn: () => Promise<void>): Promise<void>;
  /** dono de uma ilha mudou: avisa o mar dele */
  fortOwner(key: FortKey, clan: { id: number; tag: string; color: string } | null, shieldT: number, towers: FortSlots): void;
  /** uma posição da ilha ganhou torre nova ou mais um nível */
  fortTower(key: FortKey, slot: number, tower: FortTower): void;
  /** segundos desde o último ataque à ilha */
  fortQuiet?(key: FortKey): number;
  /** põe a frota mercenária ao lado do capitão (false se não deu: mapa bônus) */
  mercs?(p: PlayerShip, clan: { tag: string; color: string }, ships: number, seconds: number): boolean;
  /** o clã do capitão ou os benefícios dele mudaram: recalcular os bônus do navio */
  restat?(p: PlayerShip): void;
}

const fmt = (n: number) => n.toLocaleString('pt-BR');
const isSlot = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < FORT.slots;
const pair = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export class ClanService {
  private clans = new Map<number, Clan>();
  private byAccount = new Map<number, number>();
  private rels = new Map<string, { kind: ClanBond; since: number }>();
  readonly forts = new Map<FortKey, { clanId: number | null; since: number; paidAt: number; towers: FortSlots }>();
  /** quando cada clã pode contratar mercenários de novo (ms) */
  private mercAt = new Map<number, number>();
  /** convite pendente de cada conta */
  private invites = new Map<number, { clanId: number; from: string; until: number }>();
  /** propostas de diplomacia: "de:para" */
  private proposals = new Map<string, { kind: ProposalKind; until: number }>();
  /** relógio em ms (os testes trocam) */
  now: () => number = Date.now;

  constructor(private repo: Repo, private hooks: ClanHooks) {}

  async load() {
    for (const c of await this.repo.listClans()) this.clans.set(c.id, { ...c, members: new Map(), log: await this.repo.clanLog(c.id, CLAN.logKeep) });
    for (const m of await this.repo.listClanMembers()) {
      const c = this.clans.get(m.clanId);
      if (!c) continue;
      c.members.set(m.accountId, { name: m.name, rank: m.rank, joinedAt: m.joinedAt, cg: m.contribGold ?? 0, cp: m.contribPearls ?? 0 });
      this.byAccount.set(m.accountId, c.id);
    }
    for (const r of await this.repo.listClanRelations()) if (this.clans.has(r.a) && this.clans.has(r.b)) this.rels.set(pair(r.a, r.b), { kind: r.kind, since: r.since });
    const saved = new Map((await this.repo.listForts()).map((f) => [f.key, f]));
    const now = this.now();
    for (const k of FORT_KEYS) {
      const f = saved.get(k), clanId = f?.clanId != null && this.clans.has(f.clanId) ? f.clanId : null;
      const old = normalizeTowers(f?.towers), towers = clanId == null ? noTowers() : old.some(Boolean) ? old : starterTowers(); // ilha com dono tem sempre uma torre a derrubar
      this.forts.set(k, { clanId, since: f?.since ?? now, paidAt: f?.paidAt ?? now, towers });
      const c = clanId != null ? this.clans.get(clanId)! : null;
      this.hooks.fortOwner(k, c ? { id: c.id, tag: c.tag, color: c.color } : null, c ? FORT.shield - (now - f!.since) / 1000 : 0, towers);
    }
  }

  // ---------- consultas ----------
  /** Relação entre dois clãs, para o combate. */
  relation = (a: number | null, b: number | null): ClanRelation | null => {
    if (a == null || b == null) return null;
    if (a === b) return 'mesmo';
    return this.rels.get(pair(a, b))?.kind ?? null;
  };
  /** Bônus dos benefícios para os membros deste clã. */
  bonus = (clanId: number | null): Partial<Bonus> => {
    const c = clanId != null ? this.clans.get(clanId) : undefined;
    return c ? clanBonusOf(c.perks, this.fortCount(c)) : {};
  };
  /** Ilhas do clã (o bônus do mar de cada uma vale só lá). */
  fortsOf = (clanId: number | null): FortKey[] => (clanId == null ? [] : FORT_KEYS.filter((k) => this.forts.get(k)?.clanId === clanId));
  /** Pedágio esperando ir ao cofre (com as frações) e o já pago desde a última renda, para o diário. */
  private tollQ = new Map<FortKey, { gold: number; dobrao: number; paidGold: number; paidDobrao: number }>();
  /** Uma caça foi paga neste mar: a ilha com dono rende a parte dela. */
  toll = (sea: MapKey, gold: number, dobrao: number) => {
    const forts = fortsIn(sea);
    for (const k of forts) {
      if (this.forts.get(k)?.clanId == null) continue;
      const q = this.tollQ.get(k) ?? { gold: 0, dobrao: 0, paidGold: 0, paidDobrao: 0 }, part = FORT_PERKS.toll / forts.length;
      q.gold += gold * part; q.dobrao += dobrao * part;
      this.tollQ.set(k, q);
    }
  };
  private payTolls() {
    for (const [k, q] of this.tollQ) {
      const id = this.forts.get(k)?.clanId, c = id != null ? this.clans.get(id) : undefined;
      if (!c) { this.tollQ.delete(k); continue; }
      const g = Math.floor(q.gold + 1e-6), d = Math.floor(q.dobrao + 1e-6); // a soma de frações pode parar um triz abaixo do inteiro
      if (!g && !d) continue;
      q.gold -= g; q.dobrao -= d; q.paidGold += g; q.paidDobrao += d;
      c.gold = Math.min(CLAN.maxGold, c.gold + g); c.dobrao = Math.min(CLAN.maxDobrao, c.dobrao + d); c.dirty = true;
    }
  }
  private fortCount(c: Clan) { return FORT_KEYS.filter((k) => this.forts.get(k)?.clanId === c.id).length; }
  /** Contribuições do imposto esperando ir ao banco (a cada tick). */
  private contribQ = new Map<number, number>();
  private contrib(accountId: number, c: Clan, gold: number, pearls: number, now = true) {
    const m = c.members.get(accountId);
    if (!m || (gold <= 0 && pearls <= 0)) return;
    m.cg += gold; m.cp += pearls;
    if (now) this.save(this.repo.addClanContrib(accountId, gold, pearls));
    else this.contribQ.set(accountId, (this.contribQ.get(accountId) ?? 0) + gold);
  }
  clanOf(accountId: number) { const id = this.byAccount.get(accountId); return id != null ? this.clans.get(id) : undefined; }
  private byTag(tag: string) { const t = tag.toUpperCase(); return [...this.clans.values()].find((c) => c.tag.toUpperCase() === t); }

  /** O capitão trocou de nome. */
  renamed(p: PlayerShip) {
    const c = this.clanOf(p.accountId), m = c?.members.get(p.accountId);
    if (c && m) { m.name = p.name; this.refresh(c); }
  }
  snap(accountId: number): ClanSnap | null {
    const c = this.clanOf(accountId);
    if (!c) return null;
    const now = this.now();
    return {
      id: c.id, name: c.name, tag: c.tag, color: c.color, gold: c.gold, pearls: c.pearls, dobrao: c.dobrao, motd: c.motd, xp: c.xp, perks: { ...c.perks },
      rank: c.members.get(accountId)!.rank,
      members: [...c.members].map(([id, m]) => { const p = this.hooks.online(id); return { id, name: m.name, rank: m.rank, online: !!p, cg: m.cg, cp: m.cp, ...(p ? { lvl: p.level } : {}) }; })
        .sort((a, b) => CLAN_RANK_ORDER[a.rank] - CLAN_RANK_ORDER[b.rank] || Number(b.online) - Number(a.online) || a.name.localeCompare(b.name)),
      log: c.log.slice(0, 25),
      relations: [...this.rels].flatMap(([k, r]) => {
        const [a, b] = k.split(':').map(Number) as [number, number];
        const other = a === c.id ? b : b === c.id ? a : null;
        const o = other != null ? this.clans.get(other) : undefined;
        return o ? [{ id: o.id, tag: o.tag, name: o.name, kind: r.kind }] : [];
      }),
      proposals: [...this.proposals].flatMap(([k, p]) => {
        const [from, to] = k.split(':').map(Number) as [number, number];
        const o = this.clans.get(from);
        return to === c.id && p.until > now && o ? [{ from, tag: o.tag, name: o.name, kind: p.kind }] : [];
      }),
      forts: FORT_KEYS.filter((k) => this.forts.get(k)?.clanId === c.id),
      tax: c.tax, taxMax: this.taxMax(c),
      ...((this.mercAt.get(c.id) ?? 0) > now ? { mercAt: this.mercAt.get(c.id)! } : {}),
    };
  }

  listMsg(): ServerMsg {
    const list: ClanListEntry[] = [...this.clans.values()].map((c) => ({ id: c.id, tag: c.tag, name: c.name, color: c.color, members: c.members.size,
      forts: FORT_KEYS.filter((k) => this.forts.get(k)?.clanId === c.id).length, lvl: clanLevel(c.xp), xp: c.xp }))
      .sort((a, b) => b.forts - a.forts || b.xp - a.xp || b.members - a.members || a.tag.localeCompare(b.tag));
    const now = this.now();
    const forts = Object.fromEntries(FORT_KEYS.map((k) => {
      const f = this.forts.get(k), c = f?.clanId != null ? this.clans.get(f.clanId) : undefined;
      const owner: FortOwner | null = c ? { clan: c.id, tag: c.tag, name: c.name, color: c.color, shield: f!.since + FORT.shield * 1000 > now ? f!.since + FORT.shield * 1000 : 0, towers: f!.towers } : null;
      return [k, owner];
    })) as Record<FortKey, FortOwner | null>;
    return { type: 'clans', list, forts };
  }

  // ---------- entrada e saída do jogo ----------
  onLogin(p: PlayerShip) {
    const c = this.clanOf(p.accountId);
    p.clanId = c?.id ?? null; p.clanTag = c?.tag ?? null;
    this.hooks.restat?.(p);
    this.hooks.send(p, this.listMsg());
    if (c) this.refresh(c); else this.hooks.send(p, { type: 'clan', clan: null });
  }
  onLogout(accountId: number) {
    const c = this.clanOf(accountId);
    if (c) this.refresh(c, accountId);
  }

  // ---------- fundação e membros ----------
  async create(p: PlayerShip, rawName: string, rawTag: string, colorIdx: number) {
    const name = String(rawName ?? '').replace(/\s+/g, ' ').trim(), tag = String(rawTag ?? '').trim().toUpperCase();
    const why = p.clanId != null ? 'Você já é de um clã.'
      : p.level < CLAN.foundLevel ? `Fundar um clã exige nível ${CLAN.foundLevel}.`
      : p.gold < CLAN.foundGold ? `Fundar um clã custa ${fmt(CLAN.foundGold)} de ouro.`
      : clanNameError(name) ?? clanTagError(tag)
      ?? ([...this.clans.values()].some((c) => c.name.toLowerCase() === name.toLowerCase()) ? 'Já existe um clã com esse nome.'
        : this.byTag(tag) ? 'Já existe um clã com essa sigla.' : null);
    if (why) return this.bad(p, why);
    const color = CLAN_COLORS[Math.max(0, Math.min(CLAN_COLORS.length - 1, Math.floor(Number(colorIdx)) || 0))]!;
    const now = this.now();
    p.gold -= CLAN.foundGold;
    const row = { name, tag, color, createdAt: now, gold: 0, pearls: 0, motd: '', xp: 0, perks: {}, tax: 0, dobrao: 0 };
    let id: number;
    try { id = await this.repo.createClan(row, this.hooks.progress(p)); } catch (e) {
      p.gold += CLAN.foundGold;
      if (e instanceof ClanTakenError) return this.bad(p, 'Nome ou sigla já usados.');
      throw e;
    }
    const c: Clan = { id, ...row, members: new Map([[p.accountId, { name: p.name, rank: 'lider', joinedAt: now, cg: 0, cp: 0 }]]), log: [] };
    this.clans.set(id, c);
    this.byAccount.set(p.accountId, id);
    this.invites.delete(p.accountId);
    this.setShipClan(p, c);
    this.log(c, `${p.name} fundou o clã.`);
    this.hooks.send(p, { type: 'notice', text: `Clã [${tag}] ${name} fundado! Convide capitães pela janela do clã.`, kind: 'good' });
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }

  invite(p: PlayerShip, name: string) {
    const c = this.officerClan(p);
    if (!c) return;
    const t = this.hooks.byName(String(name ?? '').trim());
    if (!t) return this.bad(p, 'Nenhum capitão com esse nome no mar agora.');
    if (t === p) return;
    if (t.clanId != null) return this.bad(p, `${t.name} já é de um clã.`);
    if (c.members.size >= CLAN.maxMembers) return this.bad(p, `O clã já tem ${CLAN.maxMembers} capitães.`);
    this.invites.set(t.accountId, { clanId: c.id, from: p.name, until: this.now() + CLAN.inviteTtl * 1000 });
    this.hooks.send(t, { type: 'clanInvite', clan: c.name, tag: c.tag, from: p.name });
    this.good(p, `Convite enviado a ${t.name}.`);
  }

  answer(p: PlayerShip, accept: boolean) {
    const inv = this.invites.get(p.accountId);
    this.invites.delete(p.accountId);
    if (!inv || inv.until < this.now()) return this.bad(p, 'O convite expirou.');
    const c = this.clans.get(inv.clanId);
    if (!c) return this.bad(p, 'Esse clã não existe mais.');
    if (!accept) { this.tell(c, `${p.name} recusou o convite.`); return; }
    if (p.clanId != null) return this.bad(p, 'Você já é de um clã.');
    if (c.members.size >= CLAN.maxMembers) return this.bad(p, 'O clã lotou.');
    const now = this.now();
    c.members.set(p.accountId, { name: p.name, rank: 'membro', joinedAt: now, cg: 0, cp: 0 });
    this.byAccount.set(p.accountId, c.id);
    this.save(this.repo.setClanMember(p.accountId, c.id, 'membro', now));
    this.setShipClan(p, c);
    this.log(c, `${p.name} entrou no clã (convite de ${inv.from}).`);
    this.tell(c, `${p.name} entrou no clã!`, 'good');
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }

  leave(p: PlayerShip) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    if (c.members.get(p.accountId)!.rank === 'lider') {
      if (c.members.size > 1) return this.bad(p, 'Passe a liderança a outro capitão antes de sair, ou dissolva o clã.');
      return this.disband(p);
    }
    this.dropMember(c, p.accountId);
    this.log(c, `${p.name} saiu do clã.`);
    this.tell(c, `${p.name} saiu do clã.`);
    this.good(p, `Você saiu de [${c.tag}] ${c.name}.`);
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }

  disband(p: PlayerShip) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    if (c.members.get(p.accountId)!.rank !== 'lider') return this.bad(p, 'Só o líder dissolve o clã.');
    this.tell(c, `O clã [${c.tag}] ${c.name} foi dissolvido.`, 'bad');
    for (const id of [...c.members.keys()]) {
      this.byAccount.delete(id);
      const s = this.hooks.online(id);
      if (s) { this.setShipClan(s, null); this.hooks.send(s, { type: 'clan', clan: null }); }
    }
    for (const k of [...this.rels.keys()]) if (k.split(':').map(Number).includes(c.id)) this.rels.delete(k);
    for (const k of [...this.proposals.keys()]) if (k.split(':').map(Number).includes(c.id)) this.proposals.delete(k);
    for (const [k, f] of this.forts) if (f.clanId === c.id) { f.clanId = null; f.towers = noTowers(); this.save(this.repo.setFort({ key: k, ...f })); this.hooks.fortOwner(k, null, 0, f.towers); }
    this.clans.delete(c.id);
    this.save(this.repo.deleteClan(c.id));
    for (const other of this.clans.values()) this.refresh(other);
    this.hooks.broadcast(this.listMsg());
  }

  /** Expulsar, promover, rebaixar ou passar a liderança. */
  manage(p: PlayerShip, action: 'kick' | 'promote' | 'demote' | 'lead', memberId: number) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    const me = c.members.get(p.accountId)!, m = c.members.get(memberId);
    if (!m || memberId === p.accountId) return;
    if (action === 'kick') {
      if (!isOfficer(me.rank) || (me.rank === 'oficial' && m.rank !== 'membro')) return this.bad(p, 'Você não pode expulsar esse capitão.');
      this.dropMember(c, memberId);
      const s = this.hooks.online(memberId);
      if (s) this.hooks.send(s, { type: 'notice', text: `Você foi expulso de [${c.tag}] ${c.name}.`, kind: 'bad' });
      this.log(c, `${p.name} expulsou ${m.name}.`);
      this.hooks.broadcast(this.listMsg());
    } else {
      if (me.rank !== 'lider') return this.bad(p, 'Só o líder muda cargos.');
      if (action === 'promote') { if (m.rank !== 'membro') return; m.rank = 'oficial'; }
      else if (action === 'demote') { if (m.rank !== 'oficial') return; m.rank = 'membro'; }
      else { m.rank = 'lider'; me.rank = 'oficial'; this.save(this.repo.setClanMember(p.accountId, c.id, me.rank, me.joinedAt)); }
      this.save(this.repo.setClanMember(memberId, c.id, m.rank, m.joinedAt));
      this.log(c, action === 'lead' ? `${p.name} passou a liderança a ${m.name}.` : `${p.name} fez de ${m.name} ${RANK_NAME[m.rank]}.`);
    }
    this.refresh(c);
  }

  setMotd(p: PlayerShip, text: string) {
    const c = this.officerClan(p);
    if (!c) return;
    c.motd = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, CLAN.motdMax);
    this.saveClan(c);
    this.refresh(c);
  }

  // ---------- cofre ----------
  deposit(p: PlayerShip, gold: number, pearls: number) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    const g = Math.min(intOf(gold), p.gold, CLAN.maxGold - c.gold), pr = Math.min(intOf(pearls), p.pearls, CLAN.maxPearls - c.pearls);
    if (g <= 0 && pr <= 0) return this.bad(p, 'Nada para depositar.');
    p.gold -= g; p.pearls -= pr; c.gold += g; c.pearls += pr;
    this.saveClan(c, p);
    this.hooks.changed(p);
    this.contrib(p.accountId, c, g, pr);
    this.log(c, `${p.name} depositou ${money(g, pr)}.`);
    this.refresh(c);
  }
  withdraw(p: PlayerShip, gold: number, pearls: number, dobrao = 0) {
    const c = this.officerClan(p, 'Só líder e oficiais sacam do cofre.');
    if (!c) return;
    const g = Math.min(intOf(gold), c.gold), pr = Math.min(intOf(pearls), c.pearls, MAX_PEARLS - p.pearls), d = Math.min(intOf(dobrao), c.dobrao, MAX_COINS - p.coins.dobrao);
    if (g <= 0 && pr <= 0 && d <= 0) return this.bad(p, 'Nada para sacar.');
    p.gold += g; p.pearls += pr; p.coins.dobrao += d; c.gold -= g; c.pearls -= pr; c.dobrao -= d;
    this.saveClan(c, p);
    this.hooks.changed(p);
    this.log(c, `${p.name} sacou ${money(g, pr, d)}.`);
    this.refresh(c);
  }

  // ---------- diplomacia ----------
  diplomacy(p: PlayerShip, action: 'ally' | 'war' | 'peace' | 'unally' | 'pact' | 'unpact', tag: string) {
    const c = this.officerClan(p, 'Só líder e oficiais cuidam da diplomacia.');
    if (!c) return;
    const o = this.byTag(String(tag ?? '').trim());
    if (!o) return this.bad(p, 'Nenhum clã com essa sigla.');
    if (o === c) return;
    const rel = this.relation(c.id, o.id), now = this.now();
    if (action === 'war') {
      if (rel === 'guerra') return this.bad(p, `Vocês já estão em guerra com [${o.tag}].`);
      if (rel === 'alianca') return this.bad(p, `Rompa a aliança com [${o.tag}] antes.`);
      if (rel === 'pacto') return this.bad(p, `Rompa o pacto de não agressão com [${o.tag}] antes.`);
      this.setRel(c, o, 'guerra');
      this.hooks.broadcast({ type: 'announce', text: `⚔ [${c.tag}] ${c.name} declarou guerra a [${o.tag}] ${o.name}!` });
      this.log(c, `${p.name} declarou guerra a [${o.tag}].`); this.log(o, `[${c.tag}] declarou guerra a vocês.`);
    } else if (action === 'unally') {
      if (rel !== 'alianca') return this.bad(p, `Vocês não são aliados de [${o.tag}].`);
      this.setRel(c, o, null);
      this.log(c, `${p.name} rompeu a aliança com [${o.tag}].`); this.log(o, `[${c.tag}] rompeu a aliança.`);
      this.tell(o, `[${c.tag}] rompeu a aliança com vocês.`, 'bad');
    } else if (action === 'unpact') {
      if (rel !== 'pacto') return this.bad(p, `Vocês não têm pacto com [${o.tag}].`);
      this.setRel(c, o, null);
      this.log(c, `${p.name} rompeu o pacto de não agressão com [${o.tag}].`); this.log(o, `[${c.tag}] rompeu o pacto de não agressão.`);
      this.tell(o, `[${c.tag}] rompeu o pacto de não agressão com vocês.`, 'bad');
    } else {
      const kind: ProposalKind = action === 'ally' ? 'alianca' : action === 'pact' ? 'pacto' : 'paz';
      if (kind === 'paz' && rel !== 'guerra') return this.bad(p, `Vocês não estão em guerra com [${o.tag}].`);
      if (kind === 'alianca') {
        if (rel === 'alianca') return this.bad(p, `Vocês já são aliados de [${o.tag}].`);
        if (rel === 'guerra') return this.bad(p, `Façam as pazes com [${o.tag}] antes.`);
        if (this.allies(c) >= CLAN.maxAllies || this.allies(o) >= CLAN.maxAllies) return this.bad(p, `Cada clã pode ter até ${CLAN.maxAllies} aliados.`);
      }
      if (kind === 'pacto') {
        if (rel === 'pacto') return this.bad(p, `Vocês já têm pacto com [${o.tag}].`);
        if (rel === 'alianca') return this.bad(p, `Vocês já são aliados de [${o.tag}].`);
        if (rel === 'guerra') return this.bad(p, `Façam as pazes com [${o.tag}] antes.`);
        if (this.pacts(c) >= CLAN.maxPacts || this.pacts(o) >= CLAN.maxPacts) return this.bad(p, `Cada clã pode ter até ${CLAN.maxPacts} pactos.`);
      }
      // os dois lados já pediram a mesma coisa: vale na hora
      const back = this.proposals.get(`${o.id}:${c.id}`);
      if (back && back.kind === kind && back.until > now) { this.applyProposal(o, c, kind); return; }
      this.proposals.set(`${c.id}:${o.id}`, { kind, until: now + CLAN.proposalTtl * 1000 });
      this.good(p, `Proposta de ${PROPOSAL_NAME[kind]} enviada a [${o.tag}].`);
      this.tell(o, `[${c.tag}] ${c.name} propõe ${kind === 'alianca' ? 'uma aliança' : kind === 'pacto' ? 'um pacto de não agressão' : 'paz'}. Responda na janela do clã.`, 'good', true);
      this.refresh(o);
    }
    this.refresh(c); this.refresh(o);
  }

  answerProposal(p: PlayerShip, fromId: number, accept: boolean) {
    const c = this.officerClan(p, 'Só líder e oficiais respondem propostas.');
    if (!c) return;
    const key = `${fromId}:${c.id}`, prop = this.proposals.get(key), o = this.clans.get(fromId);
    this.proposals.delete(key);
    if (!prop || !o || prop.until < this.now()) { this.refresh(c); return this.bad(p, 'A proposta expirou.'); }
    if (!accept) {
      this.tell(o, `[${c.tag}] recusou a proposta de ${PROPOSAL_NAME[prop.kind]}.`, 'bad', true);
      this.refresh(c);
      return;
    }
    if (prop.kind === 'alianca' && (this.allies(c) >= CLAN.maxAllies || this.allies(o) >= CLAN.maxAllies)) { this.refresh(c); return this.bad(p, `Cada clã pode ter até ${CLAN.maxAllies} aliados.`); }
    if (prop.kind === 'paz' && this.relation(c.id, o.id) !== 'guerra') { this.refresh(c); return; }
    if (prop.kind === 'pacto' && (this.relation(c.id, o.id) != null || this.pacts(c) >= CLAN.maxPacts || this.pacts(o) >= CLAN.maxPacts)) { this.refresh(c); return this.bad(p, 'O pacto não pode mais ser fechado.'); }
    this.applyProposal(o, c, prop.kind);
  }

  private applyProposal(from: Clan, to: Clan, kind: ProposalKind) {
    this.proposals.delete(`${from.id}:${to.id}`); this.proposals.delete(`${to.id}:${from.id}`);
    this.setRel(from, to, kind === 'paz' ? null : kind);
    const text = kind === 'alianca' ? `[${from.tag}] e [${to.tag}] agora são aliados.` : kind === 'pacto' ? `[${from.tag}] e [${to.tag}] firmaram um pacto de não agressão.` : `[${from.tag}] e [${to.tag}] fizeram as pazes.`;
    this.hooks.broadcast({ type: 'announce', text: `${kind === 'alianca' ? '🤝' : kind === 'pacto' ? '📜' : '🕊'} ${text}`, kind: 'good' });
    this.log(from, text); this.log(to, text);
    this.refresh(from); this.refresh(to);
  }

  private setRel(a: Clan, b: Clan, kind: ClanBond | null) {
    const now = this.now();
    if (kind) this.rels.set(pair(a.id, b.id), { kind, since: now }); else this.rels.delete(pair(a.id, b.id));
    this.save(this.repo.setClanRelation(a.id, b.id, kind, now));
  }
  private allies(c: Clan) { return this.bonds(c, 'alianca'); }
  private pacts(c: Clan) { return this.bonds(c, 'pacto'); }
  private bonds(c: Clan, kind: ClanBond) { return [...this.rels].filter(([k, r]) => r.kind === kind && k.split(':').map(Number).includes(c.id)).length; }

  // ---------- ilhas ----------
  /** Uma ilha trocou de dono no mar. */
  fortTaken(key: FortKey, clanId: number | null) {
    const f = this.forts.get(key)!, before = f.clanId != null ? this.clans.get(f.clanId) : undefined;
    const c = clanId != null ? this.clans.get(clanId) : undefined, now = this.now();
    f.clanId = c?.id ?? null; f.since = now; f.paidAt = now; f.towers = c ? starterTowers() : noTowers(); // quem toma a ilha começa com duas torres simples
    this.tollQ.delete(key);
    this.save(this.repo.setFort({ key, ...f }));
    this.hooks.fortOwner(key, c ? { id: c.id, tag: c.tag, color: c.color } : null, c ? FORT.shield : 0, f.towers);
    const name = FORTS[key].name;
    if (c) {
      this.hooks.broadcast({ type: 'announce', text: `🏰 [${c.tag}] ${c.name} tomou a ${name}${before && before !== c ? ` de [${before.tag}]` : ''}!`, kind: 'good' });
      this.log(c, `Tomamos a ${name}.`);
      this.refresh(c);
    }
    if (before && before !== c) { this.log(before, `Perdemos a ${name}.`); this.tell(before, `Vocês perderam a ${name}!`, 'bad'); this.refresh(before); }
    // o desconto de loja e o bônus de mar das ilhas mudam para quem ganhou e para quem perdeu
    for (const k of [c, before]) if (k) for (const id of k.members.keys()) { const s = this.hooks.online(id); if (s) this.hooks.restat?.(s); }
    this.hooks.broadcast(this.listMsg());
  }

  // ---------- nível e benefícios ----------
  /** Parte da experiência do membro vai para o clã (salva e avisa no tick). */
  addXp(p: PlayerShip, xp: number) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    const add = Math.max(1, Math.round(xp * CLAN_XP.share)), before = clanLevel(c.xp);
    c.xp += add; c.dirty = true;
    const lvl = clanLevel(c.xp);
    if (lvl > before) {
      this.log(c, `O clã chegou ao nível ${lvl}!`);
      this.tell(c, `Seu clã chegou ao nível ${lvl}! Novos benefícios podem ter sido liberados (janela do clã).`, 'good');
    }
  }
  /** Compra o próximo grau de um benefício, com o cofre (líder e oficiais). */
  buyPerk(p: PlayerShip, perk: unknown) {
    if (!isPerkKey(perk)) return;
    const c = this.officerClan(p, 'Só líder e oficiais compram benefícios.');
    if (!c) return;
    const d = PERKS[perk], cur = c.perks[perk] ?? 0;
    if (cur >= PERK_MAX) return this.bad(p, `${d.name} já está no grau máximo.`);
    const need = d.level[cur]!, cost = d.cost[cur]!, lvl = clanLevel(c.xp);
    if (lvl < need) return this.bad(p, `${d.name} grau ${cur + 1} pede clã nível ${need} (o seu é ${lvl}).`);
    if (c.gold < cost.gold || c.pearls < cost.pearls) return this.bad(p, `O cofre não tem ${money(cost.gold, cost.pearls)}.`);
    c.gold -= cost.gold; c.pearls -= cost.pearls; c.perks[perk] = cur + 1;
    this.saveClan(c);
    this.log(c, `${p.name} comprou ${d.name} grau ${cur + 1} por ${money(cost.gold, cost.pearls)}.`);
    this.tell(c, `Benefício do clã: ${d.name} grau ${cur + 1}.`, 'good');
    for (const id of c.members.keys()) { const s = this.hooks.online(id); if (s) this.hooks.restat?.(s); }
    this.refresh(c);
  }
  /** Uma torre da ilha caiu, mas ainda há outras de pé. */
  towerDown(key: FortKey, slot: number, tower: FortTower, by: PlayerShip | null) {
    const f = this.forts.get(key)!, c = f.clanId != null ? this.clans.get(f.clanId) : undefined;
    if (!c) return; // piratas: eles mesmos reerguem as torres
    f.towers[slot] = null;
    this.save(this.repo.setFort({ key, ...f }));
    const left = f.towers.filter(Boolean).length, who = by ? `${by.clanTag ? `[${by.clanTag}] ` : ''}${by.name}` : 'Um navio';
    this.log(c, `${who} derrubou uma torre da ${FORTS[key].name} (${TOWERS[tower.k].name}, nível ${tower.l}).`);
    this.tell(c, `${who} derrubou uma torre da ${FORTS[key].name}! Torres de pé: ${left}.`, 'bad');
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }
  /** A ilha é do clã do oficial e está calma? Devolve o clã e a ilha, ou avisa por que não dá. */
  private island(p: PlayerShip, key: FortKey, why: string) {
    const c = this.officerClan(p, why), f = this.forts.get(key)!;
    if (!c) return null;
    if (f.clanId !== c.id) { this.bad(p, `A ${FORTS[key].name} não é do seu clã.`); return null; }
    if ((this.hooks.fortQuiet?.(key) ?? Infinity) < FORT.calm) { this.bad(p, `A ${FORTS[key].name} está sob ataque: espere ${FORT.calm} segundos de calma para construir ou melhorar.`); return null; }
    return { c, f };
  }
  /** Desconta do cofre, se der. */
  private pay(p: PlayerShip, c: Clan, cost: { gold: number; pearls: number }) {
    if (c.gold < cost.gold || c.pearls < cost.pearls) { this.bad(p, `O cofre não tem ${money(cost.gold, cost.pearls)}.`); return false; }
    c.gold -= cost.gold; c.pearls -= cost.pearls;
    this.saveClan(c);
    return true;
  }
  /** Constrói (ou troca) a torre de uma posição da ilha do clã, com o cofre (líder e oficiais). */
  buildTower(p: PlayerShip, key: unknown, slot: unknown, tower: unknown) {
    if (!isFortKey(key) || !isTowerKey(tower) || !isSlot(slot)) return;
    const at = this.island(p, key, 'Só líder e oficiais constroem torres.');
    if (!at) return;
    const { c, f } = at, d = TOWERS[tower], cost = towerCost(key, tower);
    if (f.towers[slot]?.k === tower) return this.bad(p, `Esta posição já tem: ${d.name}.`);
    if (!this.pay(p, c, cost)) return;
    this.setTower(key, slot, { k: tower, l: 1 });
    this.log(c, `${p.name} construiu na ${FORTS[key].name}, posição ${slot + 1}: ${d.name}, por ${money(cost.gold, cost.pearls)}.`);
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }
  private setTower(key: FortKey, slot: number, t: FortTower) {
    const f = this.forts.get(key)!;
    f.towers[slot] = t;
    this.save(this.repo.setFort({ key, ...f }));
    this.hooks.fortTower(key, slot, t);
  }

  /** Sobe uma torre da ilha do clã um nível, com o cofre (líder e oficiais). */
  upgradeTower(p: PlayerShip, key: unknown, slot: unknown) {
    if (!isFortKey(key) || !isSlot(slot)) return;
    const at = this.island(p, key, 'Só líder e oficiais melhoram torres.');
    if (!at) return;
    const { c, f } = at, t = f.towers[slot];
    if (!t) return this.bad(p, 'Construa uma torre nesta posição antes.');
    const cost = towerUpCost(key, t);
    if (!cost) return this.bad(p, `Esta torre já está no nível ${TOWER.maxLevel}.`);
    if (!this.pay(p, c, cost)) return;
    this.setTower(key, slot, { k: t.k, l: t.l + 1 });
    this.log(c, `${p.name} melhorou uma torre da ${FORTS[key].name}, posição ${slot + 1}: ${TOWERS[t.k].name}, nível ${t.l + 1}, por ${money(cost.gold, cost.pearls)}.`);
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }

  /** Melhorar todas: sobe um nível em cada torre da ilha, das mais baratas às mais caras, enquanto o cofre pagar. */
  upgradeAllTowers(p: PlayerShip, key: unknown) {
    if (!isFortKey(key)) return;
    const at = this.island(p, key, 'Só líder e oficiais melhoram torres.');
    if (!at) return;
    const { c, f } = at;
    const list = f.towers.flatMap((t, slot) => { const cost = t && towerUpCost(key, t); return t && cost ? [{ slot, t, cost }] : []; })
      .sort((a, b) => a.cost.pearls - b.cost.pearls || a.cost.gold - b.cost.gold);
    if (!list.length) return this.bad(p, 'Nenhuma torre para melhorar nesta ilha (sem torres ou todas no nível máximo).');
    let gold = 0, pearls = 0, n = 0;
    for (const { slot, t, cost } of list) {
      if (c.gold < cost.gold || c.pearls < cost.pearls) continue;
      c.gold -= cost.gold; c.pearls -= cost.pearls; gold += cost.gold; pearls += cost.pearls; n++;
      this.setTower(key, slot, { k: t.k, l: t.l + 1 });
    }
    if (!n) return this.bad(p, `O cofre não paga nenhuma melhoria: a mais barata custa ${money(list[0]!.cost.gold, list[0]!.cost.pearls)}.`);
    this.saveClan(c);
    this.log(c, `${p.name} melhorou ${n} torre${n === 1 ? '' : 's'} da ${FORTS[key].name} por ${money(gold, pearls)}.`);
    this.refresh(c);
    this.hooks.broadcast(this.listMsg());
  }

  // ---------- imposto ----------
  private taxMax(c: Clan) { return taxCap(FORT_KEYS.filter((k) => this.forts.get(k)?.clanId === c.id).length); }
  /** O líder define o imposto (0 até o teto). */
  setTax(p: PlayerShip, rate: unknown) {
    const c = this.clanOf(p.accountId);
    if (!c) return;
    if (c.members.get(p.accountId)!.rank !== 'lider') return this.bad(p, 'Só o líder define o imposto.');
    const max = this.taxMax(c), r = Math.floor(Number(rate));
    if (!Number.isFinite(r) || r < 0 || r > max) return this.bad(p, `O imposto vai de 0 a ${max}% (${TAX.base}% mais 1 por ilha do clã).`);
    if (r === c.tax) return;
    c.tax = r;
    this.saveClan(c);
    this.log(c, `${p.name} mudou o imposto para ${r}%.`);
    this.tell(c, `Imposto do clã: ${r}% do ouro de caça vai para o cofre.`, 'good');
    this.refresh(c);
  }
  /** Parte do ouro de caça que vai ao cofre (o mundo desconta do capitão). */
  taxOf = (accountId: number, gold: number): number => {
    const c = this.clanOf(accountId);
    if (!c) return 0;
    const rate = Math.min(c.tax, this.taxMax(c));
    if (rate <= 0 || gold <= 0) return 0;
    const t = Math.min(Math.floor(gold * rate / 100), CLAN.maxGold - c.gold);
    if (t <= 0) return 0;
    c.gold += t; c.dirty = true;
    this.contrib(accountId, c, t, 0, false);
    return t;
  };

  // ---------- frota mercenária ----------
  hireMercs(p: PlayerShip) {
    const c = this.officerClan(p, 'Só líder e oficiais contratam mercenários.');
    if (!c) return;
    const lvl = clanLevel(c.xp), now = this.now(), wait = this.mercAt.get(c.id) ?? 0;
    if (lvl < MERC.clanLevel) return this.bad(p, `Mercenários só trabalham para clãs a partir do nível ${MERC.clanLevel}.`);
    if (wait > now) return this.bad(p, `A frota mercenária ainda está descansando: ${Math.ceil((wait - now) / 60000)} min.`);
    if (c.gold < MERC.gold || c.pearls < MERC.pearls) return this.bad(p, `O cofre não tem ${money(MERC.gold, MERC.pearls)}.`);
    if (!this.hooks.mercs?.(p, { tag: c.tag, color: c.color }, MERC.ships, MERC.minutes * 60)) return this.bad(p, 'Os mercenários só zarpam ao seu lado em mar aberto (fora dos mapas bônus).');
    c.gold -= MERC.gold; c.pearls -= MERC.pearls;
    this.mercAt.set(c.id, now + MERC.cooldown * 60_000);
    this.saveClan(c);
    this.log(c, `${p.name} contratou a frota mercenária por ${money(MERC.gold, MERC.pearls)}.`);
    this.good(p, `${MERC.ships} navios mercenários escoltam você por ${MERC.minutes} min e atiram no seu alvo.`);
    this.refresh(c);
  }

  /** Chamado uma vez por segundo: renda das ilhas, XP do clã e convites vencidos. */
  tick() {
    const now = this.now(), every = FORT.incomeEvery * 1000;
    this.payTolls();
    for (const c of this.clans.values()) if (c.dirty) { c.dirty = false; this.saveClan(c); this.refresh(c); }
    for (const [id, g] of this.contribQ) this.save(this.repo.addClanContrib(id, g, 0));
    this.contribQ.clear();
    for (const [k, v] of this.invites) if (v.until < now) this.invites.delete(k);
    for (const [k, v] of this.proposals) if (v.until < now) this.proposals.delete(k);
    for (const [key, f] of this.forts) {
      const c = f.clanId != null ? this.clans.get(f.clanId) : undefined;
      if (!c || now - f.paidAt < every) continue;
      const n = Math.floor((now - f.paidAt) / every), inc = FORTS[key].income;
      const g = Math.min(inc.gold * n, CLAN.maxGold - c.gold), pr = Math.min(inc.pearls * n, CLAN.maxPearls - c.pearls);
      const d = Math.min((inc.dobrao ?? 0) * n, CLAN.maxDobrao - c.dobrao), q = this.tollQ.get(key);
      c.gold += g; c.pearls += pr; c.dobrao += d; f.paidAt += n * every;
      this.saveClan(c);
      this.save(this.repo.setFort({ key, ...f }));
      this.log(c, `A ${FORTS[key].name} rendeu ${money(g, pr, d)} ao cofre.`);
      if (q && (q.paidGold || q.paidDobrao)) { this.log(c, `Pedágio da ${FORTS[key].name}: ${money(q.paidGold, 0, q.paidDobrao)}.`); q.paidGold = q.paidDobrao = 0; }
      this.refresh(c);
    }
  }

  // ---------- auxiliares ----------
  private officerClan(p: PlayerShip, why = 'Só líder e oficiais podem fazer isso.') {
    const c = this.clanOf(p.accountId);
    if (!c) { this.bad(p, 'Você não está em um clã.'); return undefined; }
    if (!isOfficer(c.members.get(p.accountId)!.rank)) { this.bad(p, why); return undefined; }
    return c;
  }
  private dropMember(c: Clan, accountId: number) {
    c.members.delete(accountId);
    this.byAccount.delete(accountId);
    this.save(this.repo.removeClanMember(accountId));
    const s = this.hooks.online(accountId);
    if (s) { this.setShipClan(s, null); this.hooks.send(s, { type: 'clan', clan: null }); }
  }
  private setShipClan(p: PlayerShip, c: Clan | null) {
    p.clanId = c?.id ?? null; p.clanTag = c?.tag ?? null;
    this.hooks.restat?.(p);
    this.hooks.changed(p);
  }
  private log(c: Clan, text: string) {
    const at = this.now();
    c.log.unshift({ at, text });
    c.log.length = Math.min(c.log.length, CLAN.logKeep);
    this.save(this.repo.addClanLog(c.id, at, text, CLAN.logKeep));
  }
  /** Manda o clã atualizado a cada membro online (menos `except`, que acabou de sair do jogo). */
  private refresh(c: Clan, except?: number) {
    for (const id of c.members.keys()) {
      if (id === except) continue;
      const s = this.hooks.online(id);
      if (s) this.hooks.send(s, { type: 'clan', clan: this.snap(id) });
    }
  }
  /** Aviso para os membros online (só oficiais, se `officers`). */
  private tell(c: Clan, text: string, kind?: 'bad' | 'good', officers = false) {
    for (const [id, m] of c.members) {
      if (officers && !isOfficer(m.rank)) continue;
      const s = this.hooks.online(id);
      if (s) this.hooks.send(s, { type: 'notice', text, ...(kind ? { kind } : {}) });
    }
  }
  private bad(p: PlayerShip, text: string) { this.hooks.send(p, { type: 'notice', text, kind: 'bad' }); }
  private good(p: PlayerShip, text: string) { this.hooks.send(p, { type: 'notice', text, kind: 'good' }); }
  /** Grava o clã (e o capitão junto); se falhar, o tick tenta o clã de novo. */
  /** `p`: grava o capitão junto, com o que ele tiver na hora de gravar. */
  private saveClan(c: Clan, p?: PlayerShip) {
    const write = () => this.repo.saveClan(c, p && this.hooks.progress(p));
    (p && this.hooks.order ? this.hooks.order(p.accountId, write) : write()).catch((e) => { console.error('[clã]', e); if (this.clans.get(c.id) === c) c.dirty = true; });
  }
  private save(op: Promise<unknown>) { op.catch((e) => console.error('[clã]', e)); }

  /** Membros online do clã do capitão (chat do clã). */
  onlineMembers(p: PlayerShip): PlayerShip[] {
    const c = this.clanOf(p.accountId);
    return c ? [...c.members.keys()].map((id) => this.hooks.online(id)).filter((s): s is PlayerShip => !!s) : [];
  }
}

const CLAN_RANK_ORDER: Record<ClanRank, number> = { lider: 0, oficial: 1, membro: 2 };
const intOf = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
const money = (g: number, p: number, d = 0) => [g > 0 ? `${fmt(g)} de ouro` : '', p > 0 ? `${p} pérola${p === 1 ? '' : 's'}` : '', d > 0 ? `${d} ${d === 1 ? 'dobrão' : 'dobrões'}` : ''].filter(Boolean).join(' e ');
