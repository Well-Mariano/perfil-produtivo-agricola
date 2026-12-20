import XLSX from 'xlsx';

export const UF_META = {
  RO: { code: '11', name: 'Rondônia' },
  AC: { code: '12', name: 'Acre' },
  AM: { code: '13', name: 'Amazonas' },
  RR: { code: '14', name: 'Roraima' },
  PA: { code: '15', name: 'Pará' },
  AP: { code: '16', name: 'Amapá' },
  TO: { code: '17', name: 'Tocantins' },
  MA: { code: '21', name: 'Maranhão' },
  PI: { code: '22', name: 'Piauí' },
  CE: { code: '23', name: 'Ceará' },
  RN: { code: '24', name: 'Rio Grande do Norte' },
  PB: { code: '25', name: 'Paraíba' },
  PE: { code: '26', name: 'Pernambuco' },
  AL: { code: '27', name: 'Alagoas' },
  SE: { code: '28', name: 'Sergipe' },
  BA: { code: '29', name: 'Bahia' },
  MG: { code: '31', name: 'Minas Gerais' },
  ES: { code: '32', name: 'Espírito Santo' },
  RJ: { code: '33', name: 'Rio de Janeiro' },
  SP: { code: '35', name: 'São Paulo' },
  PR: { code: '41', name: 'Paraná' },
  SC: { code: '42', name: 'Santa Catarina' },
  RS: { code: '43', name: 'Rio Grande do Sul' },
  MS: { code: '50', name: 'Mato Grosso do Sul' },
  MT: { code: '51', name: 'Mato Grosso' },
  GO: { code: '52', name: 'Goiás' },
  DF: { code: '53', name: 'Distrito Federal' },
};

const CODE_TO_UF = Object.fromEntries(
  Object.entries(UF_META).map(([uf, info]) => [info.code, { uf, ...info }])
);

const NE_UFS = new Set(['MA', 'PI', 'CE', 'RN', 'PB', 'PE', 'AL', 'SE', 'BA']);

