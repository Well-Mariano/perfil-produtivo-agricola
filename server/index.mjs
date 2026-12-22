import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from '../scripts/loadEnv.mjs';
import {
  ensurePgSchema,
  listAvailableDbCrops,
  readSiteContentFromPg,
  saveCmsAndCropsToPg,
} from './pgRepository.mjs';

loadEnvFile();

const DATA_FILE = path.join(ROOT_DIR, 'public', 'data', 'conteudo.json');
const PORT = Number(process.env.PORT ?? 4001);
const DATABASE_URL = process.env.DATABASE_URL ?? '';

const pool = DATABASE_URL ? new pg.Pool({ connectionString: DATABASE_URL }) : null;

async function init() {
  if (pool) {
    try {
      await ensurePgSchema(pool);
      console.log('[Data Nordeste API] Conectado ao PostgreSQL com sucesso.');
    } catch (err) {
      console.error('[Data Nordeste API] Erro ao inicializar schema no PostgreSQL:', err);
    }
  } else {
    console.log('[Data Nordeste API] DATABASE_URL não definida — usando arquivo local public/data/conteudo.json.');
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, storage: pool ? 'postgresql' : 'file' }));
    return;
  }

  if (req.url === '/api/db-crops' && req.method === 'GET') {
    try {
      if (pool) {
        const items = await listAvailableDbCrops(pool);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, storage: 'postgresql', items }));
        return;
      }

      const raw = await fs.readFile(DATA_FILE, 'utf-8').catch(() => null);
      const parsed = raw ? JSON.parse(raw) : null;
      const items = Array.isArray(parsed?.crops)
        ? parsed.crops.map((c) => {
            const years = Array.from(
              new Set((c.municipalityStats ?? []).map((m) => Number(m.year)).filter(Boolean))
            ).sort((a, b) => a - b);
            return {
              id: c.sourceCropId || c.id,
              minYear: years[0] ?? parsed.defaultYear ?? 2024,
              maxYear: years[years.length - 1] ?? parsed.defaultYear ?? 2024,
              yearsCount: years.length,
              recordsCount: (c.municipalityStats ?? []).length,
            };
          })
        : [];
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, storage: 'file', items }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(err), items: [] }));
    }
    return;
  }

  if (req.url === '/api/content' && req.method === 'GET') {
    try {
      if (pool) {
        const data = await readSiteContentFromPg(pool);
        if (data.crops.length === 0 && !data.homeLayout && !data.dashboardLayout) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Banco PostgreSQL ainda vazio. Importe sua planilha PAM.' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(data));
        return;
      }

      const raw = await fs.readFile(DATA_FILE, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(raw);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Conteúdo ainda não publicado', detail: String(err) }));
    }
    return;
  }

  if (req.url === '/api/content' && req.method === 'PUT') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body);
        if (pool) {
          await saveCmsAndCropsToPg(pool, parsed);
          const refreshed = await readSiteContentFromPg(pool);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              ok: true,
              storage: 'postgresql',
              updatedAt: parsed.updatedAt,
              content: refreshed,
            })
          );
          return;
        }

        await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
        await fs.writeFile(DATA_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, storage: 'file', updatedAt: parsed.updatedAt }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Falha ao salvar conteúdo', detail: String(err) }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

init().then(() => {
  server.listen(PORT, () => {
    console.log(`[Data Nordeste API] Rodando em http://localhost:${PORT}/api/content`);
  });
});
