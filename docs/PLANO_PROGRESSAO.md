# Progressão e combate: avaliação do GDD e plano

Fontes: `GDD_Progressao_Combate_Naval.docx` (v1.0) e `balanceamento_progressao_naval.xlsx` (7 abas), comparados com o jogo na versão 0.5.0.

**Conclusão:** a interface descrita já existe quase toda. A progressão, não: o GDD troca a escala dos números, os níveis, os canhões, as peças, os talentos, as gemas e as moedas. É uma reforma do núcleo do jogo, não uma soma de recursos. Dá para implementar tudo, mas a economia dos documentos tem lacunas que precisam de número antes de ir ao ar (seção 3).

Legenda: ✅ pronto · 🟡 existe, mas diferente · ❌ não existe

## 1. O que muda, sistema por sistema

### Interface

| GDD | Hoje | |
|---|---|---|
| Barra de combate: Couraça e casco, centralizar, atalhos 1 a 0 com páginas e cadeado, 10 ações fixas, menus com busca e alfinete | Igual desde a 0.4.0 | ✅ |
| Barra de pontos de batalha (BP) e números abreviados (k, M) | No lugar do BP há a recarga dos canhões; números por extenso | 🟡 |
| Central do Navio: 4 abas, predefinições, equipado e guardado, valores ao vivo, compra de slots | Igual desde a 0.5.0 | ✅ |
| Canhões equipados um a um (até 260) | Um tipo de canhão vale para o navio todo | ❌ |
| Alerta de build misturada nas extensões | Não há média de extensões | ❌ |
| Figura de proa, velas e núcleos na faixa de capacidade | Não existem, e o GDD não dá números | ❌ |

### Evolução horizontal

| GDD | Hoje | |
|---|---|---|
| 40 níveis, XP = 500 × n^2,45, total 46,7 milhões | 8 níveis e 60 postos, total 380 mil | 🟡 |
| Nível não dá atributo de combate | Cada posto dá 4% de casco e um ponto de habilidade | 🟡 |
| 8 Testes de Ascensão, com a XP travada até cumprir | Missão pirata por nível; a XP não trava | 🟡 |
| 5 mares: Inicial, Brumas, Correntes, Tormenta, Cinzas | 8 mares e a Baía do Motim; Brumas é só expedição | 🟡 |
| 12 inimigos | 50 tipos, mais os fortes | 🟡 |
| Almirante por cota de frotas, prêmio pelo dano | Igual (cota de 25) | ✅ |
| 15% a mais para o último disparo no almirante | Não há | ❌ |
| Naufrágios com 12 ondas e Fenda com 15 | As duas existem com 5 ondas | 🟡 |
| Cartas Náuticas (15 e 30) para entrar | Peças de mapa, 6 por expedição | 🟡 |

### Evolução vertical

| GDD | Hoje | |
|---|---|---|
| 5 cascos, de 20 a 130 canhões e 25 mil a 280 mil de casco | Os mesmos 5 cascos, de 4 a 24 canhões e 90 a 380 de casco | 🟡 |
| Até 100 slots extras de canhão e 60 de expansão | Até 3 de extensão e 2 de módulo | 🟡 |
| 5 canhões × níveis 0 a 5, sucata e desmanche | 6 canhões com papéis próprios (longo, morteiro, cerco…), níveis por cristal | 🟡 |
| 5 extensões × 5 níveis; percentuais pela média | 8 extensões e 10 módulos que só somam | 🟡 |
| 15 talentos de 20 pontos, comprados com moeda | 15 habilidades de 3 a 5 pontos, ganhas com posto | 🟡 |
| Gemas do nível 1 ao 10, encaixes 2 + 2 + 1, fusão paga | Nível 1 ao 6, 5 encaixes livres, fusão 3 por 1 | 🟡 |
| Cada design com as próprias gemas | Igual desde a 0.5.0 | ✅ |

### Combate e economia

