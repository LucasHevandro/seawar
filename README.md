# Seawar

MMO naval para navegador: combate em tempo real entre navios e criaturas marinhas, vista isométrica e progresso salvo por conta.

## Requisitos

- Node.js **22.13 ou mais novo** (usa o SQLite embutido, `node:sqlite`)

## Rodando em desenvolvimento

```bash
npm install
npm run dev
```

Abra **http://localhost:5173**, crie uma conta e jogue. Para testar com dois capitães, use uma janela anônima.

O `npm run dev` sobe duas coisas:

| | Porta | O quê |
|---|---|---|
| cliente (Vite) | 5173 | a página do jogo, com recarga automática |
| servidor | 3000 | simulação, contas, WebSocket (`/ws`), API (`/api/*`) |

O Vite repassa `/api`, `/ws` e `/dev` para o servidor. O servidor reinicia sozinho quando você edita o código dele.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor + cliente em modo desenvolvimento |
| `npm test` | testes do servidor (contas, banco, simulação) |
| `npm run typecheck` | verificação de tipos dos três pacotes |
| `npm run build` | gera o cliente em `client/dist/` |
| `npm start` | servidor em modo produção, servindo `client/dist/` (rode `npm run build` antes) |

## Estrutura

```
shared/   constantes do jogo e protocolo de mensagens (usados pelos dois lados)
server/   servidor autoritativo
  src/game/world.ts      o passo da simulação (20 ticks/s); as regras ficam em src/game/world/, um arquivo por assunto
  src/net/game-server.ts WebSocket: autenticação, snapshots por área de visão, chat
  src/net/http.ts        API de contas, arquivos estáticos, gravação de sprites (dev)
  src/auth.ts            senhas (scrypt) e sessões (token)
  src/db/                Repo (interface) e SqliteRepo
client/   jogo no navegador (Vite + TypeScript)
  src/render.ts   mar, navios, ilhas, minimapa (câmera isométrica)
  src/fx.ts       partículas e efeitos
  src/tiros.ts    balas, arpões e foguetes: disparo, voo, impacto e tranco
  src/sprites.ts  carrega client/public/assets/manifest.json
  src/art.ts      arte procedural usada quando falta um sprite
  tools/bake.html gera sprites provisórios em 3D — veja ASSETS.md
  tools/sons.html toca cada som, ambiente e tema, para conferência
```

O servidor decide tudo. O cliente só manda intenções (mover, mirar, trocar munição, conversar) e desenha o que o servidor envia.

## Contas e banco de dados

- O banco fica em `data/seawar.db` (fora do Git). Para começar do zero, apague a pasta `data/` com o servidor parado.
- Senhas são guardadas com scrypt. O navegador guarda só um token de sessão (30 dias); o banco guarda o hash desse token.
- O progresso (ouro, abates, naufrágios) é salvo a cada 5 segundos, ao desconectar e ao desligar o servidor (Ctrl+C).
- Cada conta só pode estar conectada em uma janela. Ao entrar em outra, a anterior é desconectada e o navio continua de onde estava.
- Quem cai ou fecha a página em combate deixa o navio no mar até a luta esfriar (no máximo 30 segundos).
- No cadastro aparece um código de recuperação, a única forma de trocar uma senha esquecida (não há e-mail). Em Opções › Conta dá para trocar a senha e criar outro código.
- **PostgreSQL depois:** todo acesso ao banco passa pela interface `Repo` (`server/src/db/repo.ts`): escreva um `PostgresRepo` com os mesmos métodos e troque em `server/src/index.ts`. As gravações de cada conta já passam por uma fila (`inOrder`), uma de cada vez. Falta fazer o mesmo por clã: com o SQLite as gravações são imediatas, mas num banco pela rede duas mudanças seguidas no mesmo cofre poderiam chegar fora de ordem.
- **Limite atual:** o mundo inteiro vive na memória de um processo. Para crescer além dele, o caminho é um processo por mar, com um serviço comum para contas, clãs e mercado; hoje isso não existe.

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | 3000 | porta do servidor em produção |
| `GAME_PORT` | 3000 | porta do servidor em desenvolvimento (o proxy do Vite segue esta variável) |
| `CLIENT_PORT` | 5173 | porta do Vite em desenvolvimento |
| `DB_FILE` | `data/seawar.db` | arquivo do banco |
| `NODE_ENV` | — | `production` tem o mesmo efeito de `npm start` |
| `TRUST_PROXY` | — | `1` atrás de um proxy reverso: os limites por endereço usam o que o proxy informa (`X-Real-IP` no Railway; nos outros, o último de `X-Forwarded-For`) |
| `ADMINS` | — | nomes dos capitães que moderam, separados por vírgula |
| `BACKUP_DIR` | `backups/` ao lado do banco | pasta das cópias de segurança |
| `ALERT_WEBHOOK` | — | endereço (Discord, Slack…) que recebe avisos de erro fatal, falha ao gravar e falha na cópia do banco |
| `MAX_CONNS_PER_IP` | 12 | conexões de jogo por endereço |
| `MAX_CONNS` | 500 | conexões de jogo no total |
| `SEAWAR_EVENT` | — | **só desenvolvimento**: liga um evento ao subir (`mare_dourada`, `kraken` ou `perolas`) |
| `SEAWAR_SEASON` | — | **só desenvolvimento**: força a temporada (`geada`, `regata`, `farol`, `brumas` ou `nenhuma`) |

