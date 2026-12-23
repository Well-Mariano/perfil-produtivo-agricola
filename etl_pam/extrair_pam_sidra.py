#!/usr/bin/env python3
"""
Extrator Oficial da PAM (Pesquisa Agrícola Municipal - IBGE / SIDRA)
--------------------------------------------------------------------
Baixa automaticamente as Tabelas 1612 (Lavouras Temporárias) e 1613
(Lavouras Permanentes) para todos os municípios do Brasil e todos os anos
solicitados, respeitando o limite de 50.000 células/requisição da API do SIDRA
via fatiamento por (tabela, ano, produto) + cache incremental em disco.

Saídas geradas em etl_pam/saida/ (UTF-8 BOM + ';', prontas para abrir no Excel):
  1. pam_municipal_consolidada_<inicio>_<fim>.csv
  2. ranking_nordeste_<ano_recente>.csv
  3. ranking_nordeste_top10_<ano_recente>.csv
  4. resumo_estadual_nordeste_<inicio>_<fim>.csv

Exemplos de uso:
  python etl_pam/extrair_pam_sidra.py --inicio 2014 --fim 2025
  python etl_pam/extrair_pam_sidra.py --inicio 2025 --fim 2025 --limite-produtos 5
"""

from __future__ import annotations

import argparse
import math
import re
import sys
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import pandas as pd
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / "cache"
OUT_DIR = BASE_DIR / "saida"

TABLES = {
    1612: {
        "categoria": "temporaria",
        "classificacao": 81,
        "variaveis": ["109", "216", "214", "112", "215"],
        "var_area_plantada": "109",
    },
    1613: {
        "categoria": "permanente",
        "classificacao": 82,
        "variaveis": ["2313", "216", "214", "112", "215"],
        "var_area_plantada": "2313",
    },
}

UF_BY_CODE = {
    "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
    "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA",
    "31": "MG", "32": "ES", "33": "RJ", "35": "SP",
    "41": "PR", "42": "SC", "43": "RS",
    "50": "MS", "51": "MT", "52": "GO", "53": "DF",
}

# Produtos excluídos para evitar dupla contagem (mantém apenas "Café (em grão) Total" = 2723)
EXCLUDED_PRODUCT_IDS = {
    "31619",  # Café (em grão) Arábica (subcategoria de Café Total)
    "31620",  # Café (em grão) Canephora (subcategoria de Café Total)
}

# Produtos expressos em Mil frutos (e rendimento em Frutos/ha) na nota de rodapé do IBGE
FRUIT_UNIT_PRODUCT_IDS = {
    "2688",  # Abacaxi*
    "2727",  # Coco-da-baía*
}

EMPTY_TOKENS = {"", "-", "..", "...", "X", None}

CACHE_COLUMNS = [
    "categoria",
    "cultura_cod_sidra",
    "cultura_id",
    "cultura_nome",
    "unidade_quantidade",
    "unidade_rendimento",
    "codigo_ibge",
    "municipio",
    "uf",
    "is_nordeste",
    "ano",
    "area_plantada_ou_destinada_ha",
    "area_colhida_ha",
    "quantidade_produzida",
    "rendimento_medio",
    "valor_producao_mil_reais",
]


def build_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(
        total=4,
        backoff_factor=1.2,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    adapter = HTTPAdapter(max_retries=retry, pool_connections=16, pool_maxsize=16)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    session.headers.update({"User-Agent": "SUDENE-DataNordeste-PAM-ETL/1.0"})
    return session


def clean_crop_name(raw_name: str) -> str:
    # Remove asteriscos de nota de rodapé do IBGE (ex: "Abacaxi*") e espaços duplicados
    cleaned = raw_name.replace("*", "").strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFD", text)
    ascii_only = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_only.lower()).strip("-")
    return slug


def parse_numeric(val: object) -> float:
    if val in EMPTY_TOKENS:
        return 0.0
    s = str(val).strip()
    if s in EMPTY_TOKENS:
        return 0.0
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def get_product_units(product_id: str) -> Tuple[str, str]:
    if str(product_id) in FRUIT_UNIT_PRODUCT_IDS:
        return "Mil frutos", "Frutos/ha"
    return "Toneladas", "kg/ha"


