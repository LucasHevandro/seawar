# Mudanças

## Em preparação — tiros e arpões refeitos

- **Canhões:** a salva corre pelo costado, com língua de fogo e fumaça em cada boca, e o navio recua. Navio com mais canhões mostra mais balas.
- **Balas:** voam em arco com rastro e sombra, acompanham o alvo em movimento, e cada munição tem a sua cara.
- **Arpão:** haste de madeira com ponta farpada; a corda se desenrola no voo, estica quando crava e é recolhida, sempre presa ao navio.
- **Impactos:** lascas de madeira, pedra ou água, conforme o alvo, que caem e boiam; quem leva o tiro balança.
- **Água:** tiro errado levanta colunas de água em volta do casco; esteira e fumaça mais macias.
- **Foguete:** chama, vareta e rastro de fumaça.
- Só o desenho mudou: dano, alcance e tempo de voo são os mesmos.

## 0.13.0 — sons novos

- **Gravações reais:** canhões, madeira estourando, água, naufrágio, espadas, trovões e mar agora são gravações, todas de domínio público (lista em ASSETS.md).
- **Combate:** navio maior soa mais grave e solta a salva em sequência; munições especiais têm um som a mais; bater numa muralha soa como pedra.
- **Som com direção:** o que acontece à esquerda vem da esquerda; longe, fica mais baixo, abafado e com eco.
- **Ações que eram mudas:** arpão, foguete, abordagem, reparo, escudo, amuleto, fumaça, gelo, fogo a bordo, torres, criaturas, chefões e conquista de ilha.
- **Ambiente por mar:** ondas, vento, chuva e trovões na Tormenta, fogo na Fenda, noite no Sargaço, canhões ao longe na Baía do Motim…
- **Música:** faixas de cruzeiro, de combate e de chefe, com passagem suave entre elas.
- **Opções:** o volume do mar e do vento agora é separado do volume da música.
- **Correção:** painel movido numa janela maior (como o minimapa) não começa mais fora da tela.

## 0.12.1 — ajustes em telas pequenas e no inglês

- **Telas pequenas:** o painel de evento e o de missões não cobrem mais os atalhos da barra do navio. Quando falta espaço, o evento dá lugar às missões, que ganham rolagem.
- **Inglês:** as abas do chat não ficam mais grudadas em telas estreitas, e os nomes dos fortes antigos no diário do clã voltaram a ser traduzidos.

## 0.12.0 — loja, missões, taverna e talentos redesenhados, castelos do navio e ilhas de clã

- **Navio › Trocar navio ou design:** a tela mostra lado a lado todos os navios que você já tem e os seus designs. Clicar num navio assume o comando dele, fora de combate. A tela continua aberta depois da escolha, para acertar navio e design de uma vez.
- **Loja:** virou uma barraca do cais. As prateleiras mostram os itens em quadros, com preço e quantos você já tem; o item escolhido aparece grande no balcão, com os detalhes e os botões de compra. Tripulação, itens de bordo e navios ganharam prateleiras próprias, e a busca procura em todas.
- **Missões:** a lista fica no meio e os detalhes da missão escolhida à direita, com objetivo, prêmios em quadros e um botão grande. Dá para filtrar por tipo e mostrar só as que você pode aceitar.
- **Histórico de missões:** ativas, concluídas e canceladas, com data e hora, mais o diário da história. Guarda as 40 últimas; o que foi concluído antes desta versão aparece sem data.
- **Taverna (nova, tecla I):** escolha quantos marujos e sabres embarcam em cada navio, veja na hora o valor de abordagem, a chance e as baixas. A escolha também fica guardada nas predefinições. Quem não escolher continua levando todos os que cabem.
- **Mascotes e oficiais** agora ficam na Taverna, cada um na sua aba. Os quatro oficiais ganharam retrato, e de lá eles saem em expedição.
- **Talentos em pergaminhos:** a janela abre com três pergaminhos lacrados, Dano, Defensivo e Financeiro, e cada um leva à sua trilha. O talento seguinte da linha abre com 5 pontos no anterior; quem já tinha pontos não perde nada. Velocidade passou para o Defensivo.
- **Talentos Dominantes:** três por pergaminho, de graça, com 30%, 60% e 80% dele completo.
- **Castelos do navio (nível 10):** seis castelos com três nichos cada, na janela Navio. Os nichos abrem e sobem até o nível 10 com pérolas; os 24 módulos sobem com ouro e valem até o nível do nicho. Cada castelo só aceita os módulos dele, e a montagem fica nas predefinições.
- **Ilhas de clã no lugar dos fortes:** cada mar, do Mar das Brumas em diante, tem uma só ilha, com uma fortaleza no meio e oito posições para torres. Sem dono, ela é guardada por piratas, que só revidam quem ataca. O clã que mais causar dano no cerco fica com a ilha quando a última torre cai, com duas torres de vigia e 30 min de trégua.
- **Quatro torres, com níveis de 1 a 5:** torre de vigia e muralha custam ouro; bateria de canhões e bastião real custam pérolas. Quem paga é o cofre, e só líder e oficiais constroem. Torre derrubada some, e ilha sob ataque não constrói.
- **As torres defendem a ilha:** atiram em todo navio que chegue perto, até de quem não tem clã. Passam em paz os do clã dono, aliados e clãs com pacto. Quem se aproxima recebe um aviso antes.
- **Fortes antigos:** todas as ilhas começam sem dono, e o que cada clã gastou em torres volta ao cofre, até o limite dele, com nota no diário. A renda somada de cada mar continua igual; no Mar do Farol não há mais ilha de clã.
- **Aba Ilhas na janela do clã:** mostra a ilha desenhada, com as torres de verdade; clique numa posição para construir ou melhorar.

