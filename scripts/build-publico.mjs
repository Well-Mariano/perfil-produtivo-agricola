#!/usr/bin/env node
/**
 * Build Público Somente-Leitura para Publicação no DATANE
 * -------------------------------------------------------
 * 1) Se DATABASE_URL estiver configurado no .env (e --skip-export não for passado),
 *    exporta automaticamente o PostgreSQL para public/data/ (site.json + culturas/*.json).
 *    Caso contrário, se existir public/data/conteudo.json, converte para o formato dividido.
 * 2) Executa tsc --noEmit e vite build com:
 *      - VITE_READONLY=true  (oculta todos os botões de edição e desativa rotas /editor/*)
 *      - VITE_API_URL=""     (garante que o portal público leia apenas ./data/, nunca localhost)
 * 3) Entrega a pasta `dist/` pronta para enviar à equipe de TI do DATANE.
 *
 * Opções:
 *   npm run build:publico                   -> exporta do PostgreSQL (se configurado) + gera dist/
 *   npm run build:publico -- --skip-export  -> gera dist/ usando o que já está em public/data/
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';
import { readSiteContentFromPg } from '../server/pgRepository.mjs';
import { writeStaticDataBundle } from './writeStaticDataBundle.mjs';

loadEnvFile();

const args = process.argv.slice(2);
const skipExport = args.includes('--skip-export');
const dataDir = path.join(ROOT_DIR, 'public', 'data');
const databaseUrl = process.env.DATABASE_URL ?? '';

function runNodeBin(relBinPath, cmdArgs, extraEnv = {}) {
  const binFullPath = path.join(ROOT_DIR, relBinPath);
  const result = spawnSync(process.execPath, [binFullPath, ...cmdArgs], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function prepareDataDir() {
  if (skipExport) {
    console.log('[1/3] --skip-export ativado: mantendo arquivos atuais em public/data/.');
    return;
  }

  if (databaseUrl) {
    console.log('[1/3] Exportando dados e layouts atualizados do PostgreSQL para public/data/...');
    const pool = new pg.Pool({ connectionString: databaseUrl });
    try {
      const data = await readSiteContentFromPg(pool);
      if (data.crops.length === 0 && !data.homeLayout && !data.dashboardLayout) {
        console.warn(
          '  [AVISO] Banco PostgreSQL ainda está vazio. O build continuará usando os dados atuais.'
        );
        return;
      }
      const summary = await writeStaticDataBundle(dataDir, data, { cleanLegacyMonolith: true });
      console.log(
        `  OK: site.json (${summary.siteKB} KB) + ${summary.cropsCount} culturas (${summary.totalCropsKB} KB) | anos: ${data.availableYears.join(', ')}`
      );
      return;
    } catch (err) {
      console.error('\nERRO ao conectar/exportar do PostgreSQL:', err.message);
      console.error(
        'Verifique se o PostgreSQL está rodando ou rode `npm run build:publico -- --skip-export` para usar public/data/ já existente.'
      );
      process.exit(1);
    } finally {
      await pool.end();
    }
  }

  // Sem DATABASE_URL: se o usuário exportou um conteudo.json manual, otimiza para site.json + culturas/*.json
  const legacyPath = path.join(dataDir, 'conteudo.json');
  const sitePath = path.join(dataDir, 'site.json');
  try {
    const raw = await fs.readFile(legacyPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.crops)) {
      console.log('[1/3] Convertendo public/data/conteudo.json para o formato rápido (site.json + culturas/*.json)...');
      const summary = await writeStaticDataBundle(dataDir, parsed, { cleanLegacyMonolith: true });
      console.log(
        `  OK: site.json (${summary.siteKB} KB) + ${summary.cropsCount} culturas (${summary.totalCropsKB} KB)`
      );
      return;
    }
  } catch {
    // no legacy conteudo.json
  }

  try {
    await fs.access(sitePath);
    console.log('[1/3] Usando pacote já existente em public/data/site.json.');
  } catch {
    console.log('[1/3] Sem DATABASE_URL e sem public/data/site.json: usando dados embutidos padrão.');
  }
}

async function main() {
  console.log('\n===============================================================');
  console.log('  BUILD PÚBLICO DATANE (SOMENTE-LEITURA / SEM EDITORES)');
  console.log('===============================================================\n');

  await prepareDataDir();

  const publicEnv = {
    VITE_READONLY: 'true',
    VITE_API_URL: '',
  };

  console.log('\n[2/3] Validando tipos TypeScript (tsc --noEmit)...');
  runNodeBin(path.join('node_modules', 'typescript', 'bin', 'tsc'), ['--noEmit'], publicEnv);

  console.log('\n[3/3] Gerando bundle público somente-leitura (vite build)...');
  runNodeBin(path.join('node_modules', 'vite', 'bin', 'vite.js'), ['build'], publicEnv);

  console.log('\n===============================================================');
  console.log('  BUILD PÚBLICO CONCLUÍDO COM SUCESSO!');
  console.log('===============================================================');
  console.log('  Modo                : SOMENTE-LEITURA (VITE_READONLY=true)');
  console.log('  Botões/Rotas Editor : REMOVIDOS da versão pública');
  console.log(`  1ª Publicação       : envie a pasta  ${path.join(ROOT_DIR, 'dist')}`);
  console.log(`  Atualizações futuras: envie somente  ${path.join(ROOT_DIR, 'dist', 'data')}`);
  console.log('===============================================================\n');
}

main();
