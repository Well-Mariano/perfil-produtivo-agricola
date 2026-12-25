import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import XLSX from 'xlsx';
import { ROOT_DIR } from '../scripts/loadEnv.mjs';

export const RECORTES_DIR = path.join(ROOT_DIR, 'etl_pam', 'recortes');
export const PUBLIC_GEO_DIR = path.join(ROOT_DIR, 'public', 'geo');

export const BOUNDARY_CONFIG = {
  sudene: {
    id: 'sudene',
    label: 'Área de Atuação da SUDENE',
    shortLabel: 'SUDENE',
    color: '#16A34A',
    outFile: 'limite_sudene.geojson',
    zipFile: 'Limite_AAS.zip',
    description:
      'Contorno verde exibido nos recortes SUDENE, Semiárido e Caatinga. Aceita o Limite_AAS.zip (filtra automaticamente cd_sudene = 1) ou qualquer shapefile/GeoJSON já recortado.',
  },
  semiarido: {
    id: 'semiarido',
    label: 'Semiárido Brasileiro',
    shortLabel: 'Semiárido',
    color: '#7C3AED',
    outFile: 'limite_semiarido.geojson',
    zipFile: 'LIM_Semiarido_Contorno_2021.zip',
    description:
      'Contorno roxo da delimitação oficial do Semiárido (ex.: resolução CONDEL/SUDENE). Exibido junto ao contorno da SUDENE na aba Semiárido.',
  },
  caatinga: {
    id: 'caatinga',
    label: 'Bioma Caatinga',
    shortLabel: 'Caatinga',
    color: '#EA580C',
    outFile: 'limite_caatinga.geojson',
    zipFile: 'Limite_Caatinga.zip',
    description:
      'Contorno laranja do Bioma Caatinga (IBGE/MMA). Exibido junto ao contorno da SUDENE na aba Caatinga.',
  },
};

const UF_INFO = {
  '11': { uf: 'RO', nome: 'Rondônia' }, '12': { uf: 'AC', nome: 'Acre' },
  '13': { uf: 'AM', nome: 'Amazonas' }, '14': { uf: 'RR', nome: 'Roraima' },
  '15': { uf: 'PA', nome: 'Pará' }, '16': { uf: 'AP', nome: 'Amapá' },
  '17': { uf: 'TO', nome: 'Tocantins' }, '21': { uf: 'MA', nome: 'Maranhão' },
  '22': { uf: 'PI', nome: 'Piauí' }, '23': { uf: 'CE', nome: 'Ceará' },
  '24': { uf: 'RN', nome: 'Rio Grande do Norte' }, '25': { uf: 'PB', nome: 'Paraíba' },
  '26': { uf: 'PE', nome: 'Pernambuco' }, '27': { uf: 'AL', nome: 'Alagoas' },
  '28': { uf: 'SE', nome: 'Sergipe' }, '29': { uf: 'BA', nome: 'Bahia' },
  '31': { uf: 'MG', nome: 'Minas Gerais' }, '32': { uf: 'ES', nome: 'Espírito Santo' },
  '33': { uf: 'RJ', nome: 'Rio de Janeiro' }, '35': { uf: 'SP', nome: 'São Paulo' },
  '41': { uf: 'PR', nome: 'Paraná' }, '42': { uf: 'SC', nome: 'Santa Catarina' },
  '43': { uf: 'RS', nome: 'Rio Grande do Sul' }, '50': { uf: 'MS', nome: 'Mato Grosso do Sul' },
  '51': { uf: 'MT', nome: 'Mato Grosso' }, '52': { uf: 'GO', nome: 'Goiás' },
  '53': { uf: 'DF', nome: 'Distrito Federal' },
};

// ---------------------------------------------------------------------------
// 1. Pure Node.js ZIP reader (Central Directory based — handles data descriptors)
// ---------------------------------------------------------------------------

function extractZipEntries(zipBuf) {
  if (!Buffer.isBuffer(zipBuf) || zipBuf.length < 22) {
    throw new Error('Arquivo .zip inválido ou corrompido.');
  }

  // Locate End of Central Directory (PK\x05\x06) scanning backwards
  const minPos = Math.max(0, zipBuf.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= minPos; i -= 1) {
    if (
      zipBuf[i] === 0x50 &&
      zipBuf[i + 1] === 0x4b &&
      zipBuf[i + 2] === 0x05 &&
      zipBuf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Cabeçalho ZIP não encontrado. Verifique se o arquivo é um .zip válido.');
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  const entries = new Map();
  let pos = cdOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (pos + 46 > zipBuf.length || zipBuf.readUInt32LE(pos) !== 0x02014b50) {
      break;
    }
    const compression = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);
    const name = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/') || name.includes('__MACOSX/')) continue;

    if (
      localHeaderOffset + 30 > zipBuf.length ||
      zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      continue;
    }
    const lhNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = zipBuf.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (compression === 0) {
      data = Buffer.from(rawSlice);
    } else if (compression === 8) {
      data = zlib.inflateRawSync(rawSlice);
    } else {
      throw new Error(
        `Método de compressão ZIP não suportado (${compression}) em "${name}". Recompacte como ZIP padrão (Deflate).`
      );
    }
    entries.set(name, data);
  }

  return entries;
}