## 0.11.1 — revisão de desempenho

- **Gravação do progresso cerca de vinte vezes mais rápida:** o mar não espera mais o disco a cada capitão gravado. Só uma queda da máquina inteira pode levar os últimos segundos; o banco continua íntegro.
- **Menos tráfego:** ouro, experiência, alvo e o resto do painel do capitão só viajam quando mudam. Sozinho no mar, o jogo recebe cerca de um terço do que recebia.
- **Servidor mais leve com o mar cheio:** as partes grandes do progresso só são conferidas quando algo mudou (ou a cada meio segundo), e navio igual ao do passo anterior não é comparado de novo.
- **Loja aberta sem engasgos:** ela só se redesenha quando algo que mostra mudou.
- **Menos memória no navegador:** acima de uns 200 MB de desenhos abertos, os que estão há mais de um minuto sem aparecer são fechados e voltam do cache quando forem precisos.

## 0.11.0 — passe da temporada, maestria dos mares, mascotes com desenho próprio e mais facilidade para se localizar

### Para se localizar no mar
- **Objetivo em destaque:** uma missão por vez fica marcada na lista ao lado da carta, com a dica do que fazer. Clicar em outra missão troca o destaque. Sem missão, a lista sugere a próxima, com o botão Aceitar.
- **Seta com distância:** aponta a presa mais próxima da missão até o nível 10 e, em qualquer nível, os lugares da história e a borda que leva ao mar da missão.
- **Mapa (tecla M):** a aba nova Este mar mostra o mar atual em tamanho grande, com nomes, legenda e o que está à vista. Clicar navega até o ponto.
- Na carta pequena e na grande, criaturas e piratas aparecem só quando estão no campo de visão do navio. Passar o mouse sobre uma marca mostra o nome dela.
- O ponto clicado no mar fica marcado até o navio chegar. Destroços, brilhos, baús e minas dizem o que são ao passar o mouse.
- A câmera passa um pouco da borda do mar, para o navio não sumir atrás dos painéis. As janelas abrem abaixo do menu, que fica sempre à mostra.

### Começo de jogo
- Abertura curta na primeira entrada. Ao fim dos primeiros passos, o primeiro capítulo da história já vira o objetivo.
- Quem renasce fica protegido por 10 segundos, ou até atacar.
- Com a experiência cheia, a borda do mar e a lista de missões dizem o que falta no Teste de Ascensão, em vez de pedir mais um nível.
- As abas Do dia e Temporada só aparecem a partir do nível 5, e o Teste de Ascensão, quando está perto. A loja mostra o que já serve e a próxima coisa a abrir; Ver tudo mostra o resto.

### Leitura
- Nenhum texto da interface tem menos de 13 pixels. Os comandos da barra têm o nome embaixo do ícone, e as descrições da loja aparecem inteiras.
- Saques, compras e avisos ficam alguns segundos sobre o mar, até quatro de uma vez.
- As listas da barra não mostram itens sem saldo. Nos atalhos 1 a 0, o item acabado fica no lugar, apagado.
- As cores da bandeira voltaram a aparecer na fundação do clã.

