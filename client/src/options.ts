// Janela de opções em abas: gráficos, interface, atalhos e preferências.
import { resetLayout } from './layout.ts';
import { HUD_SCALE, KEY_ACTIONS, KEY_ACTION_KEYS, QUALITY, ZOOM, keyLabel, normKey, qualityOf, resetKeys, saveSettings, settings, type KeyAction, type Quality } from './settings.ts';
import { setZoom } from './state.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
type Tab = 'graficos' | 'interface' | 'atalhos' | 'preferencias';
let tab: Tab = 'graficos';
/** ação esperando uma tecla nova (null = nenhuma) */
let capturing: KeyAction | null = null;
export const isCapturingKey = () => capturing != null;

const check = (group: 'gfx' | 'ui' | 'prefs', key: string, label: string, hint = '') => {
  const v = (settings[group] as Record<string, unknown>)[key];
  return `<label class="opt"><input type="checkbox" data-set="${group}.${key}" ${v ? 'checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
};

/** arrastando um controle deslizante: não redesenha a aba (perderia o arraste) */
let sliding = false;
export function renderOptions() {
  if ($('win-opcoes').hidden || sliding) return;
  const tabs: [Tab, string][] = [['graficos', 'Gráficos'], ['interface', 'Interface'], ['atalhos', 'Atalhos'], ['preferencias', 'Preferências']];
  let body = '';
  if (tab === 'graficos') body = `
    <p class="shop-note">Desligue efeitos para ganhar desempenho em batalhas grandes.</p>
    <div class="opt-quality">Qualidade geral ${(['baixa', 'media', 'alta'] as Quality[]).map((q) =>
      `<button class="shop-btn${qualityOf() === q ? ' on' : ''}" data-quality="${q}">${q === 'baixa' ? 'Baixa' : q === 'media' ? 'Média' : 'Alta'}</button>`).join('')}
      ${qualityOf() ? '' : '<small>personalizada</small>'}</div>
    ${check('gfx', 'water', 'Água animada', 'ondas, reflexos e movimento do mar')}
    ${check('gfx', 'shots', 'Disparos e explosões', 'clarão e fumaça dos canhões, estilhaços dos impactos e das minas')}
    ${check('gfx', 'particles', 'Partículas', 'espuma, rastro dos navios, fumaça de avaria, auras')}
    ${check('gfx', 'weather', 'Clima', 'névoa, cinzas e tempestade de cada mar')}
    ${check('gfx', 'glints', 'Brilhos', 'reflexos do sol e brilho dos coletáveis')}
    ${check('gfx', 'shake', 'Tremor da câmera', 'ao levar tiros e com explosões')}`;
  if (tab === 'interface') body = `
    ${check('ui', 'names', 'Nomes sobre os navios')}
    ${check('ui', 'tags', 'Siglas de clã', 'verde para aliados, vermelha para guerra, branca para neutros')}
    ${check('ui', 'titles', 'Títulos dos capitães')}
    ${check('ui', 'myBar', 'Barras do seu navio')}
    ${check('ui', 'bars', 'Barras dos outros', 'casco e Couraça')}
    ${check('ui', 'numbers', 'Números de dano', 'dano, Couraça, reparo, erros e esquivas')}
    <label class="opt range"><span>Tamanho do HUD <b>${Math.round(settings.ui.scale * 100)}%</b></span>
      <input type="range" data-range="ui.scale" min="${HUD_SCALE.min}" max="${HUD_SCALE.max}" step="0.05" value="${settings.ui.scale}"></label>
    ${check('ui', 'bar2', 'Segunda barra de atalhos', 'com os conjuntos de munição, canhão e passivos')}
    ${check('ui', 'locked', 'Travar o HUD', 'solte para arrastar e recolher os painéis pela alça ⠿')}
    <button class="shop-btn" data-act="resetLayout">Voltar os painéis ao lugar original</button>`;
  if (tab === 'atalhos') body = `
    <p class="shop-note">Clique numa tecla e aperte a nova. Esc cancela. Se a tecla já estava em uso, a outra ação fica sem tecla.</p>
    <div class="keys">${KEY_ACTION_KEYS.map((a) => `<div class="key-row"><span>${KEY_ACTIONS[a]}</span>
      <button class="keycap${capturing === a ? ' wait' : ''}" data-key="${a}">${capturing === a ? 'aperte…' : settings.keys[a] ? keyLabel(settings.keys[a]) : '—'}</button></div>`).join('')}</div>
    <button class="shop-btn" data-act="resetKeys">Voltar as teclas de fábrica</button>
    <p class="shop-note">Também: clique no mar para navegar, no inimigo para mirar, Enter abre o chat, Esc fecha janelas e solta o alvo, roda do mouse dá zoom.</p>`;
  if (tab === 'preferencias') body = `
    ${check('prefs', 'confirmPearls', 'Confirmar gastos de pérolas', 'pergunta antes de gastar pérolas na loja e na oficina')}
    ${check('prefs', 'autoCenter', 'Câmera volta ao navio ao navegar', 'depois de olhar outro ponto pela carta náutica')}
    ${check('prefs', 'combatLog', 'Log de combate no chat', 'aba Combate: danos, esquivas, afundamentos e saques')}
    ${check('prefs', 'alertAttack', 'Aviso de ataque', 'borda vermelha e aviso quando o navio começa a levar tiros')}
    ${check('prefs', 'alertMention', 'Aviso de menção no chat', 'destaca a mensagem quando alguém escreve o seu nome')}
    <label class="opt range"><span>Zoom da câmera <b>${Math.round(settings.prefs.zoom * 100)}%</b></span>
      <input type="range" data-range="prefs.zoom" min="${ZOOM.min}" max="${ZOOM.max}" step="0.05" value="${settings.prefs.zoom}"></label>
    <p class="shop-note">Som: ainda não há efeitos sonoros nem música; os controles de áudio entram junto com eles.</p>`;
  $('optionsBody').innerHTML = `<div class="cl-tabs">${tabs.map(([k, n]) => `<button data-otab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="opts">${body}</div>`;
}

export function initOptions() {
  const body = $('optionsBody');
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.otab) { tab = b.dataset.otab as Tab; capturing = null; renderOptions(); return; }
    if (b.dataset.key) { capturing = b.dataset.key as KeyAction; renderOptions(); return; }
    if (b.dataset.act === 'resetKeys') { resetKeys(); renderOptions(); }
    if (b.dataset.quality) { Object.assign(settings.gfx, QUALITY[b.dataset.quality as Quality]); saveSettings(); }
    if (b.dataset.act === 'resetLayout') resetLayout();
  });
  body.addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement, path = i.dataset.set;
    if (!path) return;
    const [g, k] = path.split('.') as ['gfx' | 'ui' | 'prefs', string];
    (settings[g] as Record<string, unknown>)[k] = i.checked;
    saveSettings();
  });
  body.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement, path = i.dataset.range;
    if (!path) return;
    const v = Number(i.value);
    sliding = true;
    if (path === 'prefs.zoom') setZoom(v); else settings.ui.scale = v;
    saveSettings();
    const label = i.closest('label')?.querySelector('b');
    if (label) label.textContent = `${Math.round(v * 100)}%`;
    sliding = false;
  });
  // captura da tecla nova (antes de qualquer outro atalho)
  addEventListener('keydown', (e) => {
    if (!capturing) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key !== 'Escape') {
      const k = normKey(e.key);
      for (const a of KEY_ACTION_KEYS) if (settings.keys[a] === k) settings.keys[a] = '';
      settings.keys[capturing] = k;
      saveSettings();
    }
    capturing = null;
    renderOptions();
  }, { capture: true });
}
