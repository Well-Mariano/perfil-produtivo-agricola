import path from 'node:path';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';
import { readSiteContentFromPg } from '../server/pgRepository.mjs';
import { writeStaticDataBundle } from './writeStaticDataBundle.mjs';

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERRO: Defina DATABASE_URL no arquivo .env antes de exportar do PostgreSQL.');
  process.exit(1);
}

const dataDir = path.join(ROOT_DIR, 'public', 'data');
const pool = new pg.Pool({ connectionString: databaseUrl });

try {
  const data = await readSiteContentFromPg(pool);
  const summary = await writeStaticDataBundle(dataDir, data, { cleanLegacyMonolith: true });
  console.log(`\nExportação concluída do PostgreSQL para: ${dataDir}`);
  console.log(`  - site.json           : ${summary.siteKB} KB (Página Inicial + Mapa Estadual + Cards)`);
  console.log(`  - culturas/*.json     : ${summary.cropsCount} arquivos (${summary.totalCropsKB} KB no total)`);
  console.log(`  - Anos disponíveis    : ${data.availableYears.join(', ')}`);
  console.log('\nPara atualizar somente dados/textos no DATANE, envie esta pasta data/ para a equipe de TI.\n');
} catch (err) {
  console.error('Erro ao exportar do PostgreSQL:', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
