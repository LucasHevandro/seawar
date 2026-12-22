// Quem é celular (sem nada do navegador aqui, para os testes poderem usar).
export interface Device { ua: string; mobile?: boolean; coarse: boolean; hover: boolean; shortSide: number }

/** Celular pelo navegador ou, com "versão para computador" ligada, pela tela pequena só de toque. */
export const isPhone = (d: Device) => !!d.mobile || /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(d.ua) || (d.coarse && !d.hover && d.shortSide < 600);
