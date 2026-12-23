// Retratos dos capitães: desenho próprio, montado com poucas peças (chapéu, cabelo, barba, casaco).
import { AVATARS, CAPTAINS, type AvatarKey, type CaptainKey } from '@seawar/shared';

interface Face { skin: string; hair: string; coat: string; bg: string; hat: 'tricorne' | 'lenco' | 'gorro' | 'bone' | 'nenhum'; beard?: 'cheia' | 'cavanhaque' | 'bigode'; long?: true; patch?: true; ring?: true; scar?: true }
const FACES: Record<AvatarKey, Face> = {
  capita: { skin: '#c98f66', hair: '#2a1a12', coat: '#5a2430', bg: '#6d5a3c', hat: 'tricorne', long: true, ring: true },
  barba: { skin: '#e0ae86', hair: '#a2482a', coat: '#2f4650', bg: '#4a5a52', hat: 'tricorne', beard: 'cheia' },
  tapaolho: { skin: '#b57d55', hair: '#1c1510', coat: '#3b3026', bg: '#7a4a30', hat: 'lenco', beard: 'cavanhaque', patch: true, ring: true },
  contramestre: { skin: '#7a4c32', hair: '#17110d', coat: '#46583a', bg: '#8a7448', hat: 'gorro', beard: 'bigode' },
  corsaria: { skin: '#8f5d3e', hair: '#3a2015', coat: '#35466a', bg: '#4b4a5e', hat: 'lenco', long: true, scar: true, ring: true },
  veterano: { skin: '#d9a884', hair: '#d8d2c4', coat: '#2b3742', bg: '#55606a', hat: 'bone', beard: 'cheia', scar: true },
  grumete: { skin: '#e3b792', hair: '#8a5a2c', coat: '#6b5a3a', bg: '#5c7570', hat: 'gorro' },
  navegadora: { skin: '#dba57f', hair: '#6a3a20', coat: '#2f5a58', bg: '#826a4a', hat: 'nenhum', long: true },
};
const line = 'stroke="#1a100a" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"';

