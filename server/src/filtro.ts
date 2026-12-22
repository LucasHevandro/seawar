// Filtro de palavras do chat e dos nomes. Compara palavra por palavra, já sem acentos,
// letras repetidas e trocas como 0 por o, para não censurar pedaços de palavras comuns.
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };
const plain = (w: string) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[013457@$!]/g, (c) => LEET[c]!).replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');

const WORDS = new Set([
  'arrombado', 'arrombada', 'bicha', 'boiola', 'boquete', 'buceta', 'cacete', 'caralho', 'corno', 'crioulo', 'cuzao', 'desgracado', 'fdp', 'foda', 'foder', 'fodase', 'macaco', 'merda', 'piranha', 'porra', 'puta', 'puto',
  'putaria', 'retardado', 'retardada', 'sapatao', 'traveco', 'vagabunda', 'vadia', 'viado', 'xoxota',
  'asshole', 'bastard', 'bitch', 'cock', 'cunt', 'dick', 'fag', 'faggot', 'fuck', 'fucker', 'fucking', 'kike', 'nazi', 'nigga', 'nigger', 'pussy', 'rape', 'retard', 'shit', 'slut', 'whore',
].map(plain));
/** ofensas graves: em nomes, valem até no meio da palavra */
const NAME_PARTS = ['nigger', 'nigga', 'faggot', 'hitler', 'nazi', 'buceta', 'caralho', 'fuck', 'arrombad', 'estupr'].map(plain);
/** nomes que se passariam pela equipe */
const RESERVED = /^(admin|administrador|moderador|moderator|mod|gm|suporte|support|sistema|system|seawar|staff|equipe)\d*$/i;

export const cleanChat = (text: string) => text.replace(/\S+/g, (w) => (WORDS.has(plain(w)) ? '*'.repeat(Math.min(w.length, 8)) : w));
/** Motivo para recusar um nome novo, ou null. */
export function nameProblem(name: string): string | null {
  if (RESERVED.test(name.replace(/_/g, ''))) return 'Esse nome é reservado. Escolha outro.';
  const p = plain(name);
  if (NAME_PARTS.some((b) => p.includes(b)) || name.split('_').some((w) => WORDS.has(plain(w)))) return 'Escolha um nome sem ofensas.';
  return null;
}