### Maestria dos mares
- Depois do nível 40, a carreira segue no Sargaço, no Degelo, nas Miragens e no Eclipse: cada afundamento dá pontos naquele mar, até o grau 10. Presas raras valem mais, e o que já foi caçado também conta.
- Cada grau dá, naquele mar, 1% a mais de dano em criaturas e piratas e 1% a menos do dano deles. Também paga pérolas e dobrões. Os graus 3, 6 e 10 dão um bônus pequeno para sempre, em todos os mares.
- Três conquistas novas, com os títulos Navegador do Além e Mestre dos Mares.
- A janela Missões, o quadro ao lado da carta e a barra do capitão mostram o grau do mar.

### Passe da temporada
- Cada temporada agora tem um passe gratuito de 12 degraus, na aba Temporada da janela Missões, do nível 5 em diante. Conta e paga sozinho.
- São 16 missões em quatro levas, uma a cada cinco dias. Cada uma dá 100 pontos; cada missão do dia, 25; cada criatura da temporada, 50. Um degrau pede 150 pontos.
- Os degraus pagam moedas da temporada, pérolas conforme o nível, kits, cartas náuticas, munição de elite e dobrões. O último entrega o design da temporada.
- O passe recomeça a cada temporada, e o que não for alcançado até o fim se perde.

### Mascotes

- Os quatro mascotes ganharam desenho próprio e animado, em vez de ícones: o papagaio bate asas sobre o navio, o macaco vai de chapéu num botezinho, o gato viaja numa tina e a tartaruga nada com musgo e lampião no casco.
- Macaco e gato vão presos por uma corda, e todos viram junto com o navio. A miniatura nova aparece na oficina, no navio, no alvo e nos efeitos ativos.
- O ícone do mascote saiu da placa de nome, porque agora ele aparece no mar.

## 0.10.1 — saída do jogo e atualizações

- Sair do jogo encerra o login: para voltar, é preciso entrar de novo com a conta. Fechar a aba também encerra; recarregar a página no meio do jogo, não.
- O botão Fechar fecha a aba quando o navegador permite. Quando não permite, o jogo se encerra e diz como fechá-la.
- Atualização publicada: quem está jogando vê o aviso, espera o servidor voltar e a página se recarrega sozinha, já na versão nova e no mesmo ponto do mar. Se a recarga não trouxer a versão nova, o jogo trava até o jogador atualizar.
- Queda de conexão: o jogo tenta voltar sozinho por 5 minutos (antes eram 15 segundos), com a tela dizendo o que acontece.

## 0.10.0 — história, abordagem de capitães, canhão de reparo e aparelho do navio

### Primeiros passos
- Conta nova ganha um roteiro de seis passos ao lado da carta náutica: navegar, arpoar uma criatura, afundá-la, comprar arpões, aceitar uma missão e receber o prêmio dela. A dica muda conforme o que o capitão está fazendo, uma seta aponta a criatura mais próxima e o botão certo ganha um contorno que pulsa.
- Os passos valem em qualquer ordem. No fim, 2.000 de ouro e 300 pérolas, uma vez por conta.
- Dá para pular e retomar em Opções › Jogo. Contas que já existiam não recebem o roteiro.

### Figura de proa, velas e núcleo
- Três encaixes novos em cada navio, com três peças à escolha para cada um: Leão de bronze (dano), Serpente talhada (arpão) ou Dama da Fortuna (ouro e pérolas); Pano de corso (velocidade), Pano de tempestade (esquiva) ou Gávea de vigia (acerto); Núcleo de brasa (dano crítico), de maré (Couraça) ou de ferro (casco).
- A peça é comprada uma vez, serve a toda a frota e vai do nível 1 (capitão 10, 2.000 pérolas) ao 5 (capitão 38, 600 dobrões). Fica na aba "Proa, velas e núcleo" da loja.
- A troca é na janela do navio, fora de combate, e as predefinições guardam as três.

### História: A luz roubada
- Campanha nova em 12 capítulos, do nível 1 ao 40, contada na aba História da janela Missões: alguém levou a lente do farol, e a pista atravessa os cinco mares.
- Objetivos novos: navegar até lugares marcados com um X na carta (uma seta mostra o caminho e um anel de luz marca o ponto) e tomar navios piratas na abordagem.
- Cada capítulo abre depois do anterior, paga ouro, experiência e itens, e o desfecho fica guardado no diário.

### Abordagem de almirantes e de capitães
- Almirantes agora se rendem: com menos de 10% do casco dá para tomar a nau capitânia. A defesa é maior que a de um pirata comum, a derrota custa mais casco e a vitória dá 25% a mais de prêmio a todos que bateram.
- Capitães também podem ser abordados com menos de 20% do casco. Os marujos e sabres de quem é abordado defendem o convés; os ganchos seguram os dois navios por 3 segundos, com os canhões liberados.
- Vencendo, a recompensa de combate entre capitães é 60% maior. Quem repele fica 30 segundos livre de novos ganchos.

