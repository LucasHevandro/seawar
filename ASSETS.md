# Guia de sprites

Este guia é para quem vai produzir a arte final, seja um artista contratado, assets comprados ou você mesmo no Blender.

O jogo lê `client/public/assets/manifest.json`. Cada entrada aponta para um PNG ou WebP. Se a entrada não existir ou a imagem não carregar, o jogo desenha uma arte procedural simples no lugar. Por isso dá para trocar um sprite de cada vez.

## A câmera do jogo (leia isto primeiro)

O servidor simula um **mar plano** com coordenadas `(x, y)`. A tela mostra esse mar através de uma **câmera ortográfica inclinada a 45°**, a vista "três quartos" clássica do gênero.

- Na horizontal, **1 unidade do mundo = 1 pixel**.
- No plano do mar, a profundidade (`y`) é achatada: `sin(45°) ≈ 0,707` pixel por unidade.
- A altura (mastros, fumaça) sobe na tela `cos(45°) ≈ 0,707` pixel por unidade.
- A câmera fica **sempre parada**, olhando "para o norte". Quem gira é o navio, nunca a câmera.
- O sol também fica parado: vem do alto, à esquerda e ao fundo. As sombras caem para a direita e para a frente.

A inclinação aparece no manifesto como `"projection": { "elevation": 45 }`. Se o artista preferir outro ângulo (30°, por exemplo), basta mudar esse número. O jogo ajusta o achatamento sozinho, mas **todos** os sprites precisam ser renderizados com o mesmo ângulo.

## Fluxo de trabalho

1. Rode o projeto com `npm run dev` e abra `http://localhost:5173/tools/bake.html`.
2. Clique em **Gerar e salvar sprites**. Isso renderiza modelos 3D provisórios (navios, criaturas, ilhas) com a câmera e a luz descritas acima e grava os PNGs e o `manifest.json` em `client/public/assets/`. Use os arquivos gerados como **gabarito** de tamanho, âncora e ordem das direções.
   Para refazer só uma parte: **Gerar só criaturas e piratas** ou **Gerar só ilhas e torres**. Com `?so=chave1,chave2` no endereço, só essas.
3. Substitua cada PNG pela arte final com o mesmo nome, ou crie um nome novo e aponte o manifesto para ele.
4. Aumente o campo `"version"` do manifesto. Isso força o navegador a baixar as imagens novas.

> Se você rodar o `bake.html` de novo, ele **sobrescreve** `client/public/assets/`. Depois de colocar a arte final, guarde os originais em outra pasta ou não use mais o gerador.

## Tipos de sprite

### `directional`: navios e criaturas

Uma folha de sprites em que cada **linha é uma direção** e cada **coluna é um quadro de animação**.

```
          quadro 0   quadro 1   ...   quadro F-1
dir 0    [ proa → direita ]                      ← navio de perfil, indo para o leste
dir 1    [ girou 360°/N no sentido horário, visto de cima ]
...
dir N-1
```

- **Direção 0: proa apontando para +X, a direita da tela.** Cada linha seguinte gira o navio `360°/N` no **sentido horário visto de cima**. Na direção N/4 a proa aponta para a câmera (para baixo na tela) e na 3N/4 aponta para longe dela.
- Todos os quadros têm o mesmo tamanho (`frameW × frameH`), sem espaço entre eles.
- **Âncora (`anchorX`, `anchorY`) = o ponto onde o centro do casco toca a água.** É ali que fica a posição do servidor. Os mastros sobem acima da âncora.
- A animação precisa fechar em loop: o último quadro emenda no primeiro.
- O fundo deve ser transparente. A sombra do navio sobre a água vem desenhada no sprite, preta e semitransparente. A água em si **não** entra no sprite.
- A parte submersa do casco não aparece: corte tudo abaixo da linha d'água.

### `rotated`: uma direção só, girada pelo jogo

Uma linha só, com a proa para a direita. **Não combina com a câmera inclinada**, porque o navio "deita". Use só para objetos rasos e planos, como manchas ou destroços.

### `static`: ilhas e construções