// ---------------------------------------------------------------------------
// 2. Pure Node.js Shapefile (.shp + .dbf) parser & Douglas-Peucker simplifier
// ---------------------------------------------------------------------------

function decodeFieldText(buf) {
  const utf8 = buf.toString('utf8');
  if (!utf8.includes('\uFFFD')) return utf8.trim();
  return buf.toString('latin1').trim();
}

function readDbfBuffer(buf) {
  if (!buf || buf.length < 32) return [];
  const numRec = buf.readUInt32LE(4);
  const hdrLen = buf.readUInt16LE(8);
  const recLen = buf.readUInt16LE(10);

  const fields = [];
  let pos = 32;
  while (pos + 32 <= buf.length && buf[pos] !== 0x0d) {
    const rawName = buf.subarray(pos, pos + 11);
    const zeroIdx = rawName.indexOf(0);
    const name = (zeroIdx >= 0 ? rawName.subarray(0, zeroIdx) : rawName).toString('latin1').trim();
    const flen = buf[pos + 16];
    fields.push({ name, flen });
    pos += 32;
  }

  const rows = [];
  let offset = hdrLen;
  for (let i = 0; i < numRec; i += 1) {
    if (offset + recLen > buf.length) break;
    const deletedFlag = buf[offset];
    if (deletedFlag !== 0x2a) {
      let p = offset + 1;
      const row = {};
      for (const f of fields) {
        row[f.name] = decodeFieldText(buf.subarray(p, p + f.flen));
        p += f.flen;
      }
      rows.push(row);
    }
    offset += recLen;
  }
  return rows;
}

function readShpPolygons(buf) {
  if (!buf || buf.length < 100) {
    throw new Error('Arquivo .shp inválido ou vazio.');
  }
  const featuresRings = [];
  let pos = 100;
  const totalLen = buf.length;

  while (pos + 8 <= totalLen) {
    const contentLenWords = buf.readUInt32BE(pos + 4);
    pos += 8;
    const recEnd = pos + contentLenWords * 2;
    if (recEnd > totalLen) break;

    const shapeType = buf.readInt32LE(pos);
    if (shapeType === 5 || shapeType === 15 || shapeType === 25) {
      const numParts = buf.readUInt32LE(pos + 36);
      const numPoints = buf.readUInt32LE(pos + 40);
      const partsOffset = pos + 44;
      const ptsOffset = partsOffset + 4 * numParts;

      const parts = new Array(numParts);
      for (let i = 0; i < numParts; i += 1) {
        parts[i] = buf.readInt32LE(partsOffset + i * 4);
      }
      const points = new Array(numPoints);
      for (let i = 0; i < numPoints; i += 1) {
        const x = buf.readDoubleLE(ptsOffset + i * 16);
        const y = buf.readDoubleLE(ptsOffset + i * 16 + 8);
        points[i] = [x, y];
      }

      const rings = [];
      for (let idx = 0; idx < numParts; idx += 1) {
        const start = parts[idx];
        const end = idx + 1 < numParts ? parts[idx + 1] : numPoints;
        const ring = points.slice(start, end);
        if (ring.length >= 4) {
          rings.push(ring);
        }
      }
      featuresRings.push(rings);
    } else {
      featuresRings.push([]);
    }

    pos = recEnd;
  }

  return featuresRings;
}

function pointLineDistSq(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) {
    return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
  }
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = a[0] + t * dx;
  const projY = a[1] + t * dy;
  return (p[0] - projX) ** 2 + (p[1] - projY) ** 2;
}

function douglasPeucker(points, tol) {
  if (points.length <= 3 || tol <= 0) return points.slice();
  const tolSq = tol * tol;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [s, e] = stack.pop();
    let maxD = -1;
    let maxIdx = -1;
    const a = points[s];
    const b = points[e];
    for (let i = s + 1; i < e; i += 1) {
      const d = pointLineDistSq(points[i], a, b);
      if (d > maxD) {
        maxD = d;
        maxIdx = i;
      }
    }
    if (maxD > tolSq && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([s, maxIdx], [maxIdx, e]);
    }
  }

  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

function signedRingArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area * 0.5;
}