def calc_truncated_yield(quantidade_produzida: float, area_colhida_ha: float) -> int:
    """
    Regra oficial IBGE/SUDENE para territórios agregados:
      1) multiplica toneladas (ou mil frutos) por 1000
      2) divide pela área colhida (ha)
      3) arredonda para inteiro sem casas decimais (padrão IBGE/SIDRA)
    """
    if area_colhida_ha <= 0 or quantidade_produzida <= 0:
        return 0
    return int(math.floor(((quantidade_produzida * 1000.0) / area_colhida_ha) + 0.5))


def fetch_table_metadata(session: requests.Session, table_id: int) -> Tuple[List[int], List[Dict[str, str]]]:
    meta_url = f"https://servicodados.ibge.gov.br/api/v3/agregados/{table_id}/metadados"
    per_url = f"https://servicodados.ibge.gov.br/api/v3/agregados/{table_id}/periodos"

    meta = session.get(meta_url, timeout=45).json()
    periodos = session.get(per_url, timeout=45).json()

    available_years = sorted(int(p["id"]) for p in periodos if str(p.get("id", "")).isdigit())

    classif_id = TABLES[table_id]["classificacao"]
    products: List[Dict[str, str]] = []
    for cl in meta.get("classificacoes", []):
        if int(cl["id"]) == classif_id:
            for cat in cl.get("categorias", []):
                prod_id = str(cat["id"])
                # Ignora código 0 ("Total") e subcategorias duplicadas (Café Arábica e Canephora)
                if prod_id == "0" or prod_id in EXCLUDED_PRODUCT_IDS:
                    continue
                nome_limpo = clean_crop_name(str(cat["nome"]))
                products.append(
                    {
                        "id": prod_id,
                        "nome_original": str(cat["nome"]),
                        "nome": nome_limpo,
                        "slug": slugify(nome_limpo),
                    }
                )
    return available_years, products


