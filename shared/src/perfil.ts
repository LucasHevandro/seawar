// O capitão fora do convés: retratos, troca de nome, categorias do equipamento e encaixes extras.
import { EXT_SLOTS, type GearState } from './gear.ts';
import { MODULE_SLOTS, type ModuleState } from './progression.ts';
import type { ShipModelKey } from './constants.ts';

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
  canhoes: { name: 'Canhões', loadout: false },
  extensoes: { name: 'Extensões', loadout: true },
  modulos: { name: 'Módulos', loadout: true },
  conves: { name: 'Peças de convés', loadout: true },
  gemas: { name: 'Gemas do design', loadout: true },
  mascote: { name: 'Mascote', loadout: true },
};
export const EQUIP_KEYS = Object.keys(EQUIP_CATS) as EquipCat[];
export const isEquipCat = (k: unknown): k is EquipCat => typeof k === 'string' && Object.hasOwn(EQUIP_CATS, k);

// ---------- encaixes extras ----------
/** Comprados uma vez, valem em qualquer navio da frota. cost[n] = preço do encaixe n+1. */
export const EXTRA_SLOTS = {
  ext: { name: 'Encaixe de extensão', pay: 'gold', cost: [15_000, 40_000, 100_000] },
  mod: { name: 'Encaixe de módulo', pay: 'pearls', cost: [60, 150] },
} as const;
/** Preço de comprar mais `n` encaixes, já tendo `have`. */
export const extraSlotCost = (k: keyof typeof EXTRA_SLOTS, have: number, n: number) =>
  EXTRA_SLOTS[k].cost.slice(have, have + n).reduce((a: number, b) => a + b, 0);
export const extSlots = (g: GearState, ship: ShipModelKey) => EXT_SLOTS[ship] + (g.ext.x ?? 0);
export const modSlots = (m: ModuleState, ship: ShipModelKey) => MODULE_SLOTS[ship] + (m.x ?? 0);