function ringBbox(ring) {
  let minx = Infinity;
  let miny = Infinity;
  let maxx = -Infinity;
  let maxy = -Infinity;
  for (const [x, y] of ring) {
    if (x < minx) minx = x;
    if (y < miny) miny = y;
    if (x > maxx) maxx = x;
    if (y > maxy) maxy = y;
  }
  return [minx, miny, maxx, maxy];
}

function simplifyRing(ring, tol, precision = 4) {
  if (ring.length < 4) return null;
  const isClosed =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const pts = isClosed ? ring.slice(0, -1) : ring.slice();
  if (pts.length < 3) return null;

  const [minx, miny, maxx, maxy] = ringBbox(pts);
  if (tol > 0 && maxx - minx < tol * 0.75 && maxy - miny < tol * 0.75) {
    return null;
  }

  const p0 = pts[0];
  let farIdx = 1;
  let farDist = -1;
  for (let i = 1; i < pts.length; i += 1) {
    const d = (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }

  const part1 = douglasPeucker(pts.slice(0, farIdx + 1), tol);
  const part2 = douglasPeucker([...pts.slice(farIdx), p0], tol);
  const merged = [...part1.slice(0, -1), ...part2];

  const factor = 10 ** precision;
  const deduped = [];
  for (const [x, y] of merged) {
    const rx = Math.round(x * factor) / factor;
    const ry = Math.round(y * factor) / factor;
    const prev = deduped[deduped.length - 1];
    if (!prev || prev[0] !== rx || prev[1] !== ry) {
      deduped.push([rx, ry]);
    }
  }
  if (deduped.length < 3) return null;
  const first = deduped[0];
  const last = deduped[deduped.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    deduped.push([first[0], first[1]]);
  }
  if (deduped.length < 4) return null;
  return deduped;
}

function ringsToMultiPolygon(rings, tol) {
  const exteriors = [];
  const holes = [];

  for (const r of rings) {
    const area = signedRingArea(r);
    const simp = simplifyRing(r, tol);
    if (!simp) continue;
    const bb = ringBbox(simp);
    if (area <= 0) {
      // Shapefile exterior is clockwise (area < 0) -> GeoJSON wants CCW
      exteriors.push({ bb, ring: simp.slice().reverse() });
    } else {
      holes.push({ bb, ring: simp.slice().reverse() });
    }
  }

  if (exteriors.length === 0 && holes.length > 0) {
    for (const h of holes) {
      exteriors.push({ bb: h.bb, ring: h.ring.slice().reverse() });
    }
    holes.length = 0;
  }

  const polygons = exteriors.map((e) => [e.ring]);

  for (const h of holes) {
    let bestIdx = -1;
    let bestArea = Infinity;
    for (let idx = 0; idx < exteriors.length; idx += 1) {
      const e = exteriors[idx].bb;
      if (e[0] <= h.bb[0] && e[1] <= h.bb[1] && e[2] >= h.bb[2] && e[3] >= h.bb[3]) {
        const bbArea = (e[2] - e[0]) * (e[3] - e[1]);
        if (bbArea < bestArea) {
          bestArea = bbArea;
          bestIdx = idx;
        }
      }
    }
    if (bestIdx >= 0) {
      polygons[bestIdx].push(h.ring);
    }
  }

  return {
    type: 'MultiPolygon',
    coordinates: polygons,
  };
}

function validateGeographicBounds(fc) {
  let minx = Infinity;
  let miny = Infinity;
  let maxx = -Infinity;
  let maxy = -Infinity;
  let polygonCount = 0;

  const scanCoords = (coords) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [x, y] = coords;
      if (x < minx) minx = x;
      if (y < miny) miny = y;
      if (x > maxx) maxx = x;
      if (y > maxy) maxy = y;
      return;
    }
    for (const item of coords) scanCoords(item);
  };

  for (const f of fc.features ?? []) {
    const geom = f?.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      polygonCount += 1;
      scanCoords(geom.coordinates);
    } else if (geom.type === 'MultiPolygon') {
      polygonCount += Array.isArray(geom.coordinates) ? geom.coordinates.length : 0;
      scanCoords(geom.coordinates);
    }
  }

  if (polygonCount === 0 || !Number.isFinite(minx)) {
    throw new Error('Nenhum polígono válido encontrado no arquivo enviado.');
  }

  if (Math.abs(minx) > 180 || Math.abs(maxx) > 180 || Math.abs(miny) > 90 || Math.abs(maxy) > 90) {
    throw new Error(
      'As coordenadas do arquivo parecem estar em sistema projetado (ex.: UTM em metros). Exporte o shapefile ou GeoJSON em SIRGAS 2000 (EPSG:4674) ou WGS 84 (EPSG:4326) em graus decimais.'
    );
  }

  return {
    polygonCount,
    bbox: [
      Math.round(minx * 10000) / 10000,
      Math.round(miny * 10000) / 10000,
      Math.round(maxx * 10000) / 10000,
      Math.round(maxy * 10000) / 10000,
    ],
  };
}

