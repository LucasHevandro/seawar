// Cópias de segurança do banco, com o servidor rodando. Ficam em `backups/`, ao lado do arquivo.
import fs from 'node:fs';
import path from 'node:path';

const NAME = /^seawar-[\dT-]+\.db$/;

/** Faz uma cópia se a última tiver mais de `everyMs`, e guarda só as `keep` mais novas. Devolve o arquivo criado. */
export async function backupIfDue(dir: string, copy: (file: string) => Promise<void>, everyMs: number, keep: number, now = Date.now()): Promise<string | null> {
  await fs.promises.mkdir(dir, { recursive: true });
  const list = async () => (await fs.promises.readdir(dir)).filter((f) => NAME.test(f)).sort();
  const last = (await list()).at(-1);
  if (last && now - (await fs.promises.stat(path.join(dir, last))).mtimeMs < everyMs) return null;
  const file = path.join(dir, `seawar-${new Date(now).toISOString().slice(0, 19).replace(/:/g, '-')}.db`), part = `${file}.parcial`;
  await fs.promises.rm(part, { force: true });
  await copy(part); // só ganha o nome final depois de pronta
  await fs.promises.rename(part, file);
  for (const old of (await list()).slice(0, -keep)) await fs.promises.rm(path.join(dir, old), { force: true });
  return file;
}