As duas últimas são ignoradas em produção.

## Publicação

O servidor de produção é um processo só: serve o cliente compilado, a API de contas e o WebSocket na mesma porta.

### Com Docker (recomendado)

```bash
docker build -t seawar .
docker run -d --name seawar -p 3000:3000 -v seawar-data:/data --restart unless-stopped seawar
```

- O banco SQLite fica no volume `/data` (`DB_FILE=/data/seawar.db`). Sem o volume, o progresso some quando o contêiner é recriado.
- `GET /healthz` responde `{"ok":true}`; a imagem já tem `HEALTHCHECK`.
- Ao receber SIGTERM (`docker stop`), o servidor salva o progresso de todos antes de sair.

### No Railway

O repositório já traz o `railway.json`: o build usa o `Dockerfile`, o health check é `/healthz`, o serviço reinicia sozinho se cair e roda **uma réplica só** (o mundo vive na memória de um processo).

1. **New Project → Deploy from GitHub repo** e escolha este repositório (branch `main`). Cada push na `main` que mexa no jogo publica de novo; as pastas observadas estão em `watchPatterns`, no `railway.json` (só documentação não publica).
2. No serviço, **adicione um Volume** montado em `/data`. É onde fica o banco (`/data/seawar.db`); sem o volume, cada deploy apaga as contas.
3. Em **Variables**, coloque `TRUST_PROXY=1`. Não defina `PORT` nem `DB_FILE`: o Railway define a porta e o banco já aponta para o volume.
4. Em **Settings → Networking**, clique em **Generate Domain** (ou ligue um domínio seu). O HTTPS vem pronto e o jogo usa `wss://` sozinho.

O volume é montado como root; a entrada do contêiner (`docker-entrypoint.sh`) passa a pasta para o usuário `node` e roda o servidor sem privilégios, então não é preciso `RAILWAY_RUN_UID`.

### Sem Docker

```bash
npm ci
npm run build
PORT=3000 DB_FILE=/caminho/seawar.db npm start
```

### Checklist antes de abrir para jogadores

1. **HTTPS**: ponha um proxy reverso (Caddy, Nginx ou o da hospedagem) na frente, com certificado. O cliente usa `wss://` sozinho quando a página abre em `https://`. O proxy precisa repassar o WebSocket em `/ws` (cabeçalhos `Upgrade` e `Connection`).
2. **`TRUST_PROXY=1`** quando houver proxy, para o limite de tentativas de login valer por jogador e não para todos juntos.
3. **Backup do banco**: o servidor faz uma cópia a cada 12 horas em `backups/` e guarda as 14 últimas (veja abaixo). Antes de uma versão nova mudar o banco, ele também guarda `seawar.db.antes-vN`. Elas ficam no mesmo disco: de vez em quando, baixe uma para outro lugar.
4. **Uma instância só**: o mundo vive na memória de um processo. Não rode duas cópias apontando para o mesmo banco.
5. **Moderação**: crie a sua conta e ponha o nome dela em `ADMINS`.
6. A ferramenta de sprites (`/dev/save-asset`) fica desligada em produção e só aceita pedidos da própria máquina em desenvolvimento.
7. Os sprites em `client/public/assets/` ainda são provisórios (veja Arte, abaixo).

### Voltar uma cópia do banco

1. Pare o servidor.
2. Guarde o `seawar.db` atual com outro nome e apague `seawar.db-wal` e `seawar.db-shm`, se existirem.
3. Copie o arquivo escolhido de `backups/` para o lugar do `seawar.db` e ligue o servidor.

### Moderação

Qualquer capitão denuncia com `/denunciar Nome motivo` ou pelo botão no quadro do alvo. Quem está em `ADMINS` usa, no chat: `/denuncias`, `/resolver Nome`, `/silenciar Nome minutos`, `/falar Nome`, `/expulsar Nome motivo`, `/banir Nome dias motivo` (0 = para sempre), `/desbanir Nome` e `/aviso texto`. Tudo fica registrado na tabela `mod_log`.

## Arte

Os sprites em `client/public/assets/` são provisórios, gerados pela ferramenta de bake. O guia para a arte final (câmera, âncoras, direções, máscara de cor) está em [ASSETS.md](ASSETS.md).