### Canhão de reparo
- Item novo da barra: conserta 15% do casco de um companheiro de grupo ou de clã, a até 450 de distância, mesmo em combate. Vai no aliado marcado ou, sem um, no mais avariado por perto.
- Gasta balas de remendo (loja, Suprimentos). Um navio pequeno conserta menos de um grande, o mesmo casco só aceita outro remendo depois de 6 segundos, e quem conserta alguém em luta também entra em combate.

### Designs de navio
- Os 15 designs ganharam desenho próprio em cada um dos cinco navios, em vez do casco recolorido: velas pintadas com emblema, madeira, lampiões, bandeirolas, gelo, chapas de cobre ou espuma, conforme o design.
- A figura de proa equipada aparece na proa do navio, para todos os capitães.
- A coleção, o depósito e a oficina mostram a miniatura de cada design no navio em uso.

### Ilhas e fortes
- Cada mar ganhou as suas ilhas: faróis em ruína nas Brumas, coqueirais e vilas de pescadores nas Correntes, agulhas negras com neve na Tormenta, vulcões nas Cinzas, atóis no Sargaço, geleiras no Degelo, dunas e oásis nas Miragens e um império afundado no Eclipse. A Baía do Motim e as quatro expedições também.
- Os fortes de clã mudam de desenho com a torre construída (canhões, muralha ou feitoria) e crescem a cada nível, com ferro no 3 e ouro no 5. Sem torre, são um torreão velho. A bandeira continua na cor do clã, e a pedra acompanha o mar.
- As ilhas só são baixadas no mar em que o capitão está e saem da memória quando ele muda de mar.

## 0.9.0 — navios piratas com desenho próprio

- Os 14 navios piratas e os 7 almirantes ganharam desenho próprio, em vez do navio dos jogadores escurecido: cada frota tem sua madeira, velas com emblema e enfeites do mar dela.
- As velas dos piratas giram conforme o rumo, então a cor e o emblema aparecem de qualquer lado.
- Menos fumaça em volta dos chefes e almirantes, para não esconder o desenho.

## 0.8.0 — criaturas com desenho próprio

- As 31 criaturas ganharam desenho próprio, em vez da mesma serpente recolorida: serpes com cristas e chifres diferentes, enguia, hidra de três cabeças, água-viva, tartarugas, orca, narval, baleia, polvos, escaravelho, fera vulcânica, colossos de pedra e os soberanos.
- Cada desenho só é baixado no mar em que a criatura vive e sai da memória quando o capitão muda de mar.
- A placa de nome das criaturas altas subiu, para não cobrir a cabeça.

## 0.7.0 — economia, missões do dia, arpões e expedições

### Expedições salvas
- Quem sai no meio de uma expedição, cai ou pega o servidor reiniciando retoma depois: as ondas vencidas e o tempo que restava ficam guardados, sem pagar de novo. A onda pela metade recomeça.
- O progresso é de quem abriu o mapa. Se o grupo continua lá dentro, a expedição segue com ele e não fica salva. Afundar ou estourar o tempo encerra, como antes.
- Fechar a aba em combate dentro de uma expedição não tira mais o navio da luta: ele fica até 30 segundos, como em mar aberto.

### Tipos de arpão
- Além do arpão comum, forjado de graça, há três à venda: de corda longa (1.000 de ouro por 25; alcança 380 no lugar de 240, com 10% a menos de dano), farpado (500 pérolas; 40% a mais de dano) e de obsidiana (10 dobrões; 80% a mais de dano e alcance 280).
- A escolha é no menu Arpão da barra, e a ponta de cada um tem uma cor no mar. Quando o especial acaba, o navio segue com o comum. A munição de presa e as elementais continuam valendo na ponta de todos.

### Missões do dia
- Três por dia a partir do nível 5: caçar uma criatura, enfrentar piratas (afundar ou abordar) e recolher brilhos ou destroços. São as mesmas para todos da mesma faixa de nível e trocam à meia-noite de Brasília.
- Contam sozinhas e pagam na hora, em pérolas: 300 (nível 5), 800 (10), 2.500 (20) ou 6.000 (30) cada. As três juntas pagam mais o dobro disso e, do nível 10 em diante, 5 cartas náuticas.
- Ficam na aba Do dia da janela de Missões, e o quadro da tela mostra quantas faltam.

### Economia

