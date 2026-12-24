#!/usr/bin/env python3
"""
Preparador de Malhas Geográficas Locais e Recortes Territoriais (SUDENE / Data Nordeste)
----------------------------------------------------------------------------------------
Lê os arquivos oficiais em `etl_pam/recortes/`:
  - Limite_AAS.zip                         (cd_sudene = '1' -> Área de Atuação da SUDENE)
  - LIM_Semiarido_Contorno_2021.zip        (Delimitação do Semiárido)
  - Limite_Caatinga.zip                    (Bioma Caatinga)
  - lista_municipios_area_de_interesse.xlsx (5.571 municípios com flags Sudene/Semiárido/NE/Caatinga)

E gera arquivos GeoJSON super leves em `public/geo/` (sem depender da API do IBGE
quando o usuário abrir o portal):
  1. public/geo/limite_sudene.geojson
  2. public/geo/limite_semiarido.geojson
  3. public/geo/limite_caatinga.geojson
  4. public/geo/brasil_ufs.geojson
  5. public/geo/nordeste_ufs.geojson
  6. public/geo/municipios_sudene.geojson  (todos os 2.074 municípios: NE + MG + ES)
  7. etl_pam/recortes/recortes_municipios.csv (tabela limpa pronta para carga rápida)

Uso:
  python etl_pam/preparar_malhas_e_recortes.py
  python etl_pam/preparar_malhas_e_recortes.py --apenas-limites   (regera só os 3 contornos .zip, 100% offline)
"""

from __future__ import annotations

import argparse
import json
import math
import pathlib
import struct
import zipfile
from typing import Any, Dict, List, Optional, Sequence, Tuple

import pandas as pd
import requests

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
RECORTES_DIR = ROOT_DIR / "etl_pam" / "recortes"
PUBLIC_GEO_DIR = ROOT_DIR / "public" / "geo"

UF_META = {
    "11": ("RO", "Rondônia"), "12": ("AC", "Acre"), "13": ("AM", "Amazonas"),
    "14": ("RR", "Roraima"), "15": ("PA", "Pará"), "16": ("AP", "Amapá"),
    "17": ("TO", "Tocantins"), "21": ("MA", "Maranhão"), "22": ("PI", "Piauí"),
    "23": ("CE", "Ceará"), "24": ("RN", "Rio Grande do Norte"), "25": ("PB", "Paraíba"),
    "26": ("PE", "Pernambuco"), "27": ("AL", "Alagoas"), "28": ("SE", "Sergipe"),
    "29": ("BA", "Bahia"), "31": ("MG", "Minas Gerais"), "32": ("ES", "Espírito Santo"),
    "33": ("RJ", "Rio de Janeiro"), "35": ("SP", "São Paulo"), "41": ("PR", "Paraná"),
    "42": ("SC", "Santa Catarina"), "43": ("RS", "Rio Grande do Sul"),
    "50": ("MS", "Mato Grosso do Sul"), "51": ("MT", "Mato Grosso"),
    "52": ("GO", "Goiás"), "53": ("DF", "Distrito Federal"),
}


# ---------------------------------------------------------------------------
# Pure-Python Shapefile (.shp + .dbf) reader & Douglas-Peucker simplifier
# ---------------------------------------------------------------------------

def read_dbf_bytes(data: bytes) -> List[Dict[str, str]]:
    num_rec, hdr_len, rec_len = struct.unpack("<IHH", data[4:12])
    fields: List[Tuple[str, int]] = []
    pos = 32
    while pos < len(data) and data[pos] != 0x0D:
        name = data[pos : pos + 11].split(b"\x00")[0].decode("latin1")
        flen = data[pos + 16]
        fields.append((name, flen))
        pos += 32

    rows: List[Dict[str, str]] = []
    offset = hdr_len
    for _ in range(num_rec):
        rec = data[offset : offset + rec_len]
        offset += rec_len
        if not rec or rec[0:1] == b"*":
            continue
        p = 1
        row: Dict[str, str] = {}
        for name, flen in fields:
            raw_field = rec[p : p + flen]
            try:
                val = raw_field.decode("utf-8").strip()
            except UnicodeDecodeError:
                val = raw_field.decode("latin1").strip()
            row[name] = val
            p += flen
        rows.append(row)
    return rows