Uma imagem única, renderizada com a mesma câmera. A âncora é o pixel que fica sobre o **centro do objeto ao nível da água**.

## Cor do jogador (`mask`)

Navios de jogadores podem ter uma **máscara** com o mesmo tamanho e layout da folha principal:

- **branco** onde entra a cor do jogador (faixa do casco, faixas das velas, bandeira);
- **transparente** no resto, inclusive onde a parte pintável fica escondida atrás de outra peça;
- tons intermediários de alfa geram bordas suaves.

O jogo **multiplica** a cor do jogador sobre o sprite nas áreas da máscara. Então, na folha principal, essas áreas devem ser **branco ou cinza claro com toda a luz e sombra** do render. A cor herda o sombreado.

No Blender, renderize uma segunda passada com os materiais pintáveis em branco emissivo e todo o resto em preto opaco, para que as peças da frente escondam as de trás. Depois converta a luminância em alfa. O `bake.html` faz exatamente isso. Veja a função `maskMode`.

## Exemplo de manifesto

```json
{
  "version": 3,
  "projection": { "elevation": 45 },
  "sprites": {
    "sloop": {
      "type": "directional",
      "image": "sloop.webp",
      "mask": "sloop_mask.webp",
      "frameW": 224, "frameH": 216,
      "anchorX": 112, "anchorY": 128,
      "directions": 32, "frames": 8, "fps": 6,
      "scale": 1
    },
    "island_0": { "type": "static", "image": "island_0.webp", "anchorX": 290, "anchorY": 270 }
  }
}
```

| Campo | Significado |
|---|---|
| `type` | `directional`, `rotated` ou `static` |
| `image` / `mask` | arquivos dentro de `client/public/assets/` |
| `frameW`, `frameH` | tamanho de um quadro, em pixels |
| `anchorX`, `anchorY` | ponto de contato com a água, dentro do quadro ou da imagem |
| `directions` | número de linhas (32 para navios, 16 basta para criaturas) |
| `frames`, `fps` | quadros por direção e velocidade da animação |
| `scale` | escala de desenho: use `0.5` para arte renderizada em 2x, por exemplo |

## Chaves usadas pelo jogo hoje

