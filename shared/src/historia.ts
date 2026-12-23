// "A luz roubada": a história do Mar do Farol em doze capítulos, um depois do outro. Cada capítulo é uma missão do
// quadro (veja missions.ts); `fim` é o que se descobre ao receber e fica no diário da aba História.
import type { MissionDef } from './missions.ts';

/** Raio (unidades) em que um lugar da história conta como visitado. */
export const VISIT_RADIUS = 170;

export const HISTORIA = {
  historia_1: {
    name: 'O farol apagado', level: 1,
    desc: 'O farol que dá nome a este mar apagou no meio da noite. Inácia, a faroleira, pede que alguém veja o que boia perto das ilhas.',
    goal: { kind: 'visit', sea: 'principal', places: [{ x: 4060, y: 3420 }, { x: 5050, y: 5280 }], count: 2 },
    reward: { gold: 1200, xp: 150, stock: { ferro: 500 } },
    fim: 'Vidro partido e um barril com a marca de um corsário. O farol não quebrou: alguém levou a grande lente.',
  },
  historia_2: {
    name: 'Um corsário fala', level: 3, after: 'historia_1',
    desc: 'Só quem remou naquela noite sabe para onde a lente foi. Tome navios corsários na abordagem, com a tripulação viva.',
    goal: { kind: 'board', sea: 'principal', count: 2 },
    reward: { gold: 5000, xp: 900, stock: { marujo: 10 } },
    fim: 'Um contramestre conta tudo por um pedaço de pão: a lente foi trocada por ouro no Mar das Brumas, com um homem sem sombra.',
  },
  historia_3: {
    name: 'Vozes na névoa', level: 5, after: 'historia_2',
    desc: 'As ruínas dos velhos faróis das Brumas ainda respondem a quem chega perto. Escute as três.',
    goal: { kind: 'visit', sea: 'brumas', places: [{ x: 2750, y: 3250 }, { x: 3180, y: 4650 }, { x: 4720, y: 2900 }], count: 3 },
    reward: { gold: 7000, xp: 1800, stock: { kit: 1 } },
    fim: 'Nas três ruínas falta a mesma peça. Alguém junta as lentes de todos os faróis, uma a uma, há anos.',
  },
  historia_4: {
    name: 'Os compradores', level: 8, after: 'historia_3',
    desc: 'Os Saqueadores Rubros guardam a rota por onde as lentes saem das Brumas. Quebre a guarda.',
    goal: { kind: 'pirate', sea: 'brumas', count: 6 },
    reward: { gold: 15000, xp: 4500, stock: { escudo: 1 }, pearls: 400 },
    fim: 'Num porão alagado há recibos assinados só com um círculo riscado: um sol apagado.',
  },
  historia_5: {
    name: 'Carga marcada', level: 11, after: 'historia_4',
    desc: 'Os caixotes do sol apagado seguem nos porões dos Bucaneiros. Tome alguns navios antes que cheguem ao destino.',
    goal: { kind: 'board', sea: 'correntes', count: 3 },
    reward: { gold: 32000, xp: 13000, stock: { marujo: 20, sabre: 5 } },
    fim: 'Os caixotes levam areia fina e chumbo: matéria de vidreiro. Quem junta as lentes não quer vendê-las, quer fundi-las.',
  },
  historia_6: {
    name: 'O caderno do cartógrafo', level: 15, after: 'historia_5',
    desc: 'O cartógrafo Benedito mediu cada lente antes de sumir nas Correntes. Procure as páginas nos recifes que ele desenhou.',
    goal: { kind: 'visit', sea: 'correntes', places: [{ x: 2560, y: 3020 }, { x: 4180, y: 2980 }, { x: 5020, y: 4590 }], count: 3 },
    reward: { gold: 42000, xp: 17000, stock: { kit: 1, corrente: 600 } },
    fim: 'A última página mostra todas as lentes juntas numa só, grande como um navio, e uma frase: "Quem tiver a luz decide quem volta para casa".',
  },
  historia_7: {
    name: 'Luz dentro da tempestade', level: 21, after: 'historia_6',
    desc: 'Tripulações da Tormenta juram ter visto um farol aceso onde não há terra. Siga os clarões.',
    goal: { kind: 'visit', sea: 'tormenta', places: [{ x: 2980, y: 2960 }, { x: 5150, y: 3020 }, { x: 4700, y: 4560 }], count: 3 },
    reward: { gold: 80000, xp: 45000, stock: { kit: 2 } },
    fim: 'Os clarões atraem navios para as pedras. É um ensaio: a luz falsa já funciona, só falta alcance.',
  },
  historia_8: {
    name: 'Quem deu a ordem', level: 25, after: 'historia_7',
    desc: 'Um almirante escolta a luz falsa pela Tormenta. Afunde a frota até ele aparecer e ajude a derrubá-lo.',
    goal: { kind: 'admiral', sea: 'tormenta', count: 1 },
    reward: { gold: 150000, xp: 85000, stock: { escudo: 2 }, pearls: 3000 },
    fim: 'No camarote do almirante há cartas de Olavo, o antigo faroleiro. Inácia aprendeu o ofício com ele e o dava por afogado.',
  },
  historia_9: {
    name: 'O forno de vidro', level: 31, after: 'historia_8',
    desc: 'Só nas Cinzas há calor para fundir tanto vidro. Procure a fornalha de Olavo entre as ilhas de basalto.',
    goal: { kind: 'visit', sea: 'cinzas', places: [{ x: 2740, y: 3560 }, { x: 4260, y: 2740 }, { x: 4970, y: 4070 }], count: 3 },
    reward: { gold: 180000, xp: 120000, stock: { kit: 3 } },
    fim: 'A fornalha ainda está quente. Na parede, os nomes de uma tripulação inteira: a de Olavo, perdida numa noite sem farol.',
  },
  historia_10: {
    name: 'Guardas de pedra', level: 35, after: 'historia_9',
    desc: 'Titãs de Obsidiana despertaram com o calor e fecham o caminho até a grande lente. Abra passagem.',
    goal: { kind: 'kill', monster: 'tita', count: 4 },
    reward: { gold: 230000, xp: 170000, stock: { arpao: 60, centelha: 600 } },
    fim: 'Atrás dos titãs, a marca de um casco pesado no lodo: a grande lente já embarcou.',
  },
  historia_11: {
    name: 'O último comboio', level: 38, after: 'historia_10',
    desc: 'Os Corsários Afogados levam a grande lente em pedaços, um em cada porão. Tome os navios: a canhão, o vidro se perde.',
    goal: { kind: 'board', sea: 'cinzas', count: 5 },
    reward: { gold: 300000, xp: 210000, stock: { marujo: 40, sabre: 20 }, pearls: 6000 },
    fim: 'Olavo se entrega no quinto navio. Não queria afundar ninguém, diz: queria uma luz que nenhuma noite apagasse. Os afogados é que tinham outros planos.',
  },
  historia_12: {
    name: 'Luz de volta', level: 40, after: 'historia_11',
    desc: 'Leve a grande lente para o Mar do Farol. Inácia espera na mesma água onde tudo começou.',
    goal: { kind: 'visit', sea: 'principal', places: [{ x: 5050, y: 5280 }, { x: 4060, y: 3420 }], count: 2 },
    reward: { gold: 500000, xp: 100000, stock: { kit: 5, escudo: 5 }, pearls: 15000 },
    fim: 'O farol acende. Inácia deixa Olavo subir a escada e girar a lente pela primeira vez. Dizem que, em noite limpa, a luz chega até as Cinzas.',
  },
} satisfies Record<string, MissionDef>;