def read_shp_polygons(data: bytes) -> List[List[List[Tuple[float, float]]]]:
    """Reads all Polygon/PolygonZ/PolygonM records as a list of rings per feature."""
    features_rings: List[List[List[Tuple[float, float]]]] = []
    pos = 100
    total_len = len(data)

    while pos + 8 <= total_len:
        _rec_num, content_len_words = struct.unpack(">II", data[pos : pos + 8])
        pos += 8
        rec_end = pos + content_len_words * 2
        shape_type = struct.unpack("<i", data[pos : pos + 4])[0]

        if shape_type in (5, 15, 25):  # Polygon, PolygonZ, PolygonM
            num_parts, num_points = struct.unpack("<II", data[pos + 36 : pos + 44])
            parts_offset = pos + 44
            parts = list(struct.unpack(f"<{num_parts}i", data[parts_offset : parts_offset + 4 * num_parts]))
            pts_offset = parts_offset + 4 * num_parts
            raw_coords = struct.unpack(f"<{num_points * 2}d", data[pts_offset : pts_offset + 16 * num_points])
            points = [(raw_coords[i], raw_coords[i + 1]) for i in range(0, len(raw_coords), 2)]

            rings: List[List[Tuple[float, float]]] = []
            for idx, start in enumerate(parts):
                end = parts[idx + 1] if idx + 1 < num_parts else num_points
                ring = points[start:end]
                if len(ring) >= 4:
                    rings.append(ring)
            features_rings.append(rings)
        else:
            features_rings.append([])

        pos = rec_end

    return features_rings


def _point_line_dist_sq(p: Tuple[float, float], a: Tuple[float, float], b: Tuple[float, float]) -> float:
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    if dx == 0.0 and dy == 0.0:
        return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    proj_x = a[0] + t * dx
    proj_y = a[1] + t * dy
    return (p[0] - proj_x) ** 2 + (p[1] - proj_y) ** 2


def douglas_peucker(points: Sequence[Tuple[float, float]], tol: float) -> List[Tuple[float, float]]:
    if len(points) <= 3 or tol <= 0:
        return list(points)
    tol_sq = tol * tol
    keep = [False] * len(points)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(points) - 1)]

    while stack:
        s, e = stack.pop()
        max_d = -1.0
        max_idx = -1
        a, b = points[s], points[e]
        for i in range(s + 1, e):
            d = _point_line_dist_sq(points[i], a, b)
            if d > max_d:
                max_d = d
                max_idx = i
        if max_d > tol_sq and max_idx != -1:
            keep[max_idx] = True
            stack.append((s, max_idx))
            stack.append((max_idx, e))

    return [p for p, k in zip(points, keep) if k]


def signed_ring_area(ring: Sequence[Tuple[float, float]]) -> float:
    """In standard lon/lat: negative area = clockwise (Shapefile exterior), positive = CCW (hole)."""
    area = 0.0
    n = len(ring)
    for i in range(n - 1):
        area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return area * 0.5


def ring_bbox(ring: Sequence[Tuple[float, float]]) -> Tuple[float, float, float, float]:
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)