def fetch_chunk(
    session: requests.Session,
    table_id: int,
    year: int,
    product: Dict[str, str],
    force: bool = False,
) -> Tuple[Path, int, bool]:
    """
    Baixa 1 (tabela, ano, produto) com todas as 5 variáveis (~27.850 células < 50.000).
    Retorna (caminho_cache, qtd_linhas_validas, veio_do_cache).
    """
    cache_file = CACHE_DIR / f"t{table_id}_{year}_p{product['id']}.csv"
    if cache_file.exists() and not force:
        try:
            df_cached = pd.read_csv(cache_file, dtype={"codigo_ibge": str, "cultura_cod_sidra": str})
            return cache_file, len(df_cached), True
        except Exception:
            pass  # Cache corrompido: baixa novamente

    cfg = TABLES[table_id]
    vars_str = ",".join(cfg["variaveis"])
    classif = cfg["classificacao"]
    url = (
        f"https://apisidra.ibge.gov.br/values"
        f"/t/{table_id}/n6/all/v/{vars_str}/p/{year}/c{classif}/{product['id']}?formato=json"
    )

    last_err: Optional[Exception] = None
    for attempt in range(1, 5):
        try:
            resp = session.get(url, timeout=75)
            if resp.status_code == 400:
                # Produto pode não existir naquele ano (ex.: culturas incorporadas após 2014)
                pd.DataFrame(columns=CACHE_COLUMNS).to_csv(cache_file, index=False)
                return cache_file, 0, False
            resp.raise_for_status()
            payload = resp.json()
            break
        except Exception as err:
            last_err = err
            time.sleep(1.5 * attempt)
    else:
        raise RuntimeError(f"Falha ao baixar t={table_id} ano={year} prod={product['id']}: {last_err}")

    if not isinstance(payload, list) or len(payload) <= 1:
        pd.DataFrame(columns=CACHE_COLUMNS).to_csv(cache_file, index=False)
        return cache_file, 0, False

    area_var_code = cfg["var_area_plantada"]
    by_muni: Dict[str, Dict[str, object]] = {}
    unidade_qtd, unidade_rend = get_product_units(product["id"])

    # Pula índice 0 (cabeçalho descritivo do SIDRA)
    for row in payload[1:]:
        raw_val = row.get("V")
        val = parse_numeric(raw_val)
        var_code = str(row.get("D2C", ""))

        if val == 0.0:
            continue

        cod_ibge = str(row.get("D1C", "")).zfill(7)
        if len(cod_ibge) != 7 or not cod_ibge.isdigit():
            continue

        rec = by_muni.get(cod_ibge)
        if rec is None:
            muni_raw = str(row.get("D1N", "")).strip()
            muni_clean = re.sub(r"\s*\([A-Z]{2}\)\s*$", "", muni_raw)
            uf = UF_BY_CODE.get(cod_ibge[:2], "")
            rec = {
                "categoria": cfg["categoria"],
                "cultura_cod_sidra": product["id"],
                "cultura_id": product["slug"],
                "cultura_nome": product["nome"],
                "unidade_quantidade": unidade_qtd,
                "unidade_rendimento": unidade_rend,
                "codigo_ibge": cod_ibge,
                "municipio": muni_clean,
                "uf": uf,
                "is_nordeste": cod_ibge.startswith("2"),
                "ano": year,
                "area_plantada_ou_destinada_ha": 0.0,
                "area_colhida_ha": 0.0,
                "quantidade_produzida": 0.0,
                "rendimento_medio": 0,
                "valor_producao_mil_reais": 0.0,
            }
            by_muni[cod_ibge] = rec

        if var_code == area_var_code:
            rec["area_plantada_ou_destinada_ha"] = val
        elif var_code == "216":
            rec["area_colhida_ha"] = val
        elif var_code == "214":
            rec["quantidade_produzida"] = val
        elif var_code == "112":
            rec["rendimento_medio"] = int(math.floor(val + 0.5))
        elif var_code == "215":
            rec["valor_producao_mil_reais"] = val

    if by_muni:
        df_out = pd.DataFrame(list(by_muni.values()), columns=CACHE_COLUMNS)
    else:
        df_out = pd.DataFrame(columns=CACHE_COLUMNS)

    df_out.to_csv(cache_file, index=False)
    return cache_file, len(df_out), False


