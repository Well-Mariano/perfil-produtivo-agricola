-- ============================================================================
-- Schema PostgreSQL — Perfil Produtivo Agrícola (Data Nordeste / SUDENE)
-- Fonte dos dados: Pesquisa Agrícola Municipal (PAM / IBGE)
-- Regra de Rendimento Agregado: ROUND((producao * 1000) / area_colhida, 0) — inteiro sem casas decimais (padrão IBGE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS culturas (
  id                      TEXT PRIMARY KEY,              -- ex: 'agave-sisal'
  nome                    TEXT NOT NULL,                 -- ex: 'Agave (Sisal)'
  categoria               TEXT NOT NULL CHECK (categoria IN ('permanente', 'temporaria')),
  ranking                 INTEGER NOT NULL DEFAULT 99,
  cor_hex                 TEXT NOT NULL DEFAULT '#9A8C38',
  imagem_url              TEXT NOT NULL DEFAULT '',
  texto_hover             TEXT NOT NULL DEFAULT '',
  nome_cientifico         TEXT NOT NULL DEFAULT '',
  caracteristicas         TEXT NOT NULL DEFAULT '',
  unidade_quantidade      TEXT NOT NULL DEFAULT 'toneladas' CHECK (unidade_quantidade IN ('toneladas', 'mil_frutos')),
  unidade_rendimento      TEXT NOT NULL DEFAULT 'kg/ha' CHECK (unidade_rendimento IN ('kg/ha', 'frutos/ha')),
  habilitar_comparativo   BOOLEAN NOT NULL DEFAULT TRUE,
  motivo_sem_comparativo  TEXT NOT NULL DEFAULT '',
  fonte_cultura_id        TEXT NOT NULL DEFAULT '',      -- id_cultura na tabela pam_municipal (ex: 'graviola')
  mapeamento_json         JSONB NOT NULL DEFAULT '{}'::jsonb,
  atualizado_em           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migração idempotente para bancos que já executaram a versão anterior do schema
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS unidade_quantidade TEXT NOT NULL DEFAULT 'toneladas';
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS unidade_rendimento TEXT NOT NULL DEFAULT 'kg/ha';
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS habilitar_comparativo BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS motivo_sem_comparativo TEXT NOT NULL DEFAULT '';
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS fonte_cultura_id TEXT NOT NULL DEFAULT '';
ALTER TABLE culturas ADD COLUMN IF NOT EXISTS mapeamento_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS municipios (
  codigo_ibge   CHAR(7) PRIMARY KEY,             -- ex: '2906006'
  nome          TEXT NOT NULL,                   -- ex: 'Campo Formoso'
  uf            CHAR(2) NOT NULL,                -- ex: 'BA'
  nome_uf       TEXT NOT NULL,                   -- ex: 'Bahia'
  codigo_uf     CHAR(2) NOT NULL,                -- ex: '29'
  lat           DOUBLE PRECISION,
  lng           DOUBLE PRECISION,
  is_nordeste   BOOLEAN NOT NULL DEFAULT FALSE,
  is_sudene     BOOLEAN NOT NULL DEFAULT FALSE,
  is_semiarido  BOOLEAN NOT NULL DEFAULT FALSE,
  is_caatinga   BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_municipios_uf ON municipios (uf);
CREATE INDEX IF NOT EXISTS idx_municipios_recortes ON municipios (is_nordeste, is_sudene, is_semiarido, is_caatinga);

CREATE TABLE IF NOT EXISTS pam_municipal (
  cultura_id       TEXT NOT NULL,                -- ex: 'graviola', 'sisal-ou-agave-fibra' (base bruta PAM, independente dos cards)
  codigo_ibge      CHAR(7) NOT NULL REFERENCES municipios(codigo_ibge) ON DELETE CASCADE,
  ano              INTEGER NOT NULL,
  producao_t       DOUBLE PRECISION NOT NULL DEFAULT 0, -- toneladas ou mil frutos (conforme culturas.unidade_quantidade)
  valor_brl        DOUBLE PRECISION NOT NULL DEFAULT 0, -- em R$ (mil reais * 1000)
  area_plantada_ha DOUBLE PRECISION NOT NULL DEFAULT 0,
  area_colhida_ha  DOUBLE PRECISION NOT NULL DEFAULT 0,
  rendimento_kg_ha INTEGER NOT NULL DEFAULT 0,          -- kg/ha ou frutos/ha truncado
  PRIMARY KEY (cultura_id, codigo_ibge, ano)
);

-- Desvincula FK antiga (caso já criada) para que excluir um card em "culturas" nunca apague os dados brutos da PAM
ALTER TABLE pam_municipal DROP CONSTRAINT IF EXISTS pam_municipal_cultura_id_fkey;

CREATE INDEX IF NOT EXISTS idx_pam_municipal_ano ON pam_municipal (ano);
CREATE INDEX IF NOT EXISTS idx_pam_municipal_cultura_ano ON pam_municipal (cultura_id, ano);

CREATE TABLE IF NOT EXISTS pam_estadual_extra (
  cultura_id       TEXT NOT NULL,
  uf               CHAR(2) NOT NULL,
  nome_uf          TEXT NOT NULL,
  codigo_uf        CHAR(2) NOT NULL,
  ano              INTEGER NOT NULL,
  producao_t       DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_brl        DOUBLE PRECISION NOT NULL DEFAULT 0,
  area_plantada_ha DOUBLE PRECISION NOT NULL DEFAULT 0,
  area_colhida_ha  DOUBLE PRECISION NOT NULL DEFAULT 0,
  rendimento_kg_ha INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (cultura_id, uf, ano)
);

ALTER TABLE pam_estadual_extra DROP CONSTRAINT IF EXISTS pam_estadual_extra_cultura_id_fkey;

CREATE TABLE IF NOT EXISTS cms_conteudo (
  chave         TEXT PRIMARY KEY,                -- 'home' | 'painel' | 'meta'
  dados_json    JSONB NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- VIEW: Consolidação Estadual por Cultura e Ano
-- Rendimento calculado pela regra oficial IBGE: ROUND((producao * 1000) / area_colhida, 0)
-- ============================================================================
CREATE OR REPLACE VIEW vw_pam_estadual AS
WITH muni_agg AS (
  SELECT
    p.cultura_id,
    m.uf,
    MAX(m.nome_uf) AS nome_uf,
    MAX(m.codigo_uf) AS codigo_uf,
    p.ano,
    SUM(p.producao_t) AS producao_t,
    SUM(p.valor_brl) AS valor_brl,
    SUM(p.area_plantada_ha) AS area_plantada_ha,
    SUM(p.area_colhida_ha) AS area_colhida_ha,
    CASE
      WHEN SUM(p.area_colhida_ha) > 0
      THEN ROUND(((SUM(p.producao_t) * 1000.0) / SUM(p.area_colhida_ha))::numeric, 0)::integer
      ELSE 0
    END AS rendimento_kg_ha
  FROM pam_municipal p
  JOIN municipios m ON m.codigo_ibge = p.codigo_ibge
  GROUP BY p.cultura_id, m.uf, p.ano
)
SELECT * FROM muni_agg
UNION ALL
SELECT
  e.cultura_id,
  e.uf,
  e.nome_uf,
  e.codigo_uf,
  e.ano,
  e.producao_t,
  e.valor_brl,
  e.area_plantada_ha,
  e.area_colhida_ha,
  CASE
    WHEN e.area_colhida_ha > 0
    THEN ROUND(((e.producao_t * 1000.0) / e.area_colhida_ha)::numeric, 0)::integer
    ELSE e.rendimento_kg_ha
  END AS rendimento_kg_ha
FROM pam_estadual_extra e
WHERE NOT EXISTS (
  SELECT 1
  FROM muni_agg ma
  WHERE ma.cultura_id = e.cultura_id
    AND ma.uf = e.uf
    AND ma.ano = e.ano
);

-- ============================================================================
-- VIEW: Consolidação por Recorte Territorial (Nordeste, Sudene, Semiárido, Caatinga, Nacional)
-- Rendimento calculado pela regra oficial IBGE: ROUND((producao * 1000) / area_colhida, 0)
-- ============================================================================
CREATE OR REPLACE VIEW vw_pam_recortes AS
WITH recortes_base AS (
  SELECT p.cultura_id, p.ano, 'nordeste'::text AS recorte, p.producao_t, p.valor_brl, p.area_plantada_ha, p.area_colhida_ha
  FROM pam_municipal p JOIN municipios m ON m.codigo_ibge = p.codigo_ibge WHERE m.is_nordeste
  UNION ALL
  SELECT p.cultura_id, p.ano, 'sudene'::text AS recorte, p.producao_t, p.valor_brl, p.area_plantada_ha, p.area_colhida_ha
  FROM pam_municipal p JOIN municipios m ON m.codigo_ibge = p.codigo_ibge WHERE m.is_sudene
  UNION ALL
  SELECT p.cultura_id, p.ano, 'semiarido'::text AS recorte, p.producao_t, p.valor_brl, p.area_plantada_ha, p.area_colhida_ha
  FROM pam_municipal p JOIN municipios m ON m.codigo_ibge = p.codigo_ibge WHERE m.is_semiarido
  UNION ALL
  SELECT p.cultura_id, p.ano, 'caatinga'::text AS recorte, p.producao_t, p.valor_brl, p.area_plantada_ha, p.area_colhida_ha
  FROM pam_municipal p JOIN municipios m ON m.codigo_ibge = p.codigo_ibge WHERE m.is_caatinga
),
nacional AS (
  SELECT
    cultura_id,
    ano,
    SUM(producao_t) AS nacional_producao_t,
    SUM(valor_brl) AS nacional_valor_brl,
    CASE
      WHEN SUM(area_colhida_ha) > 0
      THEN ROUND(((SUM(producao_t) * 1000.0) / SUM(area_colhida_ha))::numeric, 0)::integer
      ELSE 0
    END AS nacional_rendimento_kg_ha
  FROM vw_pam_estadual
  GROUP BY cultura_id, ano
)
SELECT
  r.cultura_id,
  r.ano,
  r.recorte,
  SUM(r.producao_t) AS producao_t,
  SUM(r.valor_brl) AS valor_brl,
  SUM(r.area_plantada_ha) AS area_plantada_ha,
  SUM(r.area_colhida_ha) AS area_colhida_ha,
  CASE
    WHEN SUM(r.area_colhida_ha) > 0
    THEN ROUND(((SUM(r.producao_t) * 1000.0) / SUM(r.area_colhida_ha))::numeric, 0)::integer
    ELSE 0
  END AS rendimento_kg_ha,
  COALESCE(n.nacional_producao_t, SUM(r.producao_t)) AS nacional_producao_t,
  COALESCE(n.nacional_valor_brl, SUM(r.valor_brl)) AS nacional_valor_brl,
  COALESCE(n.nacional_rendimento_kg_ha, 0) AS nacional_rendimento_kg_ha,
  CASE
    WHEN COALESCE(n.nacional_valor_brl, 0) > 0
    THEN LEAST(100.0, ROUND(((SUM(r.valor_brl) / n.nacional_valor_brl) * 100.0)::numeric, 2)::double precision)
    ELSE 0
  END AS representatividade_nacional_pct
FROM recortes_base r
LEFT JOIN nacional n ON n.cultura_id = r.cultura_id AND n.ano = r.ano
GROUP BY r.cultura_id, r.ano, r.recorte, n.nacional_producao_t, n.nacional_valor_brl, n.nacional_rendimento_kg_ha;
