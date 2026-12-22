// Idioma da interface: português (padrão) ou inglês para os rótulos fixos e as opções.
// As mensagens que vêm do servidor (avisos, missões, chat do sistema) continuam em português.
import { settings } from './settings.ts';

const EN: Record<string, string> = {
  // conta e denúncia
  'Esqueci a senha': 'Forgot password',
  'Voltar': 'Back',
  'TROCAR A SENHA E ZARPAR': 'RESET PASSWORD & SAIL',
  'Senha nova': 'New password',
  'Senha atual': 'Current password',
  'Código de recuperação': 'Recovery code',
  'Anote e guarde fora do jogo. É o único jeito de voltar se você esquecer a senha, e ele não aparece de novo.': 'Write it down and keep it outside the game. It is the only way back if you forget your password, and it will not be shown again.',
  'Copiar': 'Copy',
  'Copiado': 'Copied',
  'JÁ GUARDEI': 'I SAVED IT',
  'Conta': 'Account',
  'A senha atual é pedida em qualquer mudança.': 'Your current password is required for any change.',
  'Trocar a senha': 'Change password',
  'Trocar a senha desconecta os outros aparelhos.': 'Changing your password signs out your other devices.',
  'É o único jeito de voltar se você esquecer a senha. Um código novo cancela o anterior.': 'It is the only way back if you forget your password. A new code cancels the previous one.',
  'Criar código novo': 'Create a new code',
  'Escreva a senha atual.': 'Enter your current password.',
  'Mínimo de caracteres da senha nova': 'Minimum length of the new password',
  'Anote e guarde fora do jogo; ele não aparece de novo:': 'Write it down outside the game; it will not be shown again:',
  'Senha trocada.': 'Password changed.',
  'Sem conexão com o servidor.': 'No connection to the server.',
  '⚑ Denunciar': '⚑ Report',
  'Denunciar': 'Report',
  'o que aconteceu?': 'what happened?',
  // tela de entrada
  'Entrar': 'Sign in', 'Combate naval em tempo real': 'Real-time naval combat', 'CRIAR CONTA E ZARPAR': 'CREATE ACCOUNT & SAIL', 'Criar conta': 'Create account', 'ZARPAR': 'SET SAIL', 'Nome do capitão': 'Captain name', 'Senha': 'Password',
  // painel e barras
  'Nível': 'Level', 'NÍVEL': 'LEVEL', 'afundados': 'sunk', 'Casco': 'Hull', 'Experiência': 'Experience', 'Canhões': 'Cannons', 'Reparo': 'Repair',
  'Ouro': 'Gold', 'Pérolas: moeda rara': 'Pearls: rare currency', 'Peças de mapa bônus': 'Bonus map pieces',
  'Cristais: níveis de canhão, extensões, conveses e forja de pontos': 'Crystals: cannon levels, extensions, decks and point forging',
  'Pontos de liga nesta temporada': 'League points this season', 'Divisão da liga nesta temporada': 'League division this season',
  'Velocidade agora / máxima': 'Speed now / max', 'Pontos de habilidade livres': 'Free skill points', 'Nível do capitão': 'Captain level',
  'Casco e, embaixo em azul, a Couraça: segura parte de cada dano e se recupera fora de combate': 'Hull and, in blue below, the Plating: absorbs part of each hit and recovers out of combat',
  // barra principal
  'Navio': 'Ship', 'Missões': 'Missions', 'Habilidades': 'Skills', 'Liga': 'League', 'Clã': 'Clan', 'Carreira': 'Career', 'Oficina': 'Workshop',
  'Loja': 'Shop', 'Ranking': 'Ranking', 'Opções': 'Options', 'Loja do porto': 'Harbor shop', 'Liga e eventos': 'League and events',
  'Sair do jogo': 'Leave the game', 'Sair': 'Leave', 'Saindo do jogo': 'Leaving the game', 'Saindo da conta': 'Signing out', 'Desconectando em': 'Disconnecting in', 'segundos': 'seconds',
  'Seu navio continua no mar até o fim da contagem. Navegar ou entrar em combate cancela a saída.': 'Your ship stays at sea until the countdown ends. Sailing or fighting cancels it.',
  'Saída cancelada: você entrou em combate.': 'Leaving canceled: you are in combat.', 'Em combate: espere a luta acabar para sair.': 'In combat: wait for the fight to end before leaving.', 'Saída cancelada: você voltou a navegar.': 'Leaving canceled: you are sailing again.', 'Cancelar (Esc)': 'Cancel (Esc)',
  'Você saiu do jogo': 'You left the game', 'Seu progresso está salvo.': 'Your progress is saved.', 'Reconectar': 'Reconnect', 'Fechar': 'Close',
  'O navegador não deixou o jogo fechar esta aba. Você já está desconectado: pode fechá-la.': 'The browser did not let the game close this tab. You are already disconnected: you can close it.',
  'no mar': 'at sea', 'Capitães neste jogo agora': 'Captains online now',
  'Evento agora': 'Event now', 'Próximo evento': 'Next event', 'Temporada': 'Season',
  'Tela cheia': 'Fullscreen', 'Buscar na loja…': 'Search the shop…', 'Buscar anúncio ou vendedor…': 'Search listing or seller…', 'Todas as seções': 'All sections', 'Nada encontrado.': 'Nothing found.', 'Clique: navegar até lá · Shift + clique: mover só a câmera': 'Click: sail there · Shift + click: move only the camera', 'Silenciar ou ligar o som (N)': 'Mute or unmute (N)', 'Silenciar o som': 'Mute sound', 'Dois cliques numa aba abrem o canal numa janela separada': 'Double-click a tab to open the channel in its own window', 'Devolver ao chat': 'Back to chat', 'Travar ou soltar o HUD (arrastar os painéis)': 'Lock or unlock the HUD (drag panels)', 'Atacar ou parar': 'Attack or stop',
  'Abordar o navio pirata': 'Board the pirate ship', 'Ver detalhes do alvo': 'Target details', 'Mapa-múndi': 'World map',
  'Aproximar (roda do mouse)': 'Zoom in (mouse wheel)', 'Afastar (roda do mouse)': 'Zoom out (mouse wheel)', 'Voltar a câmera ao navio': 'Center camera on ship',
  'Clique para usar · arraste para a barra de atalhos': 'Click to use · drag to the hotbar',
  'Atalhos: teclas 1 a 0 · arraste itens para cá · botão direito remove': 'Hotbar: keys 1 to 0 · drag items here · right click removes',
  'Segunda barra: arraste itens para cá · botão direito remove · teclas em Opções › Teclas': 'Second bar: drag items here · right click removes · keys in Options › Keys',
  'Conjuntos de munição, canhão e passivos': 'Ammo, cannon and passive sets',
  // menu do alvo e convites
  '⚔ Atacar': '⚔ Attack', '🪝 Abordar': '🪝 Board', '🔍 Inspecionar': '🔍 Inspect', '⚓ Convidar para o grupo': '⚓ Invite to party', '🏴 Convidar ao clã': '🏴 Invite to clan',
  'Aceitar': 'Accept', 'Recusar': 'Decline',
  // carta e chat
  'CARTA NÁUTICA': 'SEA CHART', 'Todos': 'All', 'Geral': 'Global', 'Grupo': 'Party', 'Mapa': 'Map', 'Privado': 'Private', 'Sistema': 'System', 'Combate': 'Combat',
  'Só quem está neste mar (/m texto)': 'Only this sea (/m text)', '/p Nome texto · /r responde': '/p Name text · /r replies', 'Enter para conversar…': 'Press Enter to chat…',
  '📜 Missões ativas': '📜 Active missions', 'Missões ativas (abre a janela Missões)': 'Active missions (opens the Missions window)',
  // janelas
  '⛵ Navio': '⛵ Ship', '🏅 Liga e eventos': '🏅 League and events', '📖 Habilidades e módulos': '📖 Skills and modules', '🌐 Mapa-múndi': '🌐 World map',
  '🏆 Ranking do mar': '🏆 Sea ranking', '📜 Missões': '📜 Missions', '🏴 Clã': '🏴 Clan', '🎖 Carreira': '🎖 Career', '🛠 Oficina': '🛠 Workshop',
  '⚖ Loja do porto': '⚖ Harbor shop', '⚖ Mercado dos capitães': '⚖ Captains\' market', '🌊 Caldeirão das Marés': '🌊 Cauldron of Tides', '⚙ Opções': '⚙ Options',
  'Sair da conta': 'Sign out', '☠ Naufragou!': '☠ Shipwrecked!', 'Voltando ao porto em': 'Returning to harbor in',
  // abas das janelas
  'Itens': 'Items', 'Mais detalhes': 'More details', 'Menos detalhes': 'Fewer details', 'Mapas bônus': 'Bonus maps', 'Munições': 'Ammo', 'Consumíveis': 'Consumables', 'Atacar': 'Attack', 'Parar': 'Stop', 'Reparar': 'Repair', 'Arpão': 'Harpoon', 'Abordar': 'Board', 'Inimigos afundados': 'Enemies sunk', 'Dano': 'Damage', 'Velocidade': 'Speed', 'Couraça': 'Armour',
  'Resumo': 'Overview', 'Equipamento': 'Equipment', 'Comprar': 'Buy', 'Mercado dos capitães': 'Captains\' market', 'Caldeirão das Marés': 'Cauldron of Tides', 'Minha carreira': 'My career',
  // opções
  'Jogo': 'Game', 'Tela': 'Screen', 'Som': 'Sound', 'Teclas': 'Keys',
  'Gráficos': 'Graphics', 'Interface': 'Interface', 'Áudio': 'Audio', 'Atalhos': 'Hotkeys', 'Preferências': 'Preferences', 'Idioma': 'Language',
  'Sem som': 'Mute', 'desliga tudo de uma vez': 'turns everything off at once', 'Volume geral': 'Master volume', 'Música e mar': 'Music and sea', 'Efeitos': 'Effects',
  'Sons gerados no navegador: canhões, impactos, explosões, chegadas e a interface. O som começa depois do primeiro clique.': 'Sounds generated in the browser: cannons, hits, explosions, arrivals and the interface. Sound starts after the first click.',
  'Canais que aparecem na aba Todos (as abas de cada canal mostram sempre o seu).': 'Channels shown in the All tab (each channel tab always shows its own).',
  'Aviso de mensagem privada': 'Private message alert', 'aviso na tela e a aba Privado pisca': 'on-screen alert and the Private tab blinks',
  'nós': 'kn', 'Comandos': 'Commands', 'Ignorados': 'Ignored', 'ninguém': 'nobody',
};