def build_rankings_and_exports(df_all: pd.DataFrame, start_year: int, end_year: int) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    if df_all.empty:
        print("Nenhum registro válido encontrado para exportar.")
        return

    # Normaliza compatibilidade com caches antigos (garante unidade correta e coluna rendimento_medio)
    if "rendimento_medio_kg_ha" in df_all.columns and "rendimento_medio" not in df_all.columns:
        df_all = df_all.rename(columns={"rendimento_medio_kg_ha": "rendimento_medio"})
    elif "rendimento_medio_kg_ha" in df_all.columns and "rendimento_medio" in df_all.columns:
        df_all["rendimento_medio"] = df_all["rendimento_medio"].fillna(df_all["rendimento_medio_kg_ha"])
        df_all = df_all.drop(columns=["rendimento_medio_kg_ha"])

    # Remove subcategorias duplicadas do café mesmo se vierem de cache anterior
    df_all = df_all[~df_all["cultura_cod_sidra"].astype(str).isin(EXCLUDED_PRODUCT_IDS)].copy()

    # Corrige unidades oficiais (Abacaxi e Coco-da-baía -> Mil frutos / Frutos/ha)
    units_series = df_all["cultura_cod_sidra"].astype(str).apply(get_product_units)
    df_all["unidade_quantidade"] = [u[0] for u in units_series]
    df_all["unidade_rendimento"] = [u[1] for u in units_series]

    # Padroniza tipos numéricos
    num_cols = [
        "area_plantada_ou_destinada_ha",
        "area_colhida_ha",
        "quantidade_produzida",
        "rendimento_medio",
        "valor_producao_mil_reais",
    ]
    for col in num_cols:
        df_all[col] = pd.to_numeric(df_all[col], errors="coerce").fillna(0.0)
    df_all["rendimento_medio"] = df_all["rendimento_medio"].astype(int)
    df_all["ano"] = df_all["ano"].astype(int)
    df_all["is_nordeste"] = df_all["is_nordeste"].astype(bool)

    df_all = df_all[CACHE_COLUMNS].sort_values(["ano", "categoria", "cultura_nome", "codigo_ibge"]).reset_index(drop=True)

    # 1. Base municipal consolidada (UTF-8 BOM + ';' + decimal=',' para Excel PT-BR)
    consolidado_path = OUT_DIR / f"pam_municipal_consolidada_{start_year}_{end_year}.csv"
    df_all.to_csv(consolidado_path, sep=";", decimal=",", index=False, encoding="utf-8-sig")
    print(f"\n[1/4] Base municipal consolidada salva em: {consolidado_path} ({len(df_all):,} linhas)")

    # 2. Ranking oficial do Nordeste no ano mais recente por representatividade na quantidade produzida
    latest_year = int(df_all["ano"].max())
    df_latest = df_all[df_all["ano"] == latest_year].copy()

    br_agg = (
        df_latest.groupby(["categoria", "cultura_cod_sidra", "cultura_id", "cultura_nome"], as_index=False)
        .agg(
            unidade_quantidade=("unidade_quantidade", "first"),
            unidade_rendimento=("unidade_rendimento", "first"),
            producao_brasil=("quantidade_produzida", "sum"),
            valor_brasil_mil_reais=("valor_producao_mil_reais", "sum"),
            area_colhida_brasil_ha=("area_colhida_ha", "sum"),
        )
    )

    ne_agg = (
        df_latest[df_latest["is_nordeste"]]
        .groupby(["categoria", "cultura_cod_sidra", "cultura_id", "cultura_nome"], as_index=False)
        .agg(
            producao_nordeste=("quantidade_produzida", "sum"),
            valor_nordeste_mil_reais=("valor_producao_mil_reais", "sum"),
            area_plantada_nordeste_ha=("area_plantada_ou_destinada_ha", "sum"),
            area_colhida_nordeste_ha=("area_colhida_ha", "sum"),
            municipios_produtores_ne=("codigo_ibge", "nunique"),
        )
    )

    ranking = br_agg.merge(
        ne_agg,
        on=["categoria", "cultura_cod_sidra", "cultura_id", "cultura_nome"],
        how="left",
    )
    for col in [
        "producao_nordeste",
        "valor_nordeste_mil_reais",
        "area_plantada_nordeste_ha",
        "area_colhida_nordeste_ha",
        "municipios_produtores_ne",
    ]:
        ranking[col] = ranking[col].fillna(0)
    ranking["municipios_produtores_ne"] = ranking["municipios_produtores_ne"].astype(int)

    ranking["ano_referencia"] = latest_year
    ranking["rendimento_nordeste_trunc"] = ranking.apply(
        lambda r: calc_truncated_yield(r["producao_nordeste"], r["area_colhida_nordeste_ha"]),
        axis=1,
    )
    ranking["rendimento_brasil_trunc"] = ranking.apply(
        lambda r: calc_truncated_yield(r["producao_brasil"], r["area_colhida_brasil_ha"]),
        axis=1,
    )
    ranking["representatividade_ne_qtd_pct"] = ranking.apply(
        lambda r: round((r["producao_nordeste"] / r["producao_brasil"]) * 100.0, 2)
        if r["producao_brasil"] > 0
        else 0.0,
        axis=1,
    )
    ranking["representatividade_ne_valor_pct"] = ranking.apply(
        lambda r: round((r["valor_nordeste_mil_reais"] / r["valor_brasil_mil_reais"]) * 100.0, 2)
        if r["valor_brasil_mil_reais"] > 0
        else 0.0,
        axis=1,
    )

    # Ordena por categoria: maior representatividade do NE na quantidade produzida (desempate: valor NE)
    ranking = ranking.sort_values(
        ["categoria", "representatividade_ne_qtd_pct", "valor_nordeste_mil_reais"],
        ascending=[True, False, False],
    ).reset_index(drop=True)

    ranking["ranking_ne_qtd"] = ranking.groupby("categoria").cumcount() + 1
    ranking["top10_destaque"] = ranking["ranking_ne_qtd"].apply(lambda x: "Sim" if x <= 10 else "Não")

    rank_cols = [
        "ano_referencia",
        "categoria",
        "ranking_ne_qtd",
        "top10_destaque",
        "cultura_id",
        "cultura_nome",
        "cultura_cod_sidra",
        "unidade_quantidade",
        "unidade_rendimento",
        "representatividade_ne_qtd_pct",
        "producao_nordeste",
        "producao_brasil",
        "rendimento_nordeste_trunc",
        "rendimento_brasil_trunc",
        "representatividade_ne_valor_pct",
        "valor_nordeste_mil_reais",
        "valor_brasil_mil_reais",
        "area_plantada_nordeste_ha",
        "area_colhida_nordeste_ha",
        "municipios_produtores_ne",
    ]
    ranking = ranking[rank_cols]

    ranking_path = OUT_DIR / f"ranking_nordeste_{latest_year}.csv"
    ranking.to_csv(ranking_path, sep=";", decimal=",", index=False, encoding="utf-8-sig")
    print(f"[2/4] Ranking completo do Nordeste ({latest_year}) salvo em: {ranking_path}")

    # 3. Top 10 Permanentes + Top 10 Temporárias
    top10 = ranking[ranking["ranking_ne_qtd"] <= 10].copy()
    top10_path = OUT_DIR / f"ranking_nordeste_top10_{latest_year}.csv"
    top10.to_csv(top10_path, sep=";", decimal=",", index=False, encoding="utf-8-sig")
    print(f"[3/4] Top 10 Permanentes + Temporárias ({latest_year}) salvo em: {top10_path}")

    # 4. Resumo estadual do Nordeste (rendimento calculado por truncamento: TRUNC((qtd * 1000) / area_colhida))
    resumo_est = (
        df_all[df_all["is_nordeste"]]
        .groupby(
            ["ano", "uf", "categoria", "cultura_id", "cultura_nome", "unidade_quantidade", "unidade_rendimento"],
            as_index=False,
        )
        .agg(
            area_plantada_ou_destinada_ha=("area_plantada_ou_destinada_ha", "sum"),
            area_colhida_ha=("area_colhida_ha", "sum"),
            quantidade_produzida=("quantidade_produzida", "sum"),
            valor_producao_mil_reais=("valor_producao_mil_reais", "sum"),
            municipios_produtores=("codigo_ibge", "nunique"),
        )
    )
    resumo_est["rendimento_medio_trunc"] = resumo_est.apply(
        lambda r: calc_truncated_yield(r["quantidade_produzida"], r["area_colhida_ha"]),
        axis=1,
    )
    resumo_est = resumo_est.sort_values(["ano", "uf", "valor_producao_mil_reais"], ascending=[False, True, False])
    resumo_path = OUT_DIR / f"resumo_estadual_nordeste_{start_year}_{end_year}.csv"
    resumo_est.to_csv(resumo_path, sep=";", decimal=",", index=False, encoding="utf-8-sig")
    print(f"[4/4] Resumo estadual do Nordeste salvo em: {resumo_path}")

    # Mostra prévia do Top 10 no terminal
    for cat_key, cat_title in [("permanente", "PERMANENTES"), ("temporaria", "TEMPORÁRIAS")]:
        sub = top10[top10["categoria"] == cat_key]
        if not sub.empty:
            print(f"\n=== TOP {len(sub)} CULTURAS {cat_title} ({latest_year}) — Participação NE na Qtd. Produzida ===")
            for _, row in sub.iterrows():
                print(
                    f"  {int(row['ranking_ne_qtd']):2d}º {row['cultura_nome']:<32} "
                    f"| NE/BR Qtd: {row['representatividade_ne_qtd_pct']:6.2f}% "
                    f"| Qtd NE: {row['producao_nordeste']:>12,.0f} ({row['unidade_quantidade']}) "
                    f"| Valor NE: R$ {row['valor_nordeste_mil_reais']:>11,.0f} mil"
                )