function simplifyGeoJsonFeatureCollection(rawFc, targetConfig, tolerance) {
  const rawFeatures =
    rawFc.type === 'FeatureCollection'
      ? rawFc.features ?? []
      : rawFc.type === 'Feature'
        ? [rawFc]
        : rawFc.type === 'Polygon' || rawFc.type === 'MultiPolygon'
          ? [{ type: 'Feature', properties: {}, geometry: rawFc }]
          : [];

  // Smart filter for SUDENE if cd_sudene attribute exists
  let featuresToUse = rawFeatures;
  if (targetConfig.id === 'sudene') {
    const hasCdSudene1 = rawFeatures.some((f) => {
      const props = f?.properties ?? {};
      const key = Object.keys(props).find((k) => k.toLowerCase() === 'cd_sudene');
      return key && String(props[key]).trim() === '1';
    });
    if (hasCdSudene1) {
      featuresToUse = rawFeatures.filter((f) => {
        const props = f?.properties ?? {};
        const key = Object.keys(props).find((k) => k.toLowerCase() === 'cd_sudene');
        return key && String(props[key]).trim() === '1';
      });
    }
  }

  const outFeatures = [];
  for (const f of featuresToUse) {
    const geom = f?.geometry;
    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) continue;

    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    const simplifiedPolys = [];
    for (const poly of polys) {
      if (!Array.isArray(poly) || poly.length === 0) continue;
      const ext = simplifyRing(poly[0], tolerance);
      if (!ext) continue;
      const newPoly = [ext];
      for (let i = 1; i < poly.length; i += 1) {
        const hole = simplifyRing(poly[i], tolerance);
        if (hole) newPoly.push(hole);
      }
      simplifiedPolys.push(newPoly);
    }

    if (simplifiedPolys.length === 0) continue;
    outFeatures.push({
      type: 'Feature',
      properties: {
        recorte: targetConfig.id,
        nome: targetConfig.label,
        ...(f.properties ?? {}),
      },
      geometry: {
        type: 'MultiPolygon',
        coordinates: simplifiedPolys,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features: outFeatures,
  };
}

// ---------------------------------------------------------------------------
// 3. Process uploaded boundary (.zip Shapefile or .geojson/.json)
// ---------------------------------------------------------------------------

export async function processBoundaryUpload({ target, fileName, buffer, tolerance = 0.006 }) {
  const cfg = BOUNDARY_CONFIG[target];
  if (!cfg) {
    throw new Error(`Recorte inválido: "${target}". Use sudene, semiarido ou caatinga.`);
  }

  const ext = path.extname(fileName || '').toLowerCase();
  let featureCollection;

  if (ext === '.zip') {
    const entries = extractZipEntries(buffer);
    const entryKeys = Array.from(entries.keys());
    const shpKey = entryKeys.find((k) => k.toLowerCase().endsWith('.shp'));
    const expectedDbfLower = shpKey ? shpKey.slice(0, -4).toLowerCase() + '.dbf' : '';
    const dbfKey =
      entryKeys.find((k) => k.toLowerCase() === expectedDbfLower) ??
      entryKeys.find((k) => k.toLowerCase().endsWith('.dbf'));

    if (!shpKey) {
      throw new Error(
        'Arquivo .shp não encontrado dentro do .zip. Compacte juntos os arquivos .shp, .shx e .dbf.'
      );
    }

    const ringsList = readShpPolygons(entries.get(shpKey));
    const attrsList = dbfKey ? readDbfBuffer(entries.get(dbfKey)) : [];

    // Check geographic bounds before simplification to give clear UTM/projected feedback
    for (const rings of ringsList) {
      for (const ring of rings) {
        for (const [x, y] of ring) {
          if (Math.abs(x) > 180 || Math.abs(y) > 90) {
            throw new Error(
              'Este shapefile está em coordenadas projetadas (ex.: UTM em metros). Reprojete para SIRGAS 2000 (EPSG:4674) ou WGS 84 (EPSG:4326) em graus decimais antes de enviar.'
            );
          }
        }
      }
    }

    // For SUDENE, automatically filter cd_sudene === '1' if that attribute is present
    const shouldFilterSudene =
      cfg.id === 'sudene' &&
      attrsList.some((attrs) => {
        const key = Object.keys(attrs).find((k) => k.toLowerCase() === 'cd_sudene');
        return key && String(attrs[key]).trim() === '1';
      });

    const features = [];
    for (let idx = 0; idx < ringsList.length; idx += 1) {
      const rings = ringsList[idx];
      const attrs = attrsList[idx] ?? {};
      if (shouldFilterSudene) {
        const key = Object.keys(attrs).find((k) => k.toLowerCase() === 'cd_sudene');
        if (!key || String(attrs[key]).trim() !== '1') continue;
      }
      const geom = ringsToMultiPolygon(rings, tolerance);
      if (!geom.coordinates.length) continue;
      features.push({
        type: 'Feature',
        properties: {
          recorte: cfg.id,
          nome: cfg.label,
          ...attrs,
        },
        geometry: geom,
      });
    }

    featureCollection = { type: 'FeatureCollection', features };
  } else if (ext === '.geojson' || ext === '.json') {
    let parsed;
    try {
      parsed = JSON.parse(buffer.toString('utf8'));
    } catch {
      throw new Error('O arquivo GeoJSON/JSON não pôde ser lido (JSON inválido).');
    }
    validateGeographicBounds(
      parsed.type === 'FeatureCollection'
        ? parsed
        : parsed.type === 'Feature'
          ? { type: 'FeatureCollection', features: [parsed] }
          : { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: parsed }] }
    );
    featureCollection = simplifyGeoJsonFeatureCollection(parsed, cfg, tolerance);
  } else {
    throw new Error('Formato não suportado. Envie um shapefile compactado (.zip) ou um arquivo .geojson.');
  }

  const metrics = validateGeographicBounds(featureCollection);

  await fs.mkdir(PUBLIC_GEO_DIR, { recursive: true });
  await fs.mkdir(RECORTES_DIR, { recursive: true });

  // Save original .zip to etl_pam/recortes/ so CLI scripts stay synchronized
  if (ext === '.zip') {
    await fs.writeFile(path.join(RECORTES_DIR, cfg.zipFile), buffer);
  }

  const outPath = path.join(PUBLIC_GEO_DIR, cfg.outFile);
  const text = JSON.stringify(featureCollection);
  await fs.writeFile(outPath, text, 'utf8');
  const sizeBytes = Buffer.byteLength(text, 'utf8');

  return {
    target: cfg.id,
    label: cfg.label,
    outFile: cfg.outFile,
    sizeBytes,
    sizeKb: Math.round((sizeBytes / 1024) * 10) / 10,
    featureCount: featureCollection.features.length,
    polygonCount: metrics.polygonCount,
    bbox: metrics.bbox,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 4. Process uploaded Municipality Recortes list (.xlsx / .xls / .csv)
// ---------------------------------------------------------------------------

function parseBool(raw) {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'sim' || s === 's' || s === 'yes' || s === 'x';
}

function stripTrailingUf(name) {
  return String(name ?? '')
    .replace(/\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$/i, '')
    .trim();
}

function parseRecortesRows(buffer, fileName) {
  const ext = path.extname(fileName || '').toLowerCase();
  let rawRows;

  if (ext === '.xlsx' || ext === '.xls') {
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('Planilha Excel sem abas.');
    rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
  } else if (ext === '.csv') {
    const raw = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('Arquivo CSV vazio.');
    const delim = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, ''));
    rawRows = lines.slice(1).map((line) => {
      const cols = line.split(delim);
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = (cols[i] ?? '').trim().replace(/^"|"$/g, '');
      });
      return obj;
    });
  } else {
    throw new Error('Formato não suportado. Envie a lista em Excel (.xlsx) ou CSV (.csv).');
  }

  const munis = [];
  const seen = new Set();

  for (const r of rawRows) {
    const entries = Object.entries(r);
    if (entries.length === 0) continue;

    const norm = {};
    for (const [k, v] of entries) {
      norm[String(k).trim().toLowerCase()] = v;
    }

    const codeKey =
      Object.keys(norm).find(
        (k) =>
          k === 'codigo_ibge' ||
          k === 'cd_mun' ||
          k === 'geocodigo' ||
          k === 'geocódigo' ||
          k === 'cod_ibge' ||
          k.includes('cd_mun') ||
          k.includes('cod_mun') ||
          k.includes('codigo') ||
          k.includes('código')
      ) ?? Object.keys(norm)[0];

    const codigo_ibge = String(norm[codeKey] ?? '')
      .replace(/\D/g, '')
      .padStart(7, '0');
    if (codigo_ibge.length !== 7 || codigo_ibge === '0000000' || seen.has(codigo_ibge)) {
      continue;
    }
    seen.add(codigo_ibge);

    const findFlag = (sub) => {
      const k = Object.keys(norm).find((key) => key.includes(sub));
      return k ? parseBool(norm[k]) : false;
    };

    const nameKey =
      Object.keys(norm).find(
        (k) => k === 'municipio' || k === 'município' || k === 'nome' || k.includes('munic')
      ) ?? Object.keys(norm)[1];

    const codUf = codigo_ibge.slice(0, 2);
    const ufMeta = UF_INFO[codUf] ?? {
      uf: String(norm.uf || 'NE').slice(0, 2).toUpperCase(),
      nome: 'Brasil',
    };

    munis.push({
      codigo_ibge,
      nome: stripTrailingUf(norm[nameKey] ?? codigo_ibge) || codigo_ibge,
      uf: ufMeta.uf,
      nome_uf: ufMeta.nome,
      codigo_uf: codUf,
      is_nordeste: findFlag('nordeste'),
      is_sudene: findFlag('sudene'),
      is_semiarido: findFlag('semi'),
      is_caatinga: findFlag('caatinga'),
    });
  }

  if (munis.length < 100) {
    throw new Error(
      `Foram encontrados apenas ${munis.length} municípios válidos com código IBGE de 7 dígitos. Verifique se a planilha contém as colunas de código IBGE, município e os recortes (Nordeste, Sudene, Semiárido, Caatinga).`
    );
  }

  const totals = {
    total: munis.length,
    nordeste: munis.filter((m) => m.is_nordeste).length,
    sudene: munis.filter((m) => m.is_sudene).length,
    semiarido: munis.filter((m) => m.is_semiarido).length,
    caatinga: munis.filter((m) => m.is_caatinga).length,
  };

  if (totals.sudene === 0 && totals.nordeste === 0) {
    throw new Error(
      'Nenhuma coluna de recorte (Sudene / Nordeste / Semiárido / Caatinga) com valores "Sim" / "1" foi reconhecida na planilha.'
    );
  }

  return { munis, totals };
}