- A bala de ferro deixou de ser infinita: 2.500 de ouro por 1.000, uma por canhão a cada salva. Todas as contas recebem 3.000. Fora de combate, a tripulação funde até 10 salvas de graça, uma a cada 6 segundos; por isso a bala de ferro não vai ao mercado dos capitães.
- O reparo em alto-mar custa 5 de ouro a cada 1.000 de casco, a partir do nível 5. Sem ouro ele continua de graça, a 40% da velocidade.
- O ouro da caça e dos contratos que se repetem cai nos mares altos. Navios: 45% da planilha do nível 20 ao 29 e 20% do 30 em diante. Criaturas, que não gastam balas nem casco: 60% do 10 ao 19, 25% do 20 ao 29 e 12% do 30 em diante. Os destroços também pagam menos nos mares altos. Experiência e pérolas não mudam.
- Pelas contas, chegar ao nível 40 só caçando deixa de 15 a 50 milhões de ouro, no lugar de 115 a 130 milhões. Nos mares altos, a bala de ferro gasta ouro e guarda pérolas; a de elite faz o contrário.
- A munição ganhou um terceiro botão de compra na loja, com 25.000 balas.

## 0.6.0 — a nova progressão

As seis etapas do plano em `docs/PLANO_PROGRESSAO.md`. Muda a escala de tudo, e as contas são convertidas sozinhas.

### Limpeza
- Saíram do jogo as melhorias de loja, os módulos, os conveses, os oficiais (com a taverna) e os cristais. O poder do navio vem só de casco, canhões, extensões, gemas, talentos, conquistas, liga e fortes.
- Tudo volta em moeda, pelo preço cheio: ouro e pérolas de cada melhoria, módulo, encaixe, peça de convés e tempo restante de oficial, e 50 pérolas por cristal. Um recado na conversa diz quanto cada capitão recebeu.
- Mascotes viraram só companhia: continuam na conta, e as pérolas pagas por eles voltam.
- As predefinições guardam navio, canhões, extensões, mascote e design.
- Onde o prêmio era cristal ou módulo: o caldeirão dá sucata, os mercados e baús ficaram sem cristais e quem mais fere um almirante leva mais uma gema, um nível acima.

### Ligas, fortes e conquistas
- A liga virou mensal, com quatro divisões: Bronze, Prata, Ouro e Almirantado. Cada uma dá de 1% a 4% de dano enquanto o capitão estiver nela. A semana que estava aberta foi paga pela regra antiga e todos começam na Bronze.
- Pontos de elite vêm das balas de elite disparadas, almirantes, chefões, capitães, fortes e expedições; caça comum, missões e baús não contam mais.
- No fechamento, o terço de cima dos ativos ganha por um mês casco, Couraça, slots emprestados e dano por salva de elite, e sobe se cumprir pontos, dias e nível. Ninguém é rebaixado.
- Nível de Elite de 1 a 20, que nunca zera e libera quatro designs.
- Fortes: 5% de casco e dano aos membros do clã dono no mar do forte, pedágio de 5% do ouro e dos dobrões da caça desse mar (não sai de quem caçou) e renda em dobrões. O cofre do clã guarda dobrões. Os fortes das Correntes, Tormenta e Cinzas têm 1,8 milhão de casco.
- As conquistas dão bônus permanentes: atributos e slots de canhão e de extensão. São 52, com um diário para cada mar e três de elite a partir do nível 35. Os troféus saíram, e os bônus deles passaram para conquistas da carreira.

### Níveis
- 40 níveis no lugar dos 8, com a curva de experiência do GDD (46,7 milhões até o último). O posto saiu da tela.
- A cada 5 níveis a barra enche e trava até o capitão vencer um Teste de Ascensão: afundar inimigos, recolher brilhos, ajudar a derrubar um almirante ou vencer uma expedição. O prêmio cai na hora e o nível sobe onde o navio estiver.
- As missões viraram Campanha e Desafios e não travam mais o nível; as missões piratas de nível acabaram.
- Exigências de nível de canhões, peças, oficiais, mascotes, clã, fortes, estantes e gemas passaram para a escala nova.

### Mares
- Cinco mares na campanha: Farol (1), Brumas (5), Correntes (10), Tormenta (20) e Cinzas (30). O Mar das Brumas agora é permanente, entre o Farol e as Correntes; a expedição de antes virou o Coração das Brumas.
- Sargaço, Degelo, Miragens e Eclipse ficam para depois do nível 40; a Baía do Motim abre no 25.
- Farol e Brumas são de paz; das Correntes em diante o combate entre capitães é livre.
- Inimigos novos: Serpe da Névoa, Caçador de Recompensas, Incendiário da Tormenta e Corsário Afogado. O nível de cada inimigo aparece junto do nome.
- O almirante surge a cada 50 piratas afundados no mar (25 nas Brumas). Quem dá o último disparo recebe 15% a mais do prêmio, e o almirante ferido não se cura.

