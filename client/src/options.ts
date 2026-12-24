// Janela de opções em abas: gráficos, interface, atalhos e preferências.
import { accountAction, accountTab, clearAccountNote } from './account.ts';
import { resetLayout } from './layout.ts';
import { applyCamPreset, bindKey, CAM_KEYS, CAM_PRESETS, CAM_SPEED, HUD_SCALE, KEY_ACTIONS, KEY_ACTION_KEYS, QUALITY, ZOOM, keyLabel, normKey, qualityOf, resetKeys, saveSettings, settings, type KeyAction, type Quality } from './settings.ts';
import { setZoom } from './state.ts';
import { CHAT_SHOW_NAME, type ChatShowKey } from './settings.ts';
import { applyVolumes } from './audio.ts';
import { refilterChat } from './ui.ts';
import { applyLang, t } from './i18n.ts';
import { resumeTutor, tutorPaused } from './tutor.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
type Tab = 'conta' | 'jogo' | 'tela' | 'graficos' | 'audio' | 'chat' | 'atalhos';
let tab: Tab = 'jogo';
/** Escolhe a aba antes de abrir a janela. */
export const showOptions = (t: Tab) => { tab = t; };
/** Teclas agrupadas por assunto. */
const KEY_GROUPS: [string, (a: KeyAction) => boolean][] = [
  ['Combate', (a) => ['attack', 'target', 'untarget', 'repair', 'kit', 'board', 'cross'].includes(a)],
  ['Janelas', (a) => ['ship', 'skills', 'equip', 'workshop', 'tavern', 'shop', 'missions', 'world', 'career', 'league', 'clan'].includes(a)],
  ['Câmera', (a) => ['camUp', 'camLeft', 'camDown', 'camRight', 'camFree', 'center', 'zoomIn', 'zoomOut'].includes(a)],
  ['Tela e som', (a) => ['hud', 'mute'].includes(a)],
  ['Barra de atalhos', (a) => /^slot\d$|^slot10$/.test(a)],
  ['Segunda página e conjuntos', (a) => /^slot1[1-9]$|^slot20$|^set/.test(a)],
];
/** ação esperando uma tecla nova (null = nenhuma) */
let capturing: KeyAction | null = null;
export const isCapturingKey = () => capturing != null;