def simplify_ring(ring: Sequence[Tuple[float, float]], tol: float, precision: int = 4) -> Optional[List[List[float]]]:
    if len(ring) < 4:
        return None
    # Split closed ring at farthest vertex from start so DP handles closed loops cleanly
    is_closed = ring[0] == ring[-1]
    pts = list(ring[:-1]) if is_closed else list(ring)
    if len(pts) < 3:
        return None

    # Skip tiny slivers/islands smaller than tolerance
    minx, miny, maxx, maxy = ring_bbox(pts)
    if (maxx - minx) < tol * 0.75 and (maxy - miny) < tol * 0.75:
        return None

    # Find farthest point from pts[0]
    p0 = pts[0]
    far_idx = max(range(1, len(pts)), key=lambda i: (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2)
    part1 = douglas_peucker(pts[: far_idx + 1], tol)
    part2 = douglas_peucker(pts[far_idx:] + [p0], tol)
    merged = part1[:-1] + part2

    rounded = [[round(x, precision), round(y, precision)] for x, y in merged]
    # Remove consecutive duplicate coordinates
    deduped: List[List[float]] = []
    for coord in rounded:
        if not deduped or deduped[-1] != coord:
            deduped.append(coord)
    if len(deduped) < 3:
        return None
    if deduped[0] != deduped[-1]:
        deduped.append(deduped[0])
    if len(deduped) < 4:
        return None
    return deduped


def rings_to_multipolygon(rings: List[List[Tuple[float, float]]], tol: float) -> Dict[str, Any]:
    """Converts Shapefile rings into simplified GeoJSON MultiPolygon (keeps clean exterior rings + major holes)."""
    exteriors: List[Tuple[Tuple[float, float, float, float], List[List[float]]]] = []
    holes: List[Tuple[Tuple[float, float, float, float], List[List[float]]]] = []

    for r in rings:
        area = signed_ring_area(r)
        simp = simplify_ring(r, tol)
        if not simp:
            continue
        bb = ring_bbox([(c[0], c[1]) for c in simp])
        if area <= 0:
            # Shapefile exterior ring is clockwise (area < 0) -> GeoJSON wants CCW
            exteriors.append((bb, list(reversed(simp))))
        else:
            # Hole (CCW in shapefile) -> GeoJSON wants CW
            holes.append((bb, list(reversed(simp))))

    # If shapefile had inverted winding (all positive), treat largest as exteriors
    if not exteriors and holes:
        exteriors = [(bb, list(reversed(r))) for bb, r in holes]
        holes = []

    polygons: List[List[List[List[float]]]] = [[ext] for _, ext in exteriors]

    # Attach each hole to the smallest exterior bbox that contains its bbox
    for h_bb, h_ring in holes:
        best_idx = -1
        best_area = float("inf")
        for idx, (e_bb, _) in enumerate(exteriors):
            if e_bb[0] <= h_bb[0] and e_bb[1] <= h_bb[1] and e_bb[2] >= h_bb[2] and e_bb[3] >= h_bb[3]:
                bb_area = (e_bb[2] - e_bb[0]) * (e_bb[3] - e_bb[1])
                if bb_area < best_area:
                    best_area = bb_area
                    best_idx = idx
        if best_idx >= 0:
            polygons[best_idx].append(h_ring)

    return {
        "type": "MultiPolygon",
        "coordinates": polygons,
    }


def convert_zip_shapefile(
    zip_path: pathlib.Path,
    out_path: pathlib.Path,
    recorte_id: str,
    recorte_nome: str,
    filter_fn=None,
    tolerance: float = 0.006,
) -> int:
    with zipfile.ZipFile(zip_path) as z:
        shp_name = next(n for n in z.namelist() if n.lower().endswith(".shp"))
        dbf_name = next(n for n in z.namelist() if n.lower().endswith(".dbf"))
        rings_list = read_shp_polygons(z.read(shp_name))
        attrs_list = read_dbf_bytes(z.read(dbf_name))

    features: List[Dict[str, Any]] = []
    for idx, rings in enumerate(rings_list):
        attrs = attrs_list[idx] if idx < len(attrs_list) else {}
        if filter_fn and not filter_fn(attrs):
            continue
        geom = rings_to_multipolygon(rings, tolerance)
        if not geom["coordinates"]:
            continue
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "recorte": recorte_id,
                    "nome": recorte_nome,
                    **attrs,
                },
                "geometry": geom,
            }
        )

    fc = {"type": "FeatureCollection", "features": features}
    text = json.dumps(fc, ensure_ascii=False, separators=(",", ":"))
    out_path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


# ---------------------------------------------------------------------------
# Excel list -> clean recortes_municipios.csv + Sudene code set
# ---------------------------------------------------------------------------

def is_sim(val: object) -> bool:
    s = str(val or "").strip().lower()
    return s in {"sim", "s", "1", "true", "yes", "x"}


