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
| `corsario`, `saqueador`, `bucaneiro`, `cacador`, `incendiario`, `naufrago`, `afogado` | navios piratas (frotas). Sem arte, usam o sprite do modelo de navio (`sprite` em `MONSTERS`) escurecido | o tamanho do modelo de navio |
| `alm_farol`, `alm_correntes`, `alm_tormenta`, `alm_cinzas` | naus capitânias dos almirantes piratas, maiores que a escolta | ~1,5–1,75× |
| `forte` | forte de clã (torre de pedra numa ilha, parada). Um sprite serve a todos os mares; a bandeira deve aceitar a cor do clã dono (`tint`). Sem arte, o jogo desenha uma torre procedural | base de ~70 px de diâmetro, ~140 px com a bandeira |
| `island_0` … `island_7` | as 8 ilhas, na ordem de `ISLANDS` em `server.js` | raio do campo `r` de cada ilha |
| `brumas_island_0` … `brumas_island_7` | rochedos do Mar das Brumas, na ordem de `MAPS.brumas.islands` em `shared/src/maps.ts` (sem arte, usa o desenho procedural) | raio do campo `r` de cada rochedo |
| `coracao_island_0` … `coracao_island_7` | rochedos do Coração das Brumas (mapa bônus), na ordem de `MAPS.coracao.islands` | raio do campo `r` de cada rochedo |
| `correntes_island_0` … `correntes_island_7` | ilhas do Mar das Correntes (nível 10+), na ordem de `MAPS.correntes.islands` | raio do campo `r` de cada ilha |
| `tormenta_island_0` … `tormenta_island_7` | ilhas do Mar da Tormenta (nível 20+), na ordem de `MAPS.tormenta.islands` | raio do campo `r` de cada ilha |
| `cinzas_island_0` … `cinzas_island_7` | ilhas de basalto do Mar das Cinzas (nível 30+), na ordem de `MAPS.cinzas.islands` | raio do campo `r` de cada ilha |
| `naufragios_island_0` … `naufragios_island_7` | cascos encalhados do Cemitério de Naufrágios (mapa bônus), na ordem de `MAPS.naufragios.islands` | raio do campo `r` de cada casco |
| `fenda_island_0` … `fenda_island_7` | cones de lava esfriada da Fenda Vulcânica (mapa bônus), na ordem de `MAPS.fenda.islands` | raio do campo `r` de cada cone |

O **tamanho no mundo importa**: as colisões das ilhas usam o raio `r` do servidor. Uma ilha desenhada muito maior ou menor que `r` fica estranha, porque o navio para "no meio da areia" ou "longe da praia".

Para um **navio novo**, acrescente o modelo em `SHIP_MODELS` (`shared/src/constants.ts`), a entrada no manifesto e a miniatura `<chave>_icon.webp`. Enquanto o sprite não existir, o jogo desenha a chalupa ampliada pelo campo `scale` do modelo.

Uma **criatura nova** precisa de uma folha com a mesma chave de `MONSTERS`; um teste do cliente avisa se faltar. Os modelos provisórios ficam em `client/tools/criaturas.js`: acrescente uma linha em `CRIATURAS`, escolhendo a família (serpe, tartaruga, cetáceo, colosso…) e as cores, e clique em **Gerar só as criaturas** no `bake.html`, que não mexe nas outras artes. Depois de colocar arte final numa criatura, não use mais esse botão. Um **navio pirata** também pode ter arte própria: com a entrada `corsario`, por exemplo, o jogo deixa de usar o navio escurecido.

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