| GDD | Hoje | |
|---|---|---|
| Acerto 75% + acerto − esquiva, entre 15% e 100% | 85% + acerto − esquiva, entre 20% e 97% | 🟡 |
| Dano 1 + dano − prevenção, entre 0,25 e 2,5 | Dano multiplicado e redução separada, até 50% | 🟡 |
| Recarga de 7 s (T1) a 3,5 s (T5) | Cerca de 1,4 s | 🟡 |
| Couraça absorve 60% e volta 2,5%/s após 8 s | Absorve 60% e volta 8%/s após 4 s | 🟡 |
| 5 munições (1 comum, 4 de elite) | 9 munições, com elementos | 🟡 |
| Ouro, pérolas, dobrões, cartas e sucata | Ouro, pérolas, cristais e 10 moedas regionais ou de evento | 🟡 |
| 4 ligas mensais, sobem os 33% melhores, com bônus | 5 divisões semanais por pontos, com prêmio em pérolas | 🟡 |
| Forte: 1,8 milhão de casco, 5% de casco e dano no mapa, imposto de 5% | Fortes com captura e torres; vantagens diferentes | 🟡 |
| Conquistas dão bônus permanentes | 19 conquistas com títulos; o bônus vem dos troféus | 🟡 |

### Sobra no jogo e não está no GDD

O GDD pede "5 pilares" e corta sistemas paralelos. Ficam de fora: melhorias de loja, módulos, conveses, mascotes, oficiais, troféus com bônus, elementos, facções, caldeirão, moedas regionais, Sargaço, Degelo, Miragens, Eclipse, Motim e Garganta Abissal.

## 2. O que confere

- Refiz a build de referência e cheguei aos mesmos **9.701 de dano por segundo**.
- Conferem também os totais de slots, talentos e XP, os 6.463 abates e o teto de 260 canhões e 107 expansões.

## 3. O que não fecha e precisa de número

1. **Sobra ouro.** Chegar ao nível 40 rende uns 92,5 milhões de ouro, e toda a estrutura da conta custa 830 mil. Ao fim do nível 8 o capitão já ganhou o bastante para pagar tudo.
2. **Pérolas também sobram**, em grau menor: 4,9 milhões ganhos contra 272 mil da estrutura. Aqui canhões, extensões e munição consomem boa parte.
3. **Dobrões não têm fonte definida nos inimigos.** Só há número para a Fenda (650), os Naufrágios (80) e o forte (150). Se o preço do canhão for por peça, 260 Soberanos no nível 5 custam 637 mil dobrões: cerca de **980 Fendas**. Se for pela bateria inteira, custam 2.450: quatro Fendas.
4. **Sucata inalcançável.** Os mesmos 260 Soberanos pedem 526.500 de sucata, e um canhão de ferro rende 5.
5. **Cartas Náuticas, gemas e baús não têm chance de aparecer.** Uma gema de nível 10 são 19.683 gemas de nível 1.
6. **Munição de elite no zero a zero.** Com a build de referência, um Incendiário gasta 533 pérolas e devolve 520; um Afogado, 1.407 para 1.450.
7. **Começo mais lento que o descrito.** Pela fórmula, a escuna do nível 5 faz 189 de dano por segundo, não 265: Serpente em 18 s (o GDD diz 13) e Corsário em 72 s (diz 45). Na chalupa inicial, o Corsário leva 2 minutos. O Almirante do Farol levaria 70 minutos sozinho.
8. **Tempos da tabela de inimigos** usam o mesmo dano para todos. Com a defesa de cada um, o Almirante das Cinzas passa de 19 para 26 minutos.
9. **Sem número nenhum:** dano do arpão, tamanho da "célula" de alcance, alcance base, pontos de elite por ação, requisito de nível do canhão T2, uso da "receita" do T5, figura de proa, velas, núcleos e canhão de reparo.
10. **Preço ambíguo:** o canhão T2 custa "15.000 Ouro/Pérolas", sem dizer se é um ou outro.

## 4. Conflitos com decisões suas

| GDD | Você decidiu antes | Proposta |
|---|---|---|
| Testes feitos no Porto Seguro | Porto seguro removido | Fazer o teste de qualquer lugar |
| 40 níveis e 5 mares | 8 níveis, 8 mares | Seguir o GDD e guardar os outros mares para depois do 40 |
| Monstros têm dano por salva e o tempo é calculado com canhão | Monstro não revida e só o arpão fere | Manter a sua regra e criar o dano do arpão |
| Velocidades de 340 a 440 | Ritmo de navegação já ajustado | Manter as proporções na escala atual (380 vira 170) |
| PvP a partir da Tormenta | PvP livre em todos, menos no Farol | Farol e Brumas em paz; livre das Correntes em diante |