### Builds
- Quinze talentos de 20 pontos no lugar da árvore de habilidades, comprados com ouro, pérolas e dobrões. Não há limite de pontos nem redistribuição.
- Extensões novas (vigas, relíquia, velame, lanternas e torre de arpoador), de nível 1 a 5, em 5 a 32 encaixes por casco e até 60 comprados. Valores inteiros somam; percentuais são a média de todas as peças, e a janela do navio avisa quando misturar tipos está diluindo o bônus.
- Canhão relâmpago (nível 10, em pérolas) e canhão quebra-mar (nível 20, em dobrões, com alcance maior). Melhorar canhões pede sucata, que vem dos piratas e do desmanche de canhões guardados.
- Moedas novas: dobrão (piratas da Tormenta em diante, almirantes e Cemitério) e sucata.
- Até 100 slots de canhão extras; os últimos 35 em dobrões.
- Cemitério de Naufrágios refeito: solo, 15 cartas náuticas para entrar, 12 ondas em 25 minutos e baú com pérolas, dobrões e gemas.
- Canhão soberano (nível 32, 350 dobrões por peça): alcança mais longe e, a cada dez salvas de elite, a seguinte sai em sobrecarga, com 25% a mais de dano. Cada melhoria gasta uma planta da Fenda Vulcânica; as duas últimas pedem o nível 35.
- Gemas do nível 1 ao 10, com encaixes por tipo em cada design: dois de ataque (rubi, esmeralda, topázio), dois de defesa (água-marinha, ametista) e um especial (granada, opala). A fusão custa ouro até o nível 4, pérolas do 5 ao 7 e dobrões do 8 ao 10, e dá para fundir e comprar várias de uma vez. Os encaixes do mascote saíram.
- Inimigos da Tormenta soltam gemas de nível 2 e os das Cinzas, de nível 3.
- Fenda Vulcânica refeita: 30 cartas náuticas, 15 ondas de criaturas e piratas em 40 minutos, e baú com 32 mil pérolas, 650 dobrões, uma planta e gemas de nível 5 ou 6. A última onda das expedições de grupo também paga selos.
- A forja de pontos, as folhas de habilidade e as extensões antigas saíram.

### Combate
- Cada canhão é uma peça: compra-se, encaixa-se e guarda-se um a um, e todos disparam juntos. O dano da salva é a soma de canhão e bala, peça por peça.
- Cinco tipos: ferro (o inicial), almirante (nível 5), relâmpago, quebra-mar e soberano. Cada tipo sobe até o nível 5, e a melhoria vale para todas as peças iguais.
- Fórmula nova: acerto menos esquiva entre 15% e 100%, dano extra menos prevenção entre 25% e 250%, crítico por bala e recarga vinda dos canhões, nunca abaixo de 2 s.
- As seis armas antigas (longo, morteiro, sentinela, estandarte, cometa e a de bronze) saíram, com a postura de cerco e o Grito de Guerra.
- Brasa e geada passam a ser munição de elite, paga em pérolas. A bala de cinza viva, a mais forte, custa dobrões e fere mais os almirantes e a Couraça.

### Navios e inimigos
- Cascos com vida, Couraça e slots de canhão próprios (de 20 na chalupa ao galeão). O nível não dá casco.
- Fragata e galeão custam pérolas e dobrões. O casco dos piratas das Correntes em diante e dos almirantes voltou ao da planilha.
- Vida, dano e prêmios de criaturas, piratas, almirantes e chefões refeitos. Ouro, pérolas e munição estão numa escala maior.

### Contas
- A conversão é automática: saldos e estoques acompanham a escala nova, as armas compradas voltam em moeda e cada navio recebe a bateria completa de canhões de ferro.

- A melhor folha de habilidades vira talentos (habilidade cheia = 10 pontos); cada ponto que sobrava vira 300 pérolas e os cristais da forja voltam. Extensões antigas viram pérolas e cristais, e o ouro dos encaixes extras volta, com os encaixes mantidos.
- As gemas encaixadas vão para os encaixes do tipo delas; as que não cabem e as do mascote voltam para a bolsa. Cada peça da Fenda vira 5 cartas náuticas.
- Os níveis 1 a 8 viram 1, 10, 15, 20, 25, 30, 35 e 40, com os testes de antes já vencidos e a mesma fração da barra. Quem estava num mar que fechou volta para o Mar do Farol.