export async function processRecortesListUpload({ fileName, buffer, pool }) {
  const { munis, totals } = parseRecortesRows(buffer, fileName);
  const ext = path.extname(fileName || '').toLowerCase();

  await fs.mkdir(RECORTES_DIR, { recursive: true });

  // Persist original Excel if uploaded as .xlsx
  if (ext === '.xlsx') {
    await fs.writeFile(path.join(RECORTES_DIR, 'lista_municipios_area_de_interesse.xlsx'), buffer);
  }

  // Always regenerate normalized recortes_municipios.csv for CLI compatibility
  const csvHeader = 'codigo_ibge;municipio;uf;is_sudene;is_semiarido;is_nordeste;is_caatinga';
  const csvLines = [
    csvHeader,
    ...munis.map(
      (m) =>
        `${m.codigo_ibge};${m.nome.replace(/;/g, ',')};${m.uf};${m.is_sudene ? 'True' : 'False'};${m.is_semiarido ? 'True' : 'False'};${m.is_nordeste ? 'True' : 'False'};${m.is_caatinga ? 'True' : 'False'}`
    ),
  ];
  await fs.writeFile(
    path.join(RECORTES_DIR, 'recortes_municipios.csv'),
    `\uFEFF${csvLines.join('\n')}\n`,
    'utf8'
  );

  // Sync PostgreSQL table `municipios` + reapply schema views if connected
  let updatedPg = false;
  if (pool) {
    const client = await pool.connect();
    try {
      const schemaSql = await fs.readFile(path.join(ROOT_DIR, 'database', 'schema.sql'), 'utf8');
      await client.query(schemaSql);
      await client.query('BEGIN');

      for (let i = 0; i < munis.length; i += 2500) {
        const chunk = munis.slice(i, i + 2500);
        await client.query(
          `INSERT INTO municipios (
             codigo_ibge, nome, uf, nome_uf, codigo_uf,
             is_nordeste, is_sudene, is_semiarido, is_caatinga
           )
           SELECT * FROM UNNEST(
             $1::char(7)[], $2::text[], $3::char(2)[], $4::text[], $5::char(2)[],
             $6::boolean[], $7::boolean[], $8::boolean[], $9::boolean[]
           )
           ON CONFLICT (codigo_ibge) DO UPDATE SET
             nome = EXCLUDED.nome,
             uf = EXCLUDED.uf,
             nome_uf = EXCLUDED.nome_uf,
             codigo_uf = EXCLUDED.codigo_uf,
             is_nordeste = EXCLUDED.is_nordeste,
             is_sudene = EXCLUDED.is_sudene,
             is_semiarido = EXCLUDED.is_semiarido,
             is_caatinga = EXCLUDED.is_caatinga`,
          [
            chunk.map((m) => m.codigo_ibge),
            chunk.map((m) => m.nome),
            chunk.map((m) => m.uf),
            chunk.map((m) => m.nome_uf),
            chunk.map((m) => m.codigo_uf),
            chunk.map((m) => m.is_nordeste),
            chunk.map((m) => m.is_sudene),
            chunk.map((m) => m.is_semiarido),
            chunk.map((m) => m.is_caatinga),
          ]
        );
      }

      await client.query('COMMIT');
      updatedPg = true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // Check if any newly marked SUDENE municipality is missing from municipios_sudene.geojson
  const missingFromMeshCount = await countMissingSudeneMunicipalities(
    new Set(munis.filter((m) => m.is_sudene || m.is_nordeste).map((m) => m.codigo_ibge))
  );

  return {
    totals,
    updatedPg,
    missingFromMeshCount,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 5. Inspect live status of boundaries, base meshes & recortes counts
// ---------------------------------------------------------------------------

async function inspectGeoFile(fileName) {
  const fullPath = path.join(PUBLIC_GEO_DIR, fileName);
  try {
    const st = await fs.stat(fullPath);
    const raw = await fs.readFile(fullPath, 'utf8');
    const json = JSON.parse(raw);
    const features = Array.isArray(json.features) ? json.features : [];
    let polygonCount = 0;
    for (const f of features) {
      const g = f?.geometry;
      if (g?.type === 'Polygon') polygonCount += 1;
      else if (g?.type === 'MultiPolygon') polygonCount += Array.isArray(g.coordinates) ? g.coordinates.length : 0;
    }
    return {
      exists: true,
      fileName,
      sizeBytes: st.size,
      sizeKb: Math.round((st.size / 1024) * 10) / 10,
      updatedAt: st.mtime.toISOString(),
      featureCount: features.length,
      polygonCount,
    };
  } catch {
    return {
      exists: false,
      fileName,
      sizeBytes: 0,
      sizeKb: 0,
      updatedAt: null,
      featureCount: 0,
      polygonCount: 0,
    };
  }
}

async function countMissingSudeneMunicipalities(expectedCodes) {
  if (!expectedCodes || expectedCodes.size === 0) return 0;
  try {
    const raw = await fs.readFile(path.join(PUBLIC_GEO_DIR, 'municipios_sudene.geojson'), 'utf8');
    const json = JSON.parse(raw);
    const present = new Set(
      (json.features ?? []).map((f) => String(f?.properties?.codarea ?? '').trim().padStart(7, '0'))
    );
    let missing = 0;
    for (const code of expectedCodes) {
      if (!present.has(code)) missing += 1;
    }
    return missing;
  } catch {
    return expectedCodes.size;
  }
}

async function getActiveSudeneCodes(pool) {
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT TRIM(codigo_ibge) AS code FROM municipios WHERE is_sudene = TRUE OR is_nordeste = TRUE`
      );
      if (rows.length > 0) {
        return new Set(rows.map((r) => String(r.code).padStart(7, '0')));
      }
    } catch {
      // fallback to CSV
    }
  }
  try {
    const csvBuf = await fs.readFile(path.join(RECORTES_DIR, 'recortes_municipios.csv'));
    const { munis } = parseRecortesRows(csvBuf, 'recortes_municipios.csv');
    return new Set(munis.filter((m) => m.is_sudene || m.is_nordeste).map((m) => m.codigo_ibge));
  } catch {
    return new Set();
  }
}

export async function getGeoStatus(pool) {
  const boundaries = {};
  for (const [id, cfg] of Object.entries(BOUNDARY_CONFIG)) {
    const fileInfo = await inspectGeoFile(cfg.outFile);
    let sourceZipExists = false;
    try {
      await fs.access(path.join(RECORTES_DIR, cfg.zipFile));
      sourceZipExists = true;
    } catch {
      sourceZipExists = false;
    }
    boundaries[id] = {
      ...cfg,
      ...fileInfo,
      sourceZipExists,
    };
  }

  const baseMeshes = {
    brasilUfs: await inspectGeoFile('brasil_ufs.geojson'),
    nordesteUfs: await inspectGeoFile('nordeste_ufs.geojson'),
    municipiosSudene: await inspectGeoFile('municipios_sudene.geojson'),
  };

  let recortesTotals = null;
  let recortesSource = 'none';
  let recortesUpdatedAt = null;

  if (pool) {
    try {
      const { rows } = await pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_nordeste)::int AS nordeste,
          COUNT(*) FILTER (WHERE is_sudene)::int AS sudene,
          COUNT(*) FILTER (WHERE is_semiarido)::int AS semiarido,
          COUNT(*) FILTER (WHERE is_caatinga)::int AS caatinga
        FROM municipios
      `);
      if (rows[0] && rows[0].total > 0) {
        recortesTotals = rows[0];
        recortesSource = 'postgresql';
      }
    } catch {
      // fallback to CSV below
    }
  }

  try {
    const csvPath = path.join(RECORTES_DIR, 'recortes_municipios.csv');
    const st = await fs.stat(csvPath);
    recortesUpdatedAt = st.mtime.toISOString();
    if (!recortesTotals) {
      const csvBuf = await fs.readFile(csvPath);
      const { totals } = parseRecortesRows(csvBuf, 'recortes_municipios.csv');
      recortesTotals = totals;
      recortesSource = 'csv';
    }
  } catch {
    // no CSV yet
  }

  const sudeneCodes = await getActiveSudeneCodes(pool);
  const missingFromMeshCount = await countMissingSudeneMunicipalities(sudeneCodes);

  return {
    storage: pool ? 'postgresql' : 'file',
    boundaries,
    baseMeshes,
    recortes: {
      source: recortesSource,
      updatedAt: recortesUpdatedAt,
      totals: recortesTotals,
      missingFromMeshCount,
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Optional on-demand IBGE base mesh refresh (Brasil UFs, NE UFs, Municípios SUDENE)
// ---------------------------------------------------------------------------

function roundCoords(obj, precision = 4) {
  if (!Array.isArray(obj)) return obj;
  if (obj.length === 2 && typeof obj[0] === 'number' && typeof obj[1] === 'number') {
    const f = 10 ** precision;
    return [Math.round(obj[0] * f) / f, Math.round(obj[1] * f) / f];
  }
  return obj.map((item) => roundCoords(item, precision));
}

async function fetchJsonFromIbge(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SUDENE-DataNordeste-GeoManager/1.0' },
  });
  if (!res.ok) {
    throw new Error(`API de Malhas do IBGE retornou HTTP ${res.status}.`);
  }
  return res.json();
}

export async function syncBaseMeshesFromIbge(pool) {
  await fs.mkdir(PUBLIC_GEO_DIR, { recursive: true });
  const sudeneCodes = await getActiveSudeneCodes(pool);

  // 1. Brasil UFs + Nordeste UFs
  const brRaw = await fetchJsonFromIbge(
    'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF'
  );

  const brFeatures = [];
  const neFeatures = [];
  for (const f of brRaw.features ?? []) {
    const cod = String(f?.properties?.codarea ?? '').trim();
    const meta = UF_INFO[cod] ?? { uf: cod, nome: cod };
    const clean = {
      type: 'Feature',
      properties: { codarea: cod, uf: meta.uf, name: meta.nome },
      geometry: {
        type: f.geometry.type,
        coordinates: roundCoords(f.geometry.coordinates, 4),
      },
    };
    brFeatures.push(clean);
    if (cod.startsWith('2')) neFeatures.push(clean);
  }

  const brText = JSON.stringify({ type: 'FeatureCollection', features: brFeatures });
  const neText = JSON.stringify({ type: 'FeatureCollection', features: neFeatures });
  await fs.writeFile(path.join(PUBLIC_GEO_DIR, 'brasil_ufs.geojson'), brText, 'utf8');
  await fs.writeFile(path.join(PUBLIC_GEO_DIR, 'nordeste_ufs.geojson'), neText, 'utf8');

  // 2. Municípios do Nordeste + todos os estados não-NE presentes na Área SUDENE (MG=31, ES=32, etc.)
  const extraUfCodes = new Set(['31', '32']);
  for (const code of sudeneCodes) {
    if (!code.startsWith('2')) {
      extraUfCodes.add(code.slice(0, 2));
    }
  }

  const muniUrls = [
    'https://servicodados.ibge.gov.br/api/v3/malhas/regioes/2?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio',
    ...Array.from(extraUfCodes).map(
      (ufCod) =>
        `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${ufCod}?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio`
    ),
  ];

  const muniFeatures = [];
  const seen = new Set();
  for (const url of muniUrls) {
    const raw = await fetchJsonFromIbge(url);
    for (const f of raw.features ?? []) {
      const cod = String(f?.properties?.codarea ?? '').trim().padStart(7, '0');
      if (seen.has(cod)) continue;
      if (cod.startsWith('2') || sudeneCodes.has(cod)) {
        seen.add(cod);
        muniFeatures.push({
          type: 'Feature',
          properties: { codarea: cod },
          geometry: {
            type: f.geometry.type,
            coordinates: roundCoords(f.geometry.coordinates, 4),
          },
        });
      }
    }
  }

  const muniText = JSON.stringify({ type: 'FeatureCollection', features: muniFeatures });
  await fs.writeFile(path.join(PUBLIC_GEO_DIR, 'municipios_sudene.geojson'), muniText, 'utf8');

  return {
    brasilUfs: { count: brFeatures.length, sizeKb: Math.round((Buffer.byteLength(brText) / 1024) * 10) / 10 },
    nordesteUfs: { count: neFeatures.length, sizeKb: Math.round((Buffer.byteLength(neText) / 1024) * 10) / 10 },
    municipiosSudene: {
      count: muniFeatures.length,
      sizeKb: Math.round((Buffer.byteLength(muniText) / 1024) * 10) / 10,
    },
    updatedAt: new Date().toISOString(),
  };
}
