// O capitão fora do convés: retratos, troca de nome, categorias do equipamento e encaixes extras.
import { EXT_SLOTS, type GearState } from './gear.ts';
import { MODULE_SLOTS, type ModuleState } from './progression.ts';
import type { ShipModelKey } from './constants.ts';
import { CANNON_SLOTS_EXTRA, cannonSlotCost } from './canhoes.ts';

// ---------- retratos ----------
export const AVATARS = {
  capita: 'Capitã de tricórnio', barba: 'Barba-ruiva', tapaolho: 'Tapa-olho', contramestre: 'Contramestre',
  corsaria: 'Corsária', veterano: 'Velho lobo do mar', grumete: 'Grumete', navegadora: 'Navegadora',
} as const;
export type AvatarKey = keyof typeof AVATARS;
export const AVATAR_KEYS = Object.keys(AVATARS) as AvatarKey[];
export const isAvatarKey = (k: unknown): k is AvatarKey => typeof k === 'string' && Object.hasOwn(AVATARS, k);

/** O nome também é o de entrada: trocar tem espera, para ninguém se esconder atrás de nomes novos. */
export const RENAME_WAIT = 30 * 86_400_000;

// ---------- equipamento naval ----------
/** Categorias da janela do navio. `loadout`: entram no equipar tudo, tirar tudo e limpar. */
export type EquipCat = 'canhoes' | 'extensoes' | 'modulos' | 'conves' | 'gemas' | 'mascote';
export const EQUIP_CATS: Record<EquipCat, { name: string; loadout: boolean }> = {
  canhoes: { name: 'Canhões', loadout: true },
  extensoes: { name: 'Extensões', loadout: true },
  modulos: { name: 'Módulos', loadout: true },
  conves: { name: 'Peças de convés', loadout: true },
  gemas: { name: 'Gemas do design', loadout: true },
  mascote: { name: 'Mascote', loadout: true },
};
export const EQUIP_KEYS = Object.keys(EQUIP_CATS) as EquipCat[];
export const isEquipCat = (k: unknown): k is EquipCat => typeof k === 'string' && Object.hasOwn(EQUIP_CATS, k);

// ---------- encaixes extras ----------
export interface SlotPrice { gold: number; pearls: number }
const gold = (n: number): SlotPrice => ({ gold: n, pearls: 0 }), pearls = (n: number): SlotPrice => ({ gold: 0, pearls: n });
export type SlotKind = 'gun' | 'ext' | 'mod';
/** Comprados uma vez, valem em qualquer navio da frota. cost[n] = preço do encaixe n+1. */
export const EXTRA_SLOTS: Record<SlotKind, { name: string; cost: SlotPrice[] }> = {
  gun: { name: 'Slot de canhão', cost: Array.from({ length: CANNON_SLOTS_EXTRA }, (_, i) => cannonSlotCost(i + 1)) },
  ext: { name: 'Encaixe de extensão', cost: [150_000, 400_000, 1_000_000].map(gold) },
  mod: { name: 'Encaixe de módulo', cost: [6000, 15_000].map(pearls) },
};
/** Preço de comprar mais `n` encaixes, já tendo `have`. */
export const extraSlotCost = (k: SlotKind, have: number, n: number): SlotPrice =>
  EXTRA_SLOTS[k].cost.slice(have, have + n).reduce((a, b) => ({ gold: a.gold + b.gold, pearls: a.pearls + b.pearls }), { gold: 0, pearls: 0 });
export const extSlots = (g: GearState, ship: ShipModelKey) => EXT_SLOTS[ship] + (g.ext.x ?? 0);
export const modSlots = (m: ModuleState, ship: ShipModelKey) => MODULE_SLOTS[ship] + (m.x ?? 0);