### Bastidores
- `server/test/balanco.test.ts` simula os combates e acusa quando o tempo para afundar sai da meta.

## 0.5.0 — a janela do navio

### Janela
- Quatro abas: Vista geral, Equipamento naval, Depósito e Propulsor. A estrela fixa a janela (Esc e as outras janelas não a fecham) e o ponto de interrogação explica a aba.
- Vista geral: retrato do capitão (oito desenhos), troca de nome, designs com favoritos e busca, dados da conta e atalhos para emblemas, títulos e acesso.
- Equipamento naval: peças guardadas e equipadas lado a lado, botões de encher e esvaziar a categoria e os valores do navio recalculados a cada clique.
- Depósito: tudo o que é seu, com busca, filtro e ordem. Propulsor: de onde vem a velocidade, melhoria das velas e comparação dos cascos.
- Habilidades e Oficina continuam, por botões na coluna das predefinições.

### Mares
- Acabou a divisão em Águas Calmas, Mar Aberto e Mar Bravo: no Mar do Farol, criaturas e navios piratas aparecem em qualquer parte do mapa, como nos outros mares. A carta náutica perdeu os anéis e mostra o nome do mar.

### Regras
- Predefinições: até 10, com nome. Cada uma guarda navio, canhões, peças, mascote e design, e o que muda no navio vale para a que está ativa.
- A mesma extensão ou módulo serve a vários navios, uma vez em cada; antes era preciso comprar outra.
- Cada design guarda as próprias gemas, agora com cinco encaixes. Trocar de design só fora de combate.
- Encaixes novos: até três de extensão (ouro) e dois de módulo (pérolas), valendo em todos os navios.
- O nome do capitão pode mudar a cada 30 dias; é também o nome para entrar no jogo.

## 0.4.0 — sem porto seguro, barra nova

### Regras
- O porto seguro acabou em todos os mares. Loja, missões, mercado, oficina, taverna, caldeirão e expedições atendem de qualquer lugar.
- Mexer no navio (trocar de navio, folha de habilidades, módulos e extensões) e partir para expedições só pede estar fora de combate.
- Atacar e abordar só valem com o alvo dentro do alcance: de longe nada acontece, e o navio nunca vai atrás do alvo sozinho. Se o alvo se afasta, os tiros esperam ele voltar ao alcance.
- No Mar do Farol os capitães surgem no meio do mar; nos mares de combate livre, num ponto aberto qualquer.
- Fora de combate, a tripulação forja arpões de graça até o mínimo de 20, um de cada vez.
- A Regata das Boias larga e termina na boia de bandeira, no meio do Mar do Farol.

### Barra de baixo
- Medidores de Couraça, Casco, recarga e experiência, com o botão de centralizar a câmera no meio.
- Quatro páginas de dez atalhos (teclas 1 a 0), trocadas pelas setas ou pela roda do mouse.
- Fileira de comandos: atacar, parar, abordar, munição, arpão, itens nos outros, itens em você, outros itens, caldeirão e reparar. A segunda página traz canhões, conjuntos e janelas.
- Menus suspensos com busca, alfinete para ficar abertos e quantidades sempre atualizadas. Com o cadeado aberto, os itens podem ser arrastados para os atalhos.
- Reparar de novo interrompe o reparo.

## 0.3.1
- Evento e missões não ficam mais por cima da carta náutica quando ela é movida: os painéis da direita desviam dos que o jogador arrastou.

## 0.3.0 — oito níveis, oito mares

### Progressão
- Agora são 8 níveis, um por mar: Farol, Correntes, Sargaço, Tormenta, Degelo, Cinzas, Miragens e Eclipse. Mar novo no futuro é nível novo.
- Para subir: receber as três missões do nível e alcançar a meta de experiência. Isso libera a missão pirata do mar, e recebê-la sobe o nível e abre o mar seguinte.
- Passar da meta é livre: a experiência continua somando e já vale no nível seguinte.
- Dentro do nível, a experiência rende postos: cada um dá um ponto de habilidade e mais casco.
- Navios, armas, equipamentos, oficiais, mascotes e mapas bônus foram redistribuídos entre os 8 níveis.
- Contas antigas passam para o nível do mar que já tinham aberto, com o mesmo posto, ouro, navios e itens.

### Combate entre capitães
- O Mar do Farol é todo de paz: capitães não se enfrentam, nem em guerra de clãs. Os fortes de lá continuam em disputa, mas só revidam.
- Do Mar das Correntes em diante o combate é livre fora do porto, com qualquer diferença de nível.