/** Oficiais que se contratam na Taverna. */
const OFFICERS: Record<CaptainKey, Face> = {
  iara: { skin: '#9a623f', hair: '#17110d', coat: '#4a5f3a', bg: '#3f5a50', hat: 'lenco', long: true, ring: true },
  bento: { skin: '#e2b48c', hair: '#6b6258', coat: '#5a2f22', bg: '#6a5238', hat: 'bone', beard: 'cheia' },
  zuma: { skin: '#5f3a26', hair: '#120d0a', coat: '#2f5f70', bg: '#8a6a40', hat: 'gorro', beard: 'cavanhaque', ring: true },
  otavio: { skin: '#d3a27a', hair: '#8f8674', coat: '#3a3350', bg: '#5a4a58', hat: 'tricorne', beard: 'bigode' },
};
export const officer = (k: CaptainKey) => draw(OFFICERS[k], CAPTAINS[k].name);
/** Retrato em SVG (quadrado; quem usa define o tamanho). */
export const portrait = (k: AvatarKey = 'tapaolho') => draw(FACES[k], AVATARS[k]);
function draw(f: Face, label: string): string {
  const h = `fill="${f.hair}" ${line}`;
  const hat = f.hat === 'tricorne' ? `<path d="M8 27C14 12 24 9 32 9s18 3 24 18c-8-5-15-7-24-7S16 22 8 27z" fill="#2c2219" ${line}/><path d="M11 25c6-4 13-6.500 21-6.500S47 21 53 25" fill="none" stroke="#c9a45c" stroke-width="1.800"/><circle cx="32" cy="15" r="2.200" fill="#c9a45c"/>`
    : f.hat === 'lenco' ? `<path d="M17 27c0-11 7-16 15-16s15 5 15 16c-9-4-21-4-30 0z" fill="#8a2f22" ${line}/><path d="M46 24l9 3-4 3 3 6-8-7z" fill="#8a2f22" ${line}/><g fill="#e6d3a8"><circle cx="25" cy="19" r="1.200"/><circle cx="33" cy="16" r="1.200"/><circle cx="40" cy="20" r="1.200"/></g>`
    : f.hat === 'gorro' ? `<path d="M17 26c0-11 7-15 15-15s15 4 15 15z" fill="#4a5f6b" ${line}/><rect x="15" y="23" width="34" height="5.500" rx="2" fill="#35464f" ${line}/>`
    : f.hat === 'bone' ? `<path d="M15 23c2-9 9-12 17-12s15 3 17 12z" fill="#e2d9c4" ${line}/><path d="M14 23h36l-3 5c-9-3-21-3-30 0z" fill="#1f2a33" ${line}/><circle cx="32" cy="18.500" r="2" fill="#b8955a"/>`
    : `<path d="M17 29c-1-13 6-18 15-18s16 5 15 18c-4-8-9-10-15-10s-11 2-15 10z" ${h}/>`;
  const beard = f.beard === 'cheia' ? `<path d="M18.500 34c1 14 7 19 13.500 19s12.500-5 13.500-19c-3 6-6 7-8 6.500-3-1.500-8-1.500-11 0-2 .5-5-.5-8-6.500z" ${h}/><path d="M28 45q4 2 8 0" fill="none" stroke="#5a2a1c" stroke-width="1.600"/>`
    : f.beard === 'cavanhaque' ? `<path d="M27 42.500h10l-2 8h-6z" ${h}/><path d="M25.500 41q6.500-3 13 0" fill="none" stroke="${f.hair}" stroke-width="2"/>`
    : f.beard === 'bigode' ? `<path d="M32 40c-3-2-8-1-9 3 4 0 7 0 9-1.500 2 1.500 5 1.500 9 1.500-1-4-6-5-9-3z" ${h}/>` : `<path d="M28 44q4 2.500 8 0" fill="none" stroke="#6a2e20" stroke-width="1.500" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 64 64" class="retrato" role="img" aria-label="${label}"><rect width="64" height="64" fill="${f.bg}"/><path d="M0 64V44q32-12 64 0v20z" fill="#0002"/>
    ${f.long ? `<path d="M16 26c-4 12-3 22-1 30h34c2-8 3-18-1-30z" ${h}/>` : ''}
    <path d="M6 64c1-11 11-15 26-15s25 4 26 15z" fill="${f.coat}" ${line}/><path d="M25 49l7 9 7-9" fill="#e4d8bd" ${line}/><path d="M22 50l-3 14M42 50l3 14" stroke="#c9a45c" stroke-width="1.600"/>
    <path d="M27 44h10v7l-5 4-5-4z" fill="${f.skin}" ${line}/><path d="M18 27c0 15 6 23 14 23s14-8 14-23c0-8-6-11-14-11s-14 3-14 11z" fill="${f.skin}" ${line}/>
    <g fill="#1a100a"><circle cx="26" cy="33" r="1.700"/><circle cx="38" cy="33" r="1.700"/></g><path d="M22.500 29.500q3.500-2 6.500-.3M35 29.200q3-1.700 6.500.3" fill="none" stroke="${f.hair}" stroke-width="1.700"/><path d="M32 33l-1.500 5h3" fill="none" stroke="#0005" stroke-width="1.300"/>
    ${beard}${f.scar ? '<path d="M41 35l2 6" stroke="#8a4a38" stroke-width="1.300"/>' : ''}${f.patch ? `<path d="M17 28l30 4" stroke="#1a100a" stroke-width="1.600"/><path d="M33.500 29.500h9l-1 6c-1.500 2.500-5.500 2.500-7 0z" fill="#1a100a"/>` : ''}
    ${hat}${f.ring ? '<circle cx="17.500" cy="38.500" r="2" fill="none" stroke="#e0bd6a" stroke-width="1.300"/>' : ''}</svg>`;
}
