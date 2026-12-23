// O capitão fora do convés: retratos, troca de nome, categorias do equipamento e encaixes extras.
import { EXT_SLOTS_EXTRA, extSlotCost } from './gear.ts';
import { MODULE_SLOTS, type ModuleState } from './progression.ts';
import type { ShipModelKey } from './constants.ts';
import { CANNON_SLOTS_EXTRA, cannonSlotCost } from './canhoes.ts';
import { addPrice, type Price } from './precos.ts';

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
export type SlotKind = 'gun' | 'ext' | 'mod';
/** Comprados uma vez, valem em qualquer navio da frota. cost[n] = preço do encaixe n+1. */
export const EXTRA_SLOTS: Record<SlotKind, { name: string; cost: Price[] }> = {
  gun: { name: 'Slot de canhão', cost: Array.from({ length: CANNON_SLOTS_EXTRA }, (_, i) => cannonSlotCost(i + 1)) },
  ext: { name: 'Encaixe de extensão', cost: Array.from({ length: EXT_SLOTS_EXTRA }, (_, i) => extSlotCost(i + 1)) },
  mod: { name: 'Encaixe de módulo', cost: [{ pearls: 6000 }, { pearls: 15_000 }] },
};
/** Preço de comprar mais `n` encaixes, já tendo `have`. */
export const extraSlotCost = (k: SlotKind, have: number, n: number): Price =>
  EXTRA_SLOTS[k].cost.slice(have, have + n).reduce(addPrice, {});
export const modSlots = (m: ModuleState, ship: ShipModelKey) => MODULE_SLOTS[ship] + (m.x ?? 0);
