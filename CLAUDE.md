# Notas para o Claude

- Jogo naval multiplayer original. Usamos as convenções do gênero (combate naval em tempo real, munições, monstros marinhos, porto seguro, câmera isométrica), mas **nome, arte, navios, interface e mapas são próprios**. Não reproduza a identidade visual nem o conteúdo de nenhum jogo existente.
- Textos do jogo, comentários e mensagens de commit em português do Brasil.
- Monorepo com npm workspaces: `shared/` (constantes + protocolo), `server/` (Node + tsx, `ws`, `node:sqlite`), `client/` (Vite + TS). Veja o README para a estrutura.
- O servidor é autoritativo. Regra nova de jogo vai na camada do assunto em `server/src/game/world/` (`world.ts` só tem o passo da simulação), e o tipo da mensagem em `shared/src/protocol.ts`.
- Banco só pela interface `Repo` (`server/src/db/repo.ts`); migrações em `server/src/db/sqlite.ts`, sempre acrescentando ao final do array.
- Texto novo na interface ou nos avisos precisa de tradução em `client/src/en.json` (campos variáveis viram `{}`).
- Antes de concluir: `npm run typecheck` e `npm test`.
- `client/public/assets/` são sprites provisórios; o guia de arte é `ASSETS.md`. O endpoint `/dev/save-asset` precisa continuar só local e desligado em produção.