def export_recortes_csv() -> Tuple[pathlib.Path, set]:
    xl_path = RECORTES_DIR / "lista_municipios_area_de_interesse.xlsx"
    df = pd.read_excel(xl_path)

    col_code = df.columns[0]
    col_muni = df.columns[1]
    col_uf = df.columns[2]
    col_sudene = next(c for c in df.columns if "sudene" in str(c).lower())
    col_semi = next(c for c in df.columns if "semi" in str(c).lower())
    col_ne = next(c for c in df.columns if "nordeste" in str(c).lower())
    col_caat = next(c for c in df.columns if "caatinga" in str(c).lower())

    out_df = pd.DataFrame(
        {
            "codigo_ibge": df[col_code].astype(str).str.replace(r"\D", "", regex=True).str.zfill(7),
            "municipio": df[col_muni]
                .astype(str)
                .str.replace(r"\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$", "", regex=True)
                .str.strip(),
            "uf": df[col_uf].astype(str).str.strip().str.upper(),
            "is_sudene": df[col_sudene].apply(is_sim),
            "is_semiarido": df[col_semi].apply(is_sim),
            "is_nordeste": df[col_ne].apply(is_sim),
            "is_caatinga": df[col_caat].apply(is_sim),
        }
    )
    out_df = out_df[out_df["codigo_ibge"].str.len() == 7].drop_duplicates(subset=["codigo_ibge"])

    csv_path = RECORTES_DIR / "recortes_municipios.csv"
    out_df.to_csv(csv_path, sep=";", index=False, encoding="utf-8-sig")

    sudene_codes = set(out_df[out_df["is_sudene"]]["codigo_ibge"].tolist())
    print(
        f"[Recortes CSV] {csv_path.name}: {len(out_df)} municípios | "
        f"Sudene={out_df['is_sudene'].sum()} | Semiárido={out_df['is_semiarido'].sum()} | "
        f"Nordeste={out_df['is_nordeste'].sum()} | Caatinga={out_df['is_caatinga'].sum()}"
    )
    return csv_path, sudene_codes


# ---------------------------------------------------------------------------
# Download & cache lightweight IBGE base meshes locally in public/geo/
# ---------------------------------------------------------------------------

def round_geojson_coords(obj: Any, precision: int = 4) -> Any:
    if isinstance(obj, list):
        if len(obj) == 2 and isinstance(obj[0], (int, float)) and isinstance(obj[1], (int, float)):
            return [round(obj[0], precision), round(obj[1], precision)]
        return [round_geojson_coords(x, precision) for x in obj]
    return obj