def main() -> None:
    parser = argparse.ArgumentParser(description="Extrator automático da PAM/IBGE via API oficial do SIDRA.")
    parser.add_argument("--inicio", type=int, default=2014, help="Ano inicial (padrão: 2014)")
    parser.add_argument("--fim", type=int, default=2025, help="Ano final (padrão: 2025)")
    parser.add_argument("--tabelas", type=str, default="1612,1613", help="Tabelas SIDRA separadas por vírgula (padrão: 1612,1613)")
    parser.add_argument("--workers", type=int, default=4, help="Requisições paralelas educadas (padrão: 4)")
    parser.add_argument("--limite-produtos", type=int, default=0, help="Limita quantidade de produtos por tabela (0 = todos)")
    parser.add_argument("--forcar", action="store_true", help="Ignora o cache local e baixa tudo novamente")
    args = parser.parse_args()

    table_ids = [int(t.strip()) for t in args.tabelas.split(",") if t.strip()]
    for t in table_ids:
        if t not in TABLES:
            print(f"Erro: tabela {t} não suportada. Use 1612 (temporárias) e/ou 1613 (permanentes).")
            sys.exit(1)

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    session = build_session()

    jobs: List[Tuple[int, int, Dict[str, str]]] = []
    for table_id in table_ids:
        avail_years, products = fetch_table_metadata(session, table_id)
        selected_years = [y for y in range(args.inicio, args.fim + 1) if y in avail_years]
        if args.limite_produtos > 0:
            products = products[: args.limite_produtos]
        print(
            f"Tabela {table_id} ({TABLES[table_id]['categoria']}): "
            f"{len(products)} produtos × {len(selected_years)} anos ({selected_years[0]}..{selected_years[-1]})"
        )
        for year in selected_years:
            for prod in products:
                jobs.append((table_id, year, prod))

    total = len(jobs)
    if total == 0:
        print("Nenhuma combinação de (tabela, ano, produto) disponível para o intervalo informado.")
        sys.exit(0)

    print(f"\nTotal de blocos (<= 27.850 células cada): {total} | Workers: {args.workers}")
    t0 = time.time()
    cache_files: List[Path] = []
    errors: List[str] = []
    cached_hits = 0
    done = 0

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(fetch_chunk, session, tid, yr, prod, args.forcar): (tid, yr, prod)
            for tid, yr, prod in jobs
        }
        for fut in as_completed(futures):
            tid, yr, prod = futures[fut]
            done += 1
            try:
                path_out, nrows, from_cache = fut.result()
                cache_files.append(path_out)
                if from_cache:
                    cached_hits += 1
                if done % 25 == 0 or done == total:
                    elapsed = time.time() - t0
                    pct = (done / total) * 100
                    print(
                        f"  Progresso: {done}/{total} ({pct:5.1f}%) | "
                        f"Cache: {cached_hits} | Tempo: {elapsed:5.1f}s | Último: t{tid} {yr} {prod['nome']} ({nrows} mun.)"
                    )
            except Exception as err:
                msg = f"t{tid} {yr} {prod['nome']}: {err}"
                errors.append(msg)
                print(f"  [AVISO] {msg}")

    if errors:
        print(f"\nAtenção: {len(errors)} bloco(s) falharam. Rode o comando novamente para retomar só o que faltou.")

    # Consolida todos os CSVs do cache correspondentes à execução atual
    frames: List[pd.DataFrame] = []
    for cf in cache_files:
        try:
            part = pd.read_csv(cf, dtype={"codigo_ibge": str, "cultura_cod_sidra": str})
            if not part.empty:
                frames.append(part)
        except Exception as err:
            print(f"  [AVISO] Erro ao ler cache {cf.name}: {err}")

    if not frames:
        print("Nenhum dado válido consolidado.")
        return

    df_all = pd.concat(frames, ignore_index=True)
    build_rankings_and_exports(df_all, args.inicio, args.fim)
    print(f"\nConcluído em {time.time() - t0:.1f}s!")


if __name__ == "__main__":
    main()
