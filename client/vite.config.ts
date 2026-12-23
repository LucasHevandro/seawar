import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import pkg from '../package.json' with { type: 'json' };

// Em desenvolvimento o Vite serve o cliente (http://localhost:5173) e repassa
// a API, o WebSocket e a ferramenta de sprites para o servidor de jogo (GAME_PORT, padrão 3000).
const GAME_SERVER = `http://localhost:${process.env.GAME_PORT ?? 3000}`;

export default defineConfig(({ command }) => {
  // cada build tem uma identidade: o servidor a lê em dist/build.json e recusa páginas de outra versão (src/update.ts)
  const id = command === 'build' ? `${pkg.version}-${Date.now().toString(36)}` : '';
  return {
  define: { __BUILD__: JSON.stringify(id) },
  plugins: [{ name: 'build-id', generateBundle() { this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ id }) }); } }],
  server: {
    port: Number(process.env.CLIENT_PORT ?? 5173),
    proxy: {
      '/api': GAME_SERVER,
      '/dev': GAME_SERVER,
      '/ws': { target: GAME_SERVER, ws: true },
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      // a ferramenta de bake só entra no build se for pedida: VITE_TOOLS=1 npm run build
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ...(process.env.VITE_TOOLS ? { bake: resolve(import.meta.dirname, 'tools/bake.html') } : {}),
      },
    },
  },
};
});