const check = (group: 'gfx' | 'ui' | 'prefs' | 'audio', key: string, label: string, hint = '') => {
  const v = (settings[group] as Record<string, unknown>)[key];
  return `<label class="opt"><input type="checkbox" data-set="${group}.${key}" ${v ? 'checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
};

/** arrastando um controle deslizante: não redesenha a aba (perderia o arraste) */
let sliding = false;
export function renderOptions() {
  if ($('win-opcoes').hidden || sliding) return;
  const tabs: [Tab, string][] = [['jogo', t('Jogo')], ['tela', t('Tela')], ['graficos', t('Gráficos')], ['audio', t('Som')], ['chat', 'Chat'], ['atalhos', t('Teclas')], ['conta', t('Conta')]];
  let body = '';
  if (tab === 'graficos') body = `
    <p class="shop-note">Desligue efeitos para ganhar desempenho em batalhas grandes.</p>
    <div class="opt-quality">Qualidade geral ${(['baixa', 'media', 'alta'] as Quality[]).map((q) =>
      `<button class="shop-btn${qualityOf() === q ? ' on' : ''}" data-quality="${q}">${q === 'baixa' ? 'Baixa' : q === 'media' ? 'Média' : 'Alta'}</button>`).join('')}
      ${qualityOf() ? '' : '<small>personalizada</small>'}</div>
    ${check('gfx', 'water', 'Água animada', 'ondas, reflexos e movimento do mar')}
    ${check('gfx', 'shots', 'Disparos e explosões', 'clarão e fumaça dos canhões, estilhaços dos impactos e das minas')}
    ${check('gfx', 'particles', 'Partículas', 'espuma, rastro dos navios, fumaça de avaria, auras')}
    ${check('gfx', 'weather', 'Clima', 'cinzas e tempestade de cada mar')}
    ${check('gfx', 'glints', 'Brilhos', 'reflexos do sol e brilho dos coletáveis')}
    ${check('gfx', 'shake', 'Tremor da câmera', 'ao levar tiros e com explosões')}
    ${check('gfx', 'pets', 'Mascotes', 'o mascote a bordo segue o navio no mar')}`;
  if (tab === 'jogo') body = `
    <div class="opt-quality">${t('Idioma')} <button class="shop-btn${settings.lang === 'pt' ? ' on' : ''}" data-lang="pt">Português</button><button class="shop-btn${settings.lang === 'en' ? ' on' : ''}" data-lang="en">English</button>
      <small>${settings.lang === 'en' ? 'the whole game; what captains write stays as written' : 'o jogo todo; o que os capitães escrevem fica como veio'}</small></div>
    ${tutorPaused() ? `<div class="opt-quality">Primeiros passos <button class="shop-btn" data-act="tutor">Retomar</button><small>o roteiro de capitão novo, de onde parou</small></div>` : ''}
    ${check('prefs', 'confirmPearls', 'Confirmar gastos de pérolas', 'pergunta antes de gastar pérolas na loja e na oficina')}
    ${check('prefs', 'alertAttack', 'Aviso de ataque', 'borda vermelha e aviso quando o navio começa a levar tiros')}
    <h4>Câmera</h4>
    ${check('prefs', 'camFree', 'Câmera solta', 'não segue o navio: você a move pelas teclas e centraliza quando quiser')}
    <div class="opt-quality">Mover com ${(['setas', 'wasd'] as const).map((p) => `<button class="shop-btn${CAM_KEYS.every((a, i) => settings.keys[a] === CAM_PRESETS[p][i]) ? ' on' : ''}" data-cam="${p}">${p === 'setas' ? 'Setas' : 'W A S D'}</button>`).join('')}
      <button class="shop-btn" data-otab="atalhos">Outras teclas…</button></div>
    <label class="opt range"><span>Velocidade da câmera <b>${Math.round(settings.prefs.camSpeed * 100)}%</b></span>
      <input type="range" data-range="prefs.camSpeed" min="${CAM_SPEED.min}" max="${CAM_SPEED.max}" step="0.1" value="${settings.prefs.camSpeed}"></label>
    ${settings.prefs.camFree ? '' : check('prefs', 'autoCenter', 'Câmera volta ao navio ao navegar', 'depois de olhar outro ponto pelas teclas ou pela carta náutica')}
    <label class="opt range"><span>Zoom da câmera <b>${Math.round(settings.prefs.zoom * 100)}%</b></span>
      <input type="range" data-range="prefs.zoom" min="${ZOOM.min}" max="${ZOOM.max}" step="0.05" value="${settings.prefs.zoom}"></label>`;
  if (tab === 'tela') body = `
    <h4>Painéis</h4>
    <label class="opt range"><span>Tamanho dos painéis <b>${Math.round(settings.ui.scale * 100)}%</b></span>
      <input type="range" data-range="ui.scale" min="${HUD_SCALE.min}" max="${HUD_SCALE.max}" step="0.05" value="${settings.ui.scale}"></label>
    ${check('ui', 'locked', 'Travar os painéis', 'desmarque para arrastar itens na barra e mover ou recolher os painéis pela alça ⠿')}
    <button class="shop-btn" data-act="resetLayout">Voltar os painéis ao lugar original</button>
    <h4>Sobre os navios</h4>
    ${check('ui', 'names', 'Nomes')}
    ${check('ui', 'tags', 'Siglas de clã', 'verde para aliados, vermelha para guerra, branca para neutros')}
    ${check('ui', 'titles', 'Títulos dos capitães')}
    ${check('ui', 'myBar', 'Barras do seu navio')}
    ${check('ui', 'bars', 'Barras dos outros', 'casco e Couraça')}
    ${check('ui', 'numbers', 'Números de dano', 'dano, Couraça, reparo, erros e esquivas')}`;
  if (tab === 'audio') body = `
    ${check('audio', 'mute', t('Sem som'), t('desliga tudo de uma vez'))}
    <label class="opt range"><span>${t('Volume geral')} <b>${Math.round(settings.audio.master * 100)}%</b></span>
      <input type="range" data-range="audio.master" min="0" max="1" step="0.05" value="${settings.audio.master}"></label>
    <label class="opt range"><span>${t('Volume da música')} <b>${Math.round(settings.audio.music * 100)}%</b></span>
      <input type="range" data-range="audio.music" min="0" max="1" step="0.05" value="${settings.audio.music}"></label>
    <label class="opt range"><span>${t('Volume do mar e do vento')} <b>${Math.round(settings.audio.amb * 100)}%</b></span>
      <input type="range" data-range="audio.amb" min="0" max="1" step="0.05" value="${settings.audio.amb}"></label>
    <label class="opt range"><span>${t('Volume dos efeitos')} <b>${Math.round(settings.audio.sfx * 100)}%</b></span>
      <input type="range" data-range="audio.sfx" min="0" max="1" step="0.05" value="${settings.audio.sfx}"></label>
    <p class="shop-note">${t('Cada mar tem o seu som e a sua música, que muda no combate e contra chefes. O som começa depois do primeiro clique.')}</p>`;
  if (tab === 'chat') body = `
    <p class="shop-note">${t('Canais que aparecem na aba Todos (as abas de cada canal mostram sempre o seu).')}</p>
    ${(Object.keys(CHAT_SHOW_NAME) as ChatShowKey[]).map((k) => `<label class="opt"><input type="checkbox" data-chat="${k}" ${settings.chat.show[k] ? 'checked' : ''}><span>${t(CHAT_SHOW_NAME[k])}</span></label>`).join('')}
    ${check('prefs', 'alertPrivate', t('Aviso de mensagem privada'), t('aviso na tela e a aba Privado pisca'))}
    ${check('prefs', 'alertMention', 'Aviso de menção no chat', 'destaca a mensagem quando alguém escreve o seu nome')}
    ${check('prefs', 'combatLog', 'Log de combate', 'aba Combate: danos, esquivas, afundamentos e saques')}
    <p class="shop-note">${t('Comandos')}: <b>/p Nome texto</b> privado · <b>/r texto</b> responde · <b>/m</b> mapa · <b>/g</b> grupo · <b>/c</b> clã · <b>/ignorar Nome</b> · <b>/designorar Nome</b> · <b>/denunciar Nome motivo</b></p>
    <div class="ignore-list"><b>${t('Ignorados')}</b> ${settings.chat.ignore.length ? settings.chat.ignore.map((n) => `<span class="chip">${n.replace(/[&<>"]/g, '')} <button data-unignore="${n.replace(/[&<>"]/g, '')}">✕</button></span>`).join(' ') : `<small>${t('ninguém')}</small>`}</div>`;
  if (tab === 'conta') body = accountTab();
  if (tab === 'atalhos') body = `
    <p class="shop-note">Clique numa tecla e aperte a nova. Esc cancela. Se a tecla já estava em uso, a outra ação fica sem tecla.</p>
    ${KEY_GROUPS.map(([g, has]) => `<h4>${g}</h4><div class="keys">${KEY_ACTION_KEYS.filter(has).map((a) => `<div class="key-row"><span>${KEY_ACTIONS[a]}</span>
      <button class="keycap${capturing === a ? ' wait' : ''}" data-key="${a}">${capturing === a ? 'aperte…' : settings.keys[a] ? keyLabel(settings.keys[a]) : '—'}</button></div>`).join('')}</div>`).join('')}
    <button class="shop-btn" data-act="resetKeys">Voltar as teclas de fábrica</button>
    <p class="shop-note">Também: clique no mar para navegar, no inimigo para mirar, Enter abre o chat, Esc fecha a janela aberta ou abre as Opções, roda do mouse dá zoom.</p>`;
  $('optionsBody').innerHTML = `<div class="cl-tabs">${tabs.map(([k, n]) => `<button data-otab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="opts">${body}</div>`;
}

export function initOptions() {
  const body = $('optionsBody');
  body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.otab) { tab = b.dataset.otab as Tab; capturing = null; clearAccountNote(); renderOptions(); return; }
    if (b.dataset.key) { capturing = b.dataset.key as KeyAction; renderOptions(); return; }
    if (b.dataset.account) { b.disabled = true; void accountAction(b.dataset.account, renderOptions); return; }
    if (b.dataset.act === 'resetKeys') { resetKeys(); renderOptions(); }
    if (b.dataset.cam) { applyCamPreset(b.dataset.cam as keyof typeof CAM_PRESETS); renderOptions(); }
    if (b.dataset.quality) { Object.assign(settings.gfx, QUALITY[b.dataset.quality as Quality]); saveSettings(); }
    if (b.dataset.act === 'resetLayout') resetLayout();
    if (b.dataset.act === 'tutor') { resumeTutor(); $('win-opcoes').hidden = true; }
    if (b.dataset.lang) { settings.lang = b.dataset.lang === 'en' ? 'en' : 'pt'; saveSettings(); applyLang(); renderOptions(); }
    if (b.dataset.unignore != null) { settings.chat.ignore = settings.chat.ignore.filter((n) => n !== b.dataset.unignore); saveSettings(); renderOptions(); }
  });
  body.addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement, path = i.dataset.set;
    if (i.dataset.chat) { settings.chat.show[i.dataset.chat as ChatShowKey] = i.checked; saveSettings(); refilterChat(); return; }
    if (!path) return;
    const [g, k] = path.split('.') as ['gfx' | 'ui' | 'prefs' | 'audio', string];
    (settings[g] as Record<string, unknown>)[k] = i.checked;
    saveSettings();
    if (g === 'audio') applyVolumes();
    if (k === 'camFree') renderOptions();
  });
  body.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement, path = i.dataset.range;
    if (!path) return;
    const v = Number(i.value);
    sliding = true;
    if (path === 'prefs.zoom') setZoom(v);
    else if (path.startsWith('audio.')) { (settings.audio as Record<string, unknown>)[path.slice(6)] = v; applyVolumes(); }
    else if (path === 'prefs.camSpeed') settings.prefs.camSpeed = v;
    else settings.ui.scale = v;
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
      bindKey(capturing, normKey(e.key));
      saveSettings();
    }
    capturing = null;
    renderOptions();
  }, { capture: true });
}
