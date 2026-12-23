// Ilustrações próprias da coluna esquerda das janelas: o quadro de avisos do cais, a taverna e o leme.
// Desenho em SVG com poucas peças, no mesmo traço dos retratos (retratos.ts).
export type Cena = 'quadro' | 'taverna' | 'leme';
const L = 'stroke="#1a100a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
const lantern = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="20" r="52" fill="url(#cg)"/><path d="M0-30V2" ${L}/><path d="M-9 4h18l4 6v24l-4 6H-9l-4-6V10z" fill="#f1b24a" ${L}/><path d="M0 15c-5 6-6 9-6 12a6 6 0 0 0 12 0c0-3-1-6-6-12z" fill="#fff2c0"/><path d="M-11 4h22M-12 38h24M0 4v36" fill="none" ${L}/><path d="M-6 4q6-9 12 0" fill="#5b4327" ${L}/></g>`;
const paper = (x: number, y: number, w: number, h: number, r: number, art = '') => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0h${w}v${h - 6}l-7 6H0z" fill="#dcc896" ${L}/>${art}<circle cx="${w / 2}" cy="5" r="2.6" fill="#a23c26" ${L}/></g>`;
const lines = (w: number, y: number, n: number) => Array.from({ length: n }, (_, i) => `<path d="M6 ${y + i * 6}h${w - 12 - (i % 3) * 5}" stroke="#7a6238" stroke-width="1.5"/>`).join('');
const sea = (y: number) => `<path d="M0 ${y}h180V440H0z" fill="#23474a"/>${[0, 1, 2, 3].map((i) => `<path d="M0 ${y + 10 + i * 15}q15-6 30 0t30 0 30 0 30 0 30 0 30 0" fill="none" stroke="#7fa39a" stroke-opacity="${0.5 - i * 0.1}" stroke-width="1.5"/>`).join('')}`;
const sky = (a: string, b: string) => `<defs><linearGradient id="cs" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="cg"><stop stop-color="#ffd27a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient></defs><path d="M0 0h180v440H0z" fill="url(#cs)"/>`;