/** Texto no idioma escolhido (sem tradução: o original em português). */
export function t(pt: string): string { return settings.lang === 'en' ? EN[pt] ?? pt : pt; }

/** Textos fixos da página guardados no original, para poder trocar de idioma e voltar. */
const texts: { node: Text; pt: string; lead: string; trail: string }[] = [];
const attrs: { el: Element; name: string; pt: string }[] = [];
let collected = false;
function collect() {
  collected = true;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const raw = n.nodeValue ?? '', pt = raw.trim();
    if (pt && EN[pt]) texts.push({ node: n as Text, pt, lead: raw.slice(0, raw.indexOf(pt)), trail: raw.slice(raw.indexOf(pt) + pt.length) });
  }
  for (const el of document.querySelectorAll('[title], [placeholder]')) {
    for (const name of ['title', 'placeholder']) { const v = el.getAttribute(name); if (v && EN[v]) attrs.push({ el, name, pt: v }); }
  }
}
/** Aplica o idioma aos textos fixos (chame no início e quando o jogador trocar). */
export function applyLang() {
  if (!collected) collect();
  for (const x of texts) x.node.nodeValue = x.lead + t(x.pt) + x.trail;
  for (const a of attrs) a.el.setAttribute(a.name, t(a.pt));
  document.documentElement.lang = settings.lang === 'en' ? 'en' : 'pt-BR';
}