def build_local_ibge_meshes(sudene_codes: set) -> None:
    session = requests.Session()
    session.headers.update({"User-Agent": "SUDENE-DataNordeste-GeoPrep/1.0"})

    # 1. Brasil UFs + Nordeste UFs
    print("[IBGE -> Local] Baixando malha estadual do Brasil (qualidade mínima)...")
    br_url = "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF"
    br_raw = session.get(br_url, timeout=45).json()

    br_features = []
    ne_features = []
    for f in br_raw.get("features", []):
        cod = str(f.get("properties", {}).get("codarea", "")).strip()
        uf, name = UF_META.get(cod, (cod, cod))
        clean_f = {
            "type": "Feature",
            "properties": {"codarea": cod, "uf": uf, "name": name},
            "geometry": {
                "type": f["geometry"]["type"],
                "coordinates": round_geojson_coords(f["geometry"]["coordinates"], 4),
            },
        }
        br_features.append(clean_f)
        if cod.startswith("2"):
            ne_features.append(clean_f)

    br_path = PUBLIC_GEO_DIR / "brasil_ufs.geojson"
    ne_path = PUBLIC_GEO_DIR / "nordeste_ufs.geojson"
    br_text = json.dumps({"type": "FeatureCollection", "features": br_features}, ensure_ascii=False, separators=(",", ":"))
    ne_text = json.dumps({"type": "FeatureCollection", "features": ne_features}, ensure_ascii=False, separators=(",", ":"))
    br_path.write_text(br_text, encoding="utf-8")
    ne_path.write_text(ne_text, encoding="utf-8")
    print(f"  -> {br_path.name}: {len(br_features)} UFs ({len(br_text.encode()) / 1024:.1f} KB)")
    print(f"  -> {ne_path.name}: {len(ne_features)} UFs ({len(ne_text.encode()) / 1024:.1f} KB)")

    # 2. Todos os 2.074 municípios da Área de Atuação da SUDENE (NE + MG + ES)
    print("[IBGE -> Local] Baixando municípios do Nordeste + MG + ES e filtrando para a Área da SUDENE...")
    muni_urls = [
        "https://servicodados.ibge.gov.br/api/v3/malhas/regioes/2?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio",
        "https://servicodados.ibge.gov.br/api/v3/malhas/estados/31?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio",
        "https://servicodados.ibge.gov.br/api/v3/malhas/estados/32?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio",
    ]
    muni_features = []
    seen = set()
    for url in muni_urls:
        raw = session.get(url, timeout=60).json()
        for f in raw.get("features", []):
            cod = str(f.get("properties", {}).get("codarea", "")).strip().zfill(7)
            if cod in seen:
                continue
            # Keep every NE municipality plus every MG/ES municipality inside SUDENE
            if cod.startswith("2") or cod in sudene_codes:
                seen.add(cod)
                muni_features.append(
                    {
                        "type": "Feature",
                        "properties": {"codarea": cod},
                        "geometry": {
                            "type": f["geometry"]["type"],
                            "coordinates": round_geojson_coords(f["geometry"]["coordinates"], 4),
                        },
                    }
                )

    muni_path = PUBLIC_GEO_DIR / "municipios_sudene.geojson"
    muni_text = json.dumps({"type": "FeatureCollection", "features": muni_features}, ensure_ascii=False, separators=(",", ":"))
    muni_path.write_text(muni_text, encoding="utf-8")
    print(f"  -> {muni_path.name}: {len(muni_features)} municípios ({len(muni_text.encode()) / 1024:.1f} KB)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepara malhas locais GeoJSON e recortes da SUDENE.")
    parser.add_argument(
        "--apenas-limites",
        action="store_true",
        help="Regera apenas os 3 contornos (.zip -> GeoJSON) e o CSV de recortes, sem acessar a internet.",
    )
    parser.add_argument(
        "--tolerancia",
        type=float,
        default=0.006,
        help="Tolerância de simplificação Douglas-Peucker em graus (padrão: 0.006 ~ 650m).",
    )
    args = parser.parse_args()

    PUBLIC_GEO_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Lista de municípios -> recortes_municipios.csv
    _, sudene_codes = export_recortes_csv()

    # 2. Limite Área de Atuação da SUDENE (filtra somente cd_sudene == '1')
    sz_aas = convert_zip_shapefile(
        RECORTES_DIR / "Limite_AAS.zip",
        PUBLIC_GEO_DIR / "limite_sudene.geojson",
        recorte_id="sudene",
        recorte_nome="Área de Atuação da SUDENE",
        filter_fn=lambda a: str(a.get("cd_sudene", "")).strip() == "1",
        tolerance=args.tolerancia,
    )
    print(f"[Shape -> GeoJSON] limite_sudene.geojson    : {sz_aas / 1024:.1f} KB")

    # 3. Limite Semiárido 2021
    sz_semi = convert_zip_shapefile(
        RECORTES_DIR / "LIM_Semiarido_Contorno_2021.zip",
        PUBLIC_GEO_DIR / "limite_semiarido.geojson",
        recorte_id="semiarido",
        recorte_nome="Semiárido",
        tolerance=args.tolerancia,
    )
    print(f"[Shape -> GeoJSON] limite_semiarido.geojson : {sz_semi / 1024:.1f} KB")

    # 4. Limite Bioma Caatinga
    sz_caat = convert_zip_shapefile(
        RECORTES_DIR / "Limite_Caatinga.zip",
        PUBLIC_GEO_DIR / "limite_caatinga.geojson",
        recorte_id="caatinga",
        recorte_nome="Bioma Caatinga",
        tolerance=args.tolerancia,
    )
    print(f"[Shape -> GeoJSON] limite_caatinga.geojson  : {sz_caat / 1024:.1f} KB")

    # 5. Malhas estaduais e municipais locais (Brasil UFs, Nordeste UFs, 2.074 municípios SUDENE)
    if not args.apenas_limites:
        build_local_ibge_meshes(sudene_codes)

    print("\nConcluído! Todas as malhas leves foram gravadas em public/geo/.")


if __name__ == "__main__":
    main()