const ART: Record<Cena, () => string> = {
  // aviso no cais, ao cair da noite
  quadro: () => `${sky('#1c2a38', '#a9683c')}<g fill="#f0dfb4"><circle cx="24" cy="30" r="1.2"/><circle cx="150" cy="22" r="1.4"/><circle cx="120" cy="58" r="1"/><circle cx="60" cy="18" r="1"/></g>
    ${sea(290)}<path d="M118 290l6-26h7l6 26z" fill="#33281d" ${L}/><path d="M122 264h11v-9h-11z" fill="#ffd98a" ${L}/><path d="M127 259L60 246v18z" fill="#ffd98a" opacity=".22"/>
    <path d="M22 90h12v350H22zM146 90h12v350h-12z" fill="#5a3f26" ${L}/><path d="M12 110h156v196H12z" fill="#7a5534" ${L}/><path d="M12 143h156M12 176h156M12 209h156M12 242h156M12 275h156" stroke="#4a3220" stroke-width="1.5"/>
    <path d="M4 110L90 76l86 34v-13L90 62 4 97z" fill="#6b2f20" ${L}/>
    ${paper(24, 124, 58, 76, -4, `<circle cx="29" cy="28" r="11" fill="none" stroke="#7a3a22" stroke-width="2"/><path d="M29 14v28M15 28h28" stroke="#7a3a22" stroke-width="1.5"/>${lines(58, 50, 3)}`)}
    ${paper(96, 120, 56, 62, 3, `<path d="M10 34q9-16 18-6t18-8" fill="none" stroke="#2f5a58" stroke-width="3"/><circle cx="46" cy="19" r="2" fill="#2f5a58"/>${lines(56, 44, 2)}`)}
    ${paper(30, 214, 50, 72, 3, lines(50, 16, 8))}${paper(94, 196, 60, 94, -2, `<path d="M12 40l18-24 18 24z" fill="#b9a06a" stroke="#7a6238" stroke-width="1.5"/><path d="M10 42h40l-6 10H16z" fill="#7a5534"/>${lines(60, 62, 4)}`)}
    <path d="M0 380h180v60H0z" fill="#4a3220" ${L}/><path d="M0 398h180M0 418h180M40 380v18M110 398v20M70 418v22" stroke="#2a1b10" stroke-width="1.5"/>
    <path d="M52 380c-4-20-2-34 0-40h30c4 14 4 28 0 40z" fill="#6d4a2b" ${L}/><path d="M50 351h34M50 369h34" stroke="#c9a45c" stroke-width="2.5"/>${lantern(90, 60, 0.8)}`,
  // balcão, prateleira e janela para o porto
  taverna: () => `${sky('#3a2616', '#241608')}<path d="M0 44h180M0 88h180M0 132h180M0 176h180M0 220h180M0 264h180" stroke="#1c1108" stroke-width="2"/>
    <circle cx="90" cy="112" r="50" fill="#5a3f26" ${L}/><clipPath id="cw"><circle cx="90" cy="112" r="40"/></clipPath><g clip-path="url(#cw)"><path d="M40 60h100v110H40z" fill="#22384a"/><circle cx="106" cy="92" r="11" fill="#f3e2b0"/><path d="M40 122h100v40H40z" fill="#2b5352"/><path d="M62 126h34l-6 9H68z" fill="#1d130b"/><path d="M78 126V98M78 100l15 20H78zM76 104L66 120h10z" fill="#d9c79c" stroke="#1d130b"/><path d="M98 130h18M94 138h26" stroke="#f3e2b0" stroke-opacity=".6" stroke-width="2"/></g><circle cx="90" cy="112" r="40" fill="none" ${L}/><path d="M90 72v80M50 112h80" stroke="#5a3f26" stroke-width="4"/>
    <path d="M8 216h164v9H8z" fill="#7a5534" ${L}/>
    ${[[20, '#4f6a3e'], [46, '#7a3324'], [72, '#3c5a6b'], [128, '#8a6a2c'], [152, '#4f6a3e']].map(([x, c]) => `<path d="M${Number(x) - 7} 216v-24q0-7 4-9v-11h6v11q4 2 4 9v24z" fill="${c}" ${L}/><path d="M${Number(x) - 7} 197h14v10h-14z" fill="#dcc896"/>`).join('')}
    <ellipse cx="101" cy="206" rx="12" ry="10" fill="#c9b28a" ${L}/><path d="M96 201h10M96 206h10" stroke="#7a6238"/>
    <path d="M0 330h180v110H0z" fill="#5a3b22" ${L}/><path d="M-4 318h188v16H-4z" fill="#8a6238" ${L}/><path d="M36 334v106M90 334v106M144 334v106" stroke="#2a1b10" stroke-width="2"/>
    <path d="M22 318v-34h28v34zM50 290h8q6 0 6 7v6q0 7-6 7h-8" fill="#9a7146" ${L}/><path d="M22 293h28M22 310h28" stroke="#3a2817" stroke-width="2.5"/><path d="M20 286q0-9 8-8 4-7 10-2 10-3 12 6 4 5-3 7H24q-5 0-4-3z" fill="#f2e6c6" ${L}/>
    <path d="M100 318v-30h25v30zM125 294h7q5 0 5 6v4q0 7-5 7h-7" fill="#9a7146" ${L}/><path d="M100 296h25M100 310h25" stroke="#3a2817" stroke-width="2.5"/><path d="M98 290q1-8 8-7 5-5 10-1 9-1 10 6 2 4-3 5h-22q-3 0-3-3z" fill="#f2e6c6" ${L}/>
    <path d="M70 318l14-9 7 9zM78 311l16-22 3 2-13 23" fill="#c8ccc6" ${L}/>
    <circle cx="64" cy="388" r="34" fill="#7a5534" ${L}/><circle cx="64" cy="388" r="26" fill="#94693f" ${L}/><path d="M54 363v50M64 362v52M74 363v50" stroke="#4a3220" stroke-width="1.5"/><circle cx="64" cy="396" r="4" fill="#2a1b10"/>${lantern(28, 46, 0.72)}${lantern(152, 46, 0.72)}`,
  // roda do leme sob as estrelas
  leme: () => `${sky('#0f1c2c', '#2f5a5c')}<g fill="#f3e6c0">${[[22, 40, 1.6], [48, 84, 1.3], [84, 58, 2], [118, 92, 1.5], [152, 48, 1.8], [140, 130, 1.2], [30, 130, 1.1], [100, 24, 1.1], [66, 142, 1.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <path d="M22 40l26 44 36-26 34 34 34-44M48 84l18 58" fill="none" stroke="#cfe0d8" stroke-opacity=".45" stroke-dasharray="2 4"/>
    ${sea(226)}<path d="M0 226h180" stroke="#cfe0d8" stroke-opacity=".5"/>
    <path d="M78 300h24l10 140H68z" fill="#5a3f26" ${L}/>
    <g transform="translate(90 292)">${Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45})"><path d="M-3-14h6v-58h-6z" fill="#9a7146" ${L}/><path d="M-4-72c-2-8-2-16 4-20 6 4 6 12 4 20z" fill="#b98a55" ${L}/></g>`).join('')}
      <circle r="56" fill="none" stroke="#1a100a" stroke-width="15"/><circle r="56" fill="none" stroke="#8a6238" stroke-width="12"/><circle r="56" fill="none" stroke="#cfae72" stroke-width="2"/><circle r="17" fill="#8a6238" ${L}/><circle r="9" fill="#cfae72" ${L}/><path d="M0-6l1.800 4.200 4.200 1.800-4.200 1.800L0 6l-1.800-4.200L-6 0l4.200-1.800z" fill="#5a3f26"/></g>
    <path d="M0 404h180v36H0z" fill="#4a3220" ${L}/><path d="M0 420h180M50 404v16M126 420v20" stroke="#2a1b10" stroke-width="1.5"/>${lantern(150, 176, 0.6)}`,
};
/** Ilustração pronta para pôr na coluna; ela preenche a altura que sobrar. Os ids dos degradês levam o nome da cena:
 * repetidos, valeria o da primeira janela, que pode estar escondida. */
export const cena = (k: Cena) => `<svg class="cena" viewBox="0 0 180 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[k]().replace(/(id="|url\(#)c([sgw])/g, `$1${k}-$2`)}</svg>`;