| Chave | O que é | Tamanho de referência |
|---|---|---|
| `sloop` | Chalupa, navio inicial (o servidor manda `model: "sloop"`) | casco de ~120 unidades de comprimento |
| `escuna` | Escuna Ligeira, 2 mastros, casco fino | ~0,9× a chalupa |
| `bergantim` | Bergantim, 2 mastros altos | ~1,1× |
| `fragata` | Fragata, 3 mastros, bateria longa | ~1,3× |
| `galeao` | Galeão de Guerra, 4 mastros, 2 fileiras de canhões | ~1,5× |
| `<navio>_icon.webp` | miniatura do estaleiro: só um WebP, sem entrada no manifesto; navio de lado, proa para a direita, recortado no contorno | mesma escala do sprite |
| `serpe`, `abissal`, `kraken`, `colosso`… | as 31 criaturas, uma folha por chave de `MONSTERS` (`shared/src/monsters.ts`), sempre com `lazy: true`. O tamanho (`scale` de `MONSTERS`) já vem na folha: 24 direções × 8 quadros | ~110 unidades de comprimento × `scale` |
| `corsario`, `saqueador`, `alm_farol`… | os 21 navios piratas e almirantes, uma folha por chave de `MONSTERS`, com `lazy: true`: 24 direções × 6 quadros, sem máscara de cor | comprimento da chalupa × `scale` |
| `fortaleza_<mar>` | o chão da ilha de clã de cada mar: anel de terra com muralha baixa, oito terreiros e a lagoa. Uma imagem só, sem máscara, `lazy: true` | raio 300 (`FORT.radius`); os terreiros ficam onde `slotAt` diz, em `shared/src/clan.ts` |
| `fortaleza` | a fortaleza do meio da ilha. Uma direção, 6 quadros (a bandeira tremula), com `mask` na bandeira e nos estandartes para a cor do clã dono | base de ~120 px |
| `forte_vigia_1` … `_5`, `forte_defensiva_…`, `forte_ofensiva_…`, `forte_bastiao_…` | as quatro torres das ilhas de clã, nos cinco níveis, no mesmo formato da fortaleza. O jogo muda a cor da pedra em cada mar (`FORT_STONE` em `client/src/ilhas.ts`) | base de ~90 px no tamanho 1 |
| `dz_<design>_<navio>` e `dz_<design>_<navio>_icon.webp` | os 15 designs de navio, um desenho para cada um dos cinco cascos, com a miniatura. 24 direções × 4 quadros, sem máscara, `lazy: true`. Modelos em `client/tools/designs.js` | igual ao navio |
| `proa_<figura>_<navio>` e `proa_<figura>_<navio>_d` | a figura de proa sozinha (leão, serpente ou dama), já recortada pelo casco que a esconde; o jogo a desenha por cima do navio. 32 direções no casco comum; 24 (`_d`) nos navios com design | igual ao navio |
| `pet_<mascote>` e `pet_<mascote>_icon.webp` | os mascotes, uma folha por chave de `PETS` (`shared/src/workshop.ts`), com a miniatura quadrada das janelas. 24 direções × 8 quadros, `lazy: true`. O papagaio vem sem sombra, porque voa: quem a desenha é o jogo. Modelos em `client/tools/mascotes.js`; para refazer, **Gerar só mascotes** | ~55 px de comprimento (a folha sai em 1,5×) |
| `island_0` … `island_7` | as 8 ilhas, na ordem de `ISLANDS` em `shared/src/constants.ts` (Mar do Farol) | raio do campo `r` de cada ilha |
| `ilha_<mar>_<tamanho><n>` | ilhas dos outros mares e das expedições. Tamanho `p`, `m` ou `g` (raio 60, 88 ou 114) e `n` de 1 a 3 nos mares, 1 a 2 nas expedições. Quem escolhe o desenho de cada ilha é `islandArt`, em `client/src/ilhas.ts`; os modelos estão em `client/tools/lugares.js` | o raio do tamanho; o jogo ajusta até ±25% para o raio `r` da ilha |

O **tamanho no mundo importa**: as colisões das ilhas usam o raio `r` do servidor. Uma ilha desenhada muito maior ou menor que `r` fica estranha, porque o navio para "no meio da areia" ou "longe da praia".

Para um **navio novo**, acrescente o modelo em `SHIP_MODELS` (`shared/src/constants.ts`), a entrada no manifesto e a miniatura `<chave>_icon.webp`. Enquanto o sprite não existir, o jogo desenha a chalupa ampliada pelo campo `scale` do modelo.

Um **design novo** é uma linha em `LISTA`, em `client/tools/designs.js`, com a mesma chave de `DESIGNS` (`shared/src/trophies.ts`). Clique em **Gerar só designs e figuras de proa**, ou abra `bake.html?so=liga` para refazer só um (`so=proa` refaz as figuras).

Uma **criatura nova** precisa de uma folha com a mesma chave de `MONSTERS`; um teste do cliente avisa se faltar. Os modelos provisórios ficam em `client/tools/criaturas.js`: acrescente uma linha em `CRIATURAS`, escolhendo a família (serpe, tartaruga, cetáceo, colosso…) e as cores, e clique em **Gerar só criaturas e piratas** (ou abra `bake.html?so=orca,corsario` para refazer só algumas) no `bake.html`, que não mexe nas outras artes. Depois de colocar arte final numa criatura, não use mais esse botão. Os **navios piratas** seguem a mesma regra: o visual de cada frota (madeira, velas, emblema, enfeites) fica em `client/tools/piratas.js`, e o casco vem do campo `sprite` de `MONSTERS`.

Entradas com `"lazy": true` só são baixadas quando aparecem no mar. Use isso para navios e criaturas que poucos jogadores veem; o navio inicial deve vir no carregamento.

## Render no Blender, passo a passo