Nomes e desenhos seguem próprios do Seawar. Do GDD entram as regras e os números.

## 5. Propostas para as lacunas

São pontos de partida, a calibrar com simulação antes de publicar.

- **Canhão:** preço de compra por peça; melhoria paga pela bateria inteira do mesmo tipo. Mantém a compra dos slots importante sem exigir centenas de Fendas.
- **Ouro:** reduzir o ganho a partir do nível 10 e criar gastos recorrentes (reparo e munição proporcionais ao casco).
- **Dobrões:** frotas da Tormenta e das Cinzas e os almirantes passam a soltar.
- **Sucata:** também vem dos navios piratas, na faixa do mar.
- **Cartas:** alvo de uma entrada de Naufrágios por hora de caça.
- **Gemas:** teto inicial no nível 7; do 8 ao 10 fica para longo prazo.
- **Início:** Corsário mais fraco, para cair em até 45 s na chalupa.
- **Arpão:** dano calculado para a Serpente cair em cerca de 15 s no nível 1.

## 6. Etapas

A etapa 1 muda a escala de tudo, então o jogo só volta a ficar equilibrado ao fim dela. Cada etapa termina testada e gravada no ramo; publicar depende do seu sim.

1. **Núcleo:** tabelas da planilha no código, fórmula de combate, cascos, slots, canhões T1 e T2 por peça, munições, inimigos do Farol e das Brumas, e um simulador que acusa quando o tempo de abate sai da meta.
2. **Níveis e mares:** 40 níveis, Testes de Ascensão, Mar das Brumas permanente, faixas dos 5 mares, prêmio do último disparo e conversão das contas.
3. **Builds:** extensões com média e alerta, 15 talentos, canhões T3 e T4, sucata e desmanche, Naufrágios com 12 ondas.
4. **Fim de jogo:** dobrões, T5 com sobrecarga, gemas do 1 ao 10 com encaixes por tipo, Fenda com 15 ondas.
5. **Social:** ligas mensais, fortes, conquistas com bônus.
6. **Limpeza:** retirada dos sistemas fora dos 5 pilares, com devolução em moeda, e revisão de tela, inglês e testes.

### Andamento