export function slugify(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseBrNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const s = String(val).trim();
  if (!s || s === '-' || s === '..' || s === '...' || s === 'X') return 0;
  // Brazilian format "1.234,56" -> "1234.56"
  if (s.includes(',') && s.includes('.')) {
    return Number(s.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (s.includes(',')) {
    return Number(s.replace(',', '.')) || 0;
  }
  return Number(s) || 0;
}

export function parseBool(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'sim' || s === 's' || s === 'true' || s === '1' || s === 'x' || s === 'yes';
}

function getSheetRows(workbook, candidates) {
  const names = workbook.SheetNames;
  const found = names.find((n) =>
    candidates.some((c) => n.trim().toLowerCase() === c.toLowerCase())
  );
  if (!found) return [];
  const sheet = workbook.Sheets[found];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

function pick(row, keys) {
  for (const k of keys) {
    if (k in row && row[k] !== '') return row[k];
    const lower = k.toLowerCase();
    const matchedKey = Object.keys(row).find((rk) => rk.trim().toLowerCase() === lower);
    if (matchedKey && row[matchedKey] !== '') return row[matchedKey];
  }
  return '';
}

export function parsePamExcelWorkbook(filePath) {
  const wb = XLSX.readFile(filePath);

  const rawCulturas = getSheetRows(wb, ['Culturas', 'culturas', 'Produtos']);
  const rawMunicipios = getSheetRows(wb, ['Municipios', 'Municípios', 'municipios']);
  const rawPamMuni = getSheetRows(wb, ['PAM_Municipal', 'pam_municipal', 'PAM', 'Dados']);
  const rawPamEst = getSheetRows(wb, ['PAM_Estadual_Extra', 'PAM_Estadual', 'Estados']);

  const culturas = rawCulturas
    .map((row, idx) => {
      const nome = String(pick(row, ['nome', 'cultura', 'produto'])).trim();
      if (!nome) return null;
      const id = String(pick(row, ['id', 'cultura_id', 'slug']) || slugify(nome)).trim();
      const catRaw = String(pick(row, ['categoria', 'tipo'])).trim().toLowerCase();
      const categoria = catRaw.startsWith('temp') ? 'temporaria' : 'permanente';
      return {
        id,
        nome,
        categoria,
        ranking: Number(pick(row, ['ranking', 'rank', 'posicao'])) || idx + 1,
        cor_hex: String(pick(row, ['cor_hex', 'cor', 'accentColor']) || '#9A8C38').trim(),
        imagem_url: String(pick(row, ['imagem_url', 'imagem', 'imageUrl']) || '').trim(),
        texto_hover: String(pick(row, ['texto_hover', 'hover', 'hoverText']) || '').trim(),
        nome_cientifico: String(pick(row, ['nome_cientifico', 'scientificName']) || '').trim(),
        caracteristicas: String(pick(row, ['caracteristicas', 'characteristics']) || '').trim(),
      };
    })
    .filter(Boolean);

  const municipios = rawMunicipios
    .map((row) => {
      const codigoIbge = String(pick(row, ['codigo_ibge', 'cod_ibge', 'ibge', 'codarea'])).trim().padStart(7, '0');
      const nome = String(pick(row, ['nome', 'municipio', 'nm_mun'])).trim();
      if (!codigoIbge || codigoIbge === '0000000' || !nome) return null;

      const codigoUf = codigoIbge.slice(0, 2);
      const ufFromCode = CODE_TO_UF[codigoUf];
      const uf = String(pick(row, ['uf', 'sigla_uf']) || ufFromCode?.uf || '').trim().toUpperCase();
      const meta = UF_META[uf] ?? ufFromCode ?? { code: codigoUf, name: uf };

      const isNordesteVal = pick(row, ['is_nordeste', 'nordeste']);
      const isNordeste = isNordesteVal !== '' ? parseBool(isNordesteVal) : NE_UFS.has(uf);

      return {
        codigo_ibge: codigoIbge,
        nome,
        uf,
        nome_uf: String(pick(row, ['nome_uf']) || meta.name).trim(),
        codigo_uf: meta.code,
        lat: parseBrNumber(pick(row, ['lat', 'latitude'])) || null,
        lng: parseBrNumber(pick(row, ['lng', 'lon', 'longitude'])) || null,
        is_nordeste: isNordeste,
        is_sudene: parseBool(pick(row, ['is_sudene', 'sudene'])),
        is_semiarido: parseBool(pick(row, ['is_semiarido', 'semiarido', 'semiárido'])),
        is_caatinga: parseBool(pick(row, ['is_caatinga', 'caatinga'])),
      };
    })
    .filter(Boolean);

  const pamMunicipal = rawPamMuni
    .map((row) => {
      const culturaRaw = String(pick(row, ['cultura_id', 'cultura', 'produto'])).trim();
      const codigoIbge = String(pick(row, ['codigo_ibge', 'cod_ibge', 'ibge'])).trim().padStart(7, '0');
      const ano = Number(pick(row, ['ano', 'year']));
      if (!culturaRaw || !codigoIbge || codigoIbge === '0000000' || !ano) return null;

      const culturaId = culturas.some((c) => c.id === culturaRaw) ? culturaRaw : slugify(culturaRaw);
      const valorBrlRaw = pick(row, ['valor_brl', 'valor_reais']);
      const valorMilRaw = pick(row, ['valor_mil_reais', 'valor_mil']);
      const valorBrl =
        valorBrlRaw !== ''
          ? parseBrNumber(valorBrlRaw)
          : parseBrNumber(valorMilRaw) * 1000;

      const producaoT = parseBrNumber(pick(row, ['producao_t', 'quantidade_t', 'quantidade_produzida']));
      const areaPlantadaHa = parseBrNumber(pick(row, ['area_plantada_ha', 'area_plantada']));
      const areaColhidaHa = parseBrNumber(pick(row, ['area_colhida_ha', 'area_colhida']));
      let rendimento = parseBrNumber(pick(row, ['rendimento_kg_ha', 'rendimento']));
      if (!rendimento && areaColhidaHa > 0 && producaoT > 0) {
        rendimento = Math.round((producaoT * 1000) / areaColhidaHa);
      }

      return {
        cultura_id: culturaId,
        codigo_ibge: codigoIbge,
        ano,
        producao_t: producaoT,
        valor_brl: valorBrl,
        area_plantada_ha: areaPlantadaHa,
        area_colhida_ha: areaColhidaHa,
        rendimento_kg_ha: rendimento,
      };
    })
    .filter(Boolean);

  const pamEstadualExtra = rawPamEst
    .map((row) => {
      const culturaRaw = String(pick(row, ['cultura_id', 'cultura', 'produto'])).trim();
      const uf = String(pick(row, ['uf', 'sigla_uf'])).trim().toUpperCase();
      const ano = Number(pick(row, ['ano', 'year']));
      if (!culturaRaw || !uf || !ano) return null;

      const meta = UF_META[uf] ?? { code: '00', name: uf };
      const culturaId = culturas.some((c) => c.id === culturaRaw) ? culturaRaw : slugify(culturaRaw);
      const valorBrlRaw = pick(row, ['valor_brl', 'valor_reais']);
      const valorMilRaw = pick(row, ['valor_mil_reais', 'valor_mil']);
      const valorBrl =
        valorBrlRaw !== ''
          ? parseBrNumber(valorBrlRaw)
          : parseBrNumber(valorMilRaw) * 1000;

      const producaoT = parseBrNumber(pick(row, ['producao_t', 'quantidade_t', 'quantidade_produzida']));
      const areaPlantadaHa = parseBrNumber(pick(row, ['area_plantada_ha', 'area_plantada']));
      const areaColhidaHa = parseBrNumber(pick(row, ['area_colhida_ha', 'area_colhida']));
      let rendimento = parseBrNumber(pick(row, ['rendimento_kg_ha', 'rendimento']));
      if (!rendimento && areaColhidaHa > 0 && producaoT > 0) {
        rendimento = Math.round((producaoT * 1000) / areaColhidaHa);
      }

      return {
        cultura_id: culturaId,
        uf,
        nome_uf: meta.name,
        codigo_uf: meta.code,
        ano,
        producao_t: producaoT,
        valor_brl: valorBrl,
        area_plantada_ha: areaPlantadaHa,
        area_colhida_ha: areaColhidaHa,
        rendimento_kg_ha: rendimento,
      };
    })
    .filter(Boolean);

  return { culturas, municipios, pamMunicipal, pamEstadualExtra };
}