1. No Blender, que usa Z para cima, modele com a proa apontando para **+X** e a origem no centro do casco, na linha d'água (Z=0).
2. Use uma câmera **ortográfica** com **rotação X = 45°** (0° olha direto para baixo; 45° dá a elevação de 45°), posicionada do lado −Y e olhando para a origem. Ajuste a escala ortográfica para que 1 unidade = 1 pixel: com resolução de largura `W`, a escala ortográfica é `W`.
3. Use uma luz de sol fixa vinda do alto, à esquerda e ao fundo, e um "shadow catcher" no plano da água para as sombras ficarem transparentes.
4. Anime o modelo (bandeira, velas, balanço) num ciclo de F quadros.
5. Para cada direção `d` de 0 a N-1, gire o **modelo** em `-d × 360°/N` em torno do eixo vertical e renderize os F quadros.
6. Monte a folha: uma linha por direção, uma coluna por quadro. TexturePacker, ImageMagick (`montage -tile Fx -geometry +0+0`) ou um script Python fazem isso.
7. Faça a passada da máscara (veja acima) com exatamente os mesmos ângulos.

## Desempenho

Folhas grandes pesam. 32 direções × 8 quadros de 224×216 ocupam cerca de 50 MB de memória de vídeo por folha. Para a arte final:

- use **WebP** (arquivos de 3 a 5 vezes menores, com transparência);
- use **16 direções** em criaturas e objetos pequenos;
- use **menos quadros** em criaturas que aparecem em grande número;
- se o navio for renderizado em 2x para telas retina, use `scale: 0.5` e confira o consumo de memória.

## Ferramenta de desenvolvimento

`POST /dev/save-asset`, usado pelo `bake.html`, só aceita conexões da própria máquina e fica **desligado em produção** (`npm start` ou `NODE_ENV=production`).

## Sons

As gravações ficam em `client/public/sons/` (AAC). Todas são de **domínio público (CC0)**, baixadas do OpenGameArt em 23/12/2026,
com a licença conferida na página de cada pacote. O crédito não é obrigatório, mas fica registrado:

| Uso | Pacote | Autor |
|---|---|---|
| Canhões, impactos, naufrágio | [Battle at Sea](https://opengameart.org/content/battle-at-sea) | Thimras |
| Tiros e estouros | [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx) | rubberduck |
| Água | [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | rubberduck |
| Madeira, metal, vidro | [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) | rubberduck |
| Criaturas | [80 CC0 creature SFX](https://opengameart.org/content/80-cc0-creature-sfx) e [#2](https://opengameart.org/content/80-cc0-creture-sfx-2) | rubberduck |
| Rugido grave | [Deep monster roar](https://opengameart.org/content/cc0-deep-monster-roar) | trazzz123 |
| Espadas | [20 sword sound effects](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) | StarNinjas |
| Ondas | [Beach ocean waves](https://opengameart.org/content/beach-ocean-waves) | jasinski |
| Chuva e trovão | [Rain, long thunder](https://opengameart.org/content/rain-long-thunder) | WuxiaScrub |
| Mar, vento, fogo, noite | [Nature ambiences](https://opengameart.org/content/cc0-nature-rain-water-ambiences-11-long-field-recordings-%C2%B7-52-min) | yorgen (AustralWaves) |
| Música de cruzeiro | [Eyes of the Ocean](https://opengameart.org/content/eyes-of-the-ocean), [The Frigid Seas](https://opengameart.org/content/the-frigid-seas) | Tsorthan Grove, Joth |
| Música de combate e de chefe | [Pirate Indenture](https://opengameart.org/content/pirate-indenture), [Chest of Adventure](https://opengameart.org/content/chest-of-adventure), [The Final Battle](https://opengameart.org/content/the-final-battle) | Eldritch Grim, Eldritch Grim, skrjablin |

Para trocar um som, ponha outro arquivo com o mesmo nome (`canhao_1.aac`, `canhao_2.aac`…) e aumente `VERSION` em `client/src/sons.ts`;
o número de versões de cada efeito está em `CLIPS`. Os laços (`LOOPS`) têm a duração anotada e repetem o primeiro segundo no fim.
`client/tools/sons.html` toca tudo, para conferência.