### Mares
- Mares cerca de um terço maiores de cada lado, com ilhas novas e as criaturas mais espalhadas.
- Criatura afundada não volta na hora: outra aparece depois de uma espera sorteada (de meio a dois minutos e meio, conforme a criatura), num ponto qualquer do mar.
- O mapa-múndi mostra o casco das criaturas, se o mar tem combate entre capitães e a missão que o abre.

## 0.2.0 — revisão geral

### Contas e segurança
- Código de recuperação no cadastro, "Esqueci a senha" na entrada e aba Conta nas opções. Senhas novas têm no mínimo 8 caracteres; as antigas continuam valendo.
- Limite de erros de senha por conta e de conexões por endereço; o endereço do jogador não pode mais ser forjado.
- Denúncias, silêncio, expulsão, banimento, filtro de ofensas e nomes reservados.
- Sair da conta fecha o jogo aberto com ela, e dá para sair dos outros aparelhos de uma vez.
- Pedidos inválidos não derrubam o servidor nem dão itens de graça.

### Mundo
- Fechar a página em combate não salva mais o navio: ele fica no mar até a luta esfriar.
- Quem volta retoma o mesmo navio, sem renascer.
- "Crítico!" só aparece quando boa parte da salva acerta em cheio; antes, com muitos canhões, saía em todo tiro.
- A carta mostra capitães de fora do grupo e do clã só quando estão por perto; os do clã aparecem em verde.
- Mercado com busca por item ou vendedor, ordem por preço, páginas e histórico dos seus negócios.

### Interface
- Por enquanto o jogo é só para computador: no celular aparece um aviso no lugar da entrada.
- Inglês completo: janelas, itens, missões, criaturas, avisos do servidor e nomes no mar. Só o que os capitães escrevem fica como veio.
- O chat acompanha as mensagens novas até você rolar para cima; painel do grupo não fica mais atrás do alvo nem do menu.
- Com a janela do mercado aberta, o vendedor vê a venda e pode recolher o ouro na hora.

### Desempenho e operação
- Artes em WebP (35 MB → 7,5 MB), arquivos comprimidos e guardados pelo navegador.
- Tráfego do jogo cerca de 60% menor com muitos capitães juntos.
- Cópia automática do banco a cada 12 horas, progresso salvo a cada 5 segundos (sem travar o mar) e avisos de falha por webhook.
- Antes de atualizar o banco, o servidor guarda uma cópia dele ao lado (`seawar.db.antes-vN`).
- Prêmio da liga entregue e gravado na mesma operação.
- Regras do mar divididas por assunto em `server/src/game/world/`.
- Endereço inválido responde 400; páginas com CSP e, sob HTTPS, HSTS.
- Verificação automática no GitHub (tipos, testes e build) e primeiros testes do cliente.

## 0.1.0 — primeira publicação

Primeira versão aberta do Seawar.

### Mundo e combate
- Mar do Farol com porto seguro e mares ligados por passagens: Correntes (tropical), Tormenta (polar), Cinzas, Miragens e Eclipse, cada um com nível mínimo e Prova de capitão.
- Combate em tempo real contra criaturas marinhas, frotas piratas e almirantes; PvP fora do porto nos mares que permitem.
- Munições normais, de elite e elementais; canhões com níveis; arpões, minas, foguetes, escudo e abordagem.
- Mapas bônus montados com peças, raide em grupo na Baía do Motim e o Selo da Fenda.

### Progresso
- Contas com progresso salvo, nível até 60, árvore de habilidades, módulos, extensões, cristais e forja.
- Oficina: conveses com encaixes, gemas, mascotes e designs de navio.
- Missões, conquistas e títulos, troféus e a Liga de Capitães com expedições.
- Facções elementais com reputação e contratos.

### Social e economia
- Grupos de caça com divisão de recompensas, clãs com diplomacia (aliança, guerra e pacto), fortes com torres, imposto e mercenários.
- Liga com divisões e pódio por temporada, eventos (Maré Dourada, Kraken, Corrida das Pérolas) e quatro temporadas do ano com moeda, criatura, mercado e design próprios.
- Mercado dos capitães, Barraca do Festival, Salão da Liga e o Caldeirão das Marés.
- Chat geral, do mar, de grupo, de clã e privado, com filtros e lista de ignorados.

### Interface
- Câmera isométrica com clima por mar, biomas, destroços coletáveis, redemoinhos nas passagens e pilar de luz na chegada.
- HUD ajustável, duas barras de atalhos, conjuntos, teclas configuráveis, opções de gráficos.
- Som sintetizado com música ambiente e volumes separados; interface em português ou inglês.
