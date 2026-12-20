import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';
import { readSiteContentFromPg } from '../server/pgRepository.mjs';

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERRO: Defina DATABASE_URL no arquivo .env antes de exportar do PostgreSQL.');
  process.exit(1);
}

const outPath = path.join(ROOT_DIR, 'public', 'data', 'conteudo.json');
const pool = new pg.Pool({ connectionString: databaseUrl });

try {
  const data = await readSiteContentFromPg(pool);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(
    `Exportado com sucesso do PostgreSQL para ${outPath} (${data.crops.length} culturas, anos: ${data.availableYears.join(', ')})`
  );
} catch (err) {
  console.error('Erro ao exportar do PostgreSQL:', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