- **Etapa 1: publicada na 0.6.0.** Ficou de fora, por depender das outras: a bala de ferro sem custo (cobrada depois, no ajuste da economia), a munição e as peças pagas em dobrões ou sucata, e a retirada de melhorias, módulos, conveses, oficiais e bônus de troféu (etapa 6). Os mares além do Farol e das Brumas foram só escalados; ganham números próprios na etapa 2.
- **Etapa 2: publicada na 0.6.0.** O teste do nível N é a porta entre N−1 e N. O casco dos piratas (menos o Corsário do Recife) e dos almirantes está abaixo da planilha, porque ela conta com os canhões T3 a T5; volta aos números dela quando eles entrarem. Também ficaram para as etapas seguintes as ondas do Cemitério de Naufrágios e da Fenda.
- **Etapa 3: publicada na 0.6.0.** Os dobrões foram adiantados da etapa 4, porque o quebra-mar, as lanternas e o fim dos talentos dependem deles. Uma célula de alcance vale 20 unidades do mar, e a velocidade foi escalada em 170/380. O casco dos inimigos voltou ao da planilha das Correntes em diante; Corsário, Saqueador e Almirante do Farol seguem abaixo dela. Pelas contas, o Cemitério é apertado no nível 10 (uns 24 dos 25 minutos) e confortável do 12 em diante. Chances de sucata, dobrões e cartas náuticas são estimativas, a rever com o jogo rodando.
- **Etapa 4: publicada na 0.6.0.** A "receita" do GDD virou a planta de canhão: uma por melhoria do soberano, só no baú da Fenda. O canhão é pago por peça (350 dobrões) e a melhoria, uma vez para a bateria toda. Entrou também a bala das Cinzas do GDD (bala de cinza viva), que faltava. As gemas vão até o nível 10; o teto prático é o 7, porque a de nível 10 pede 19.683 de nível 1. Pelas contas, a Fenda não cabe em 40 minutos com o navio simples do nível 25: pede grupo ou navio bem montado, e leva de 20 a 30 minutos sozinho entre os níveis 28 e 32. Quem abre paga as 30 cartas e todo o grupo recebe o baú. Gemas e cartas têm chances estimadas, a rever com o jogo rodando.
- **Etapa 5: publicada na 0.6.0.** O bônus do mês é dado ao terço de cima de cada liga, com o tamanho da liga em que o capitão passa a estar. O que ocupa um slot emprestado volta ao depósito quando o mês acaba. Os troféus foram retirados aqui, e não na etapa 6, porque as conquistas ficaram com os bônus deles. O pedágio é somado à parte: não diminui o ganho de quem caça. A Regata das Boias continua semanal.
- **Etapa 6: publicada na 0.6.0.** A migração 33 devolve o preço cheio do que saiu (50 pérolas por cristal) e deixa um recado. Dos sistemas fora dos pilares ficaram, por não serem da lista aceita: elementos, facções, caldeirão, moedas regionais, Liga de Capitães e os quatro mares guardados para depois do 40.
- **Economia: publicada na 0.7.0.** A bala de ferro e o reparo passaram a custar ouro, e o ganho cai a partir do nível 10 para criaturas e do 20 para navios. O corte está em `goldPart` (`shared/src/monsters.ts`), e o teste "economia" em `server/test/balanco.test.ts` acusa se o total até o nível 40 sair da faixa de 5 a 55 milhões.
- **Missões do dia: publicadas na 0.7.0.** O GDD só diz que elas dão pérolas e cartas náuticas; as metas e os valores são nossos e estão em `shared/src/daily.ts`.
- **Tipos de arpão: publicados na 0.7.0.** O GDD pede o menu "Selecionar tipo de arpão", sem listar tipos nem valores; os quatro são nossos e estão em `HARPOONS` (`shared/src/hunt.ts`).
- **Expedições salvas: publicadas na 0.7.0.** O progresso fica em `missions.runs`, sem migração.
- **Arte das criaturas: publicada na 0.8.0.** As 31 têm folha própria, gerada por `client/tools/criaturas.js` (veja `ASSETS.md`).
- **Arte dos piratas e almirantes: publicada na 0.9.0.** Os 21 têm folha própria, gerada por `client/tools/piratas.js`.
- **Arte das ilhas e dos fortes: publicada na 0.10.0.** Modelos em `client/tools/lugares.js`; a escolha do desenho está em `client/src/ilhas.ts`.
- **Figura de proa, velas e núcleo: publicados na 0.10.0.** O GDD só cita os nomes; peças, valores e preços são nossos, aprovados em 23/12/2026, e estão em `shared/src/aparelho.ts`. Na simulação, três peças de nível 5 dão perto de 15% de vantagem entre dois navios iguais. A figura de proa aparece no casco.
- **Canhão de reparo, abordagem de almirantes e capitães, e história: publicados na 0.10.0.** As regras e os valores são nossos: `MEND` (`shared/src/constants.ts`), `BOARD` (`shared/src/hunt.ts`) e `shared/src/historia.ts`.
- **Passe da temporada (em preparação).** Os documentos citam missões e passes de evento sem dar números: metas, pontos e prêmios são estimativas, em `shared/src/passe.ts`.
- **Maestria dos mares (em preparação).** Evolução depois do nível 40, em `shared/src/maestria.ts`. Não vem dos documentos, que param no 40. Não dá slots, porque o total de slots das conquistas é o da planilha. O ritmo (2.200 pontos por mar, umas 30 a 40 horas com a bateria cheia de soberanos) é estimativa, a rever com capitães de verdade nesses mares.

## 7. Decisões tomadas

As quatro propostas foram aceitas em 22/12/2026.

1. **Mares:** ficar com os 5 do GDD? *Proposta: sim, guardando os outros para depois do 40.*
2. **Sistemas fora dos 5 pilares:** retirar? *Proposta: retirar os que dão poder (melhorias, módulos, conveses, oficiais, bônus de troféu) e manter mascotes e designs só como visual. Eventos de temporada continuam.*
3. **Contas atuais:** converter ou recomeçar? *Proposta: converter. Nível 1 a 8 vira 1, 10, 15, 20, 25, 30, 35 e 40; cascos ficam; o resto volta em moeda.*
4. **Monstros:** continuam só no arpão e sem revidar? *Proposta: sim.*
