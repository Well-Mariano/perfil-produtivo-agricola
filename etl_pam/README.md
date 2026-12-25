# ETL Automático da PAM (IBGE / SIDRA) — Manual Operacional

Este módulo substitui o download manual de múltiplos CSVs/notebooks por **um único script Python** ([extrair_pam_sidra.py](./extrair_pam_sidra.py)) que consulta a API oficial do SIDRA respeitando o limite de 50.000 células por requisição (fatiamento automático por `tabela × ano × produto`).

> **Segurança:** este script **apenas baixa dados da API do IBGE e gera arquivos CSV em `etl_pam/saida/`**. Ele **não altera** o banco PostgreSQL, nem modifica fotos, textos, cores ou layouts do portal.

---

## Regras oficiais aplicadas automaticamente

1. **Tabelas consultadas:** `1612` (Lavouras Temporárias) e `1613` (Lavouras Permanentes).
2. **Café sem duplicidade:** mantém apenas `Café (em grão) Total` (`2723`) e ignora as subcategorias `Arábica` (`31619`) e `Canephora` (`31620`).
3. **Unidades especiais do IBGE:** `Abacaxi` (`2688`) e `Coco-da-baía` (`2727`) saem explicitamente como **`Mil frutos`** e **`Frutos/ha`**; as demais culturas saem em **`Toneladas`** e **`kg/ha`**.
4. **Rendimento agregado (sem somar):** para Brasil, Nordeste, Estados e recortes territoriais, aplica a fórmula oficial do IBGE **`ROUND((producao * 1000) / area_colhida_ha, 0)`** (arredondado para inteiro sem casas decimais, batendo exatamente com o SIDRA).
5. **Padrão Excel PT-BR:** todos os CSVs são exportados com `sep=";"`, `decimal=","` e `encoding="utf-8-sig"`.
6. **Limpeza automática:** municípios sem produção (`-`, `..`, `...`, `X` ou `0`) são descartados.

---

## Parâmetros (`argparse`) disponíveis

| Parâmetro | Padrão | O que faz |
| :--- | :--- | :--- |
| `--inicio` | `2014` | Primeiro ano da série a baixar/consolidar. |
| `--fim` | `2025` | Último ano da série (também define o ano usado para gerar o Ranking do Nordeste). |
| `--tabelas` | `1612,1613` | Tabelas SIDRA separadas por vírgula (`1612` Temporárias, `1613` Permanentes). |
| `--workers` | `4` | Requisições simultâneas à API do IBGE (reduza para `2` se a API estiver lenta). |
| `--limite-produtos` | `0` | Limita quantas culturas por tabela baixar (`0` = todas; use ex. `3` apenas para testes rápidos). |
| `--forcar` | *(desligado)* | Ignora o cache local (`etl_pam/cache/`) e baixa novamente todos os anos entre `--inicio` e `--fim`. |

---

## Como executar (rotina padrão)

Execute os comandos a partir da raiz do projeto (`c:\Users\Well\Desktop\projetos\perfil_produtivo_agricola`).

### 1. Extração completa inicial (2014 a 2025)
```powershell
python etl_pam/extrair_pam_sidra.py --inicio 2014 --fim 2025
```
* Na primeira vez leva ~8 a 10 minutos (~12 anos × 70 culturas).
* Cada bloco `(tabela, ano, produto)` fica salvo em `etl_pam/cache/`. Se a internet oscilar ou o script for interrompido (`Ctrl+C`), basta rodar o mesmo comando novamente que ele retoma exatamente de onde parou.

### 2. Extração rápida de 1 ano ou teste
```powershell
# Apenas 2025 completo
python etl_pam/extrair_pam_sidra.py --inicio 2025 --fim 2025

# Teste rápido (3 culturas de cada tabela em 2025)
python etl_pam/extrair_pam_sidra.py --inicio 2025 --fim 2025 --limite-produtos 3
```

### 3. Rotina anual quando sair um ano novo (ex.: PAM 2026)
Quando o IBGE publica um ano novo, normalmente também publica revisões do ano anterior. Para atualizar com segurança **sem rebaixar 2014–2024**:

```powershell
# Passo A: rebaixa apenas o ano revisado pelo IBGE (ex.: 2025; se 2024 também foi revisado, use --inicio 2024)
python etl_pam/extrair_pam_sidra.py --inicio 2025 --fim 2025 --forcar

# Passo B: baixa apenas 2026, reaproveita 2014–2025 do cache e gera os novos CSVs consolidados
python etl_pam/extrair_pam_sidra.py --inicio 2014 --fim 2026
```

---

## Arquivos gerados em `etl_pam/saida/`

1. **`pam_municipal_consolidada_<inicio>_<fim>.csv`** — base municipal completa com todas as 5 variáveis em colunas (`area_plantada_ou_destinada_ha`, `area_colhida_ha`, `quantidade_produzida`, `rendimento_medio`, `valor_producao_mil_reais`) + `unidade_quantidade` e `unidade_rendimento`.
2. **`ranking_nordeste_<ano>.csv`** — todas as culturas permanentes e temporárias ordenadas pela **participação (%) do Nordeste na quantidade produzida** no ano mais recente.
3. **`ranking_nordeste_top10_<ano>.csv`** — recorte direto das Top 10 Permanentes e Top 10 Temporárias.
4. **`resumo_estadual_nordeste_<inicio>_<fim>.csv`** — totais anuais por estado do Nordeste (com rendimento truncado) para conferência do mapa estadual.

---

## Próximos passos depois de gerar os CSVs (até publicar no portal)

### Passo 1 — Conferência manual dos dados
* Abra `ranking_nordeste_top10_<ano>.csv` e `resumo_estadual_nordeste_<inicio>_<fim>.csv` no Excel.
* Verifique se alguma cultura nova entrou ou saiu do Top 10 (ex.: em 2025 entraram Graviola, Acerola, Inhame, Milho verde e Pimentão) e confira as unidades (`Toneladas` vs. `Mil frutos`).

### Passo 2 — Validar ou atualizar os recortes territoriais (Sudene, Semiárido, Caatinga e Nordeste)
* **Modo visual (recomendado — sem terminal):**
  1. Com `npm run server` e `npm run dev` ativos, abra o **Gerenciador (`/editor/dados`)** e clique na aba **Mapas e Recortes (Shapefiles)**.
  2. Arraste ou envie o novo shapefile (`.zip` ou `.geojson`) no card correspondente (**SUDENE**, **Semiárido** ou **Caatinga**) e/ou a nova planilha `lista_municipios_area_de_interesse.xlsx` (`.xlsx` ou `.csv`).
  3. O sistema valida as coordenadas (SIRGAS 2000 / WGS 84), converte para GeoJSON leve em `public/geo/`, atualiza o PostgreSQL (`municipios`) e exibe a prévia do contorno imediatamente.
* **Modo terminal (alternativa via linha de comando):**
  * Os shapefiles oficiais (`.zip`) e a planilha `lista_municipios_area_de_interesse.xlsx` ficam em **`etl_pam/recortes/`**.
  * Substitua o arquivo em `etl_pam/recortes/` e rode:
    ```powershell
    # 1. Converte os shapefiles .zip para GeoJSONs leves em public/geo/ e regenera recortes_municipios.csv (offline)
    python etl_pam/preparar_malhas_e_recortes.py --apenas-limites

    # 2. Atualiza somente a tabela municipios + views no PostgreSQL em < 1s (sem reimportar a PAM!)
    npm run db:recortes
    ```
  As views do PostgreSQL (`vw_pam_recortes`) recalculam automaticamente toda a série histórica para todos os anos.

### Passo 3 — Carregar os dados validados no PostgreSQL (ou gerar pacote estático)
* **Se o portal usa PostgreSQL (modo dinâmico):**
  1. Configure a URL do banco no arquivo `.env` (copiando de `.env.example`).
  2. Rode primeiro em **modo simulação (`--dry-run`)** para validar o CSV sem alterar o banco:
     ```powershell
     npm run db:import-csv -- --dry-run
     ```
  3. Faça a carga real direta do CSV consolidado em lotes rápidos (`UPSERT` em transação atômica — os dados antigos nunca são apagados e textos/fotos/cores/layouts cadastrados no portal permanecem intactos):
     ```powershell
     # Carga inicial completa (pega automaticamente o CSV mais recente em etl_pam/saida/)
     npm run db:import-csv

     # Opcional: na 1ª carga, já cadastrar em "culturas" os cards do Top 10 ainda ausentes
     npm run db:import-csv -- --seed-top10

     # Opcional: quando sair 2026, importar apenas os anos revisado + novo
     npm run db:import-csv -- --only-years 2025,2026

     # Opcional: aplicar tabela de recortes Sudene / Semiárido / Caatinga junto com a carga
     npm run db:import-csv -- --recortes ./etl_pam/recortes/recortes_municipios.csv
     ```
  4. As views `vw_pam_estadual` e `vw_pam_recortes` calculam automaticamente os agregados e rendimentos truncados.
* **Se o portal usa hospedagem estática (`public/data/conteudo.json`):**
  * Exporte o JSON atualizado a partir do PostgreSQL (`npm run db:export`) ou gere diretamente da planilha (`npm run data:from-excel -- ./caminho/planilha.xlsx`).

### Passo 4 — Ajustar o Top 10 no Gerenciador de Culturas (`/editor/dados`)
* Se houve mudança de posições no ranking, ajuste o número do ranking ou use as setas `↑ / ↓`: os cards da Página Inicial se reordenam automaticamente.
* Se entrou alguma **cultura nova no Top 10**:
  1. Clique em **Nova** e selecione o `id_cultura` correspondente (ex.: `graviola`, `acerola`, `inhame`).
  2. Cadastre a foto, cor principal (que gera a paleta de 5 tons do mapa automaticamente), nome científico, mini texto do hover e ficha técnica.
  3. Se a cultura ainda não tiver série histórica anterior, desmarque **Habilitar aba Comparativo** e confira a explicação exibida aos usuários.

### Passo 5 — Revisão visual e publicação no Data Nordeste (DATANE)
* **Na máquina da SUDENE (modo edição com PostgreSQL):**
  ```powershell
  # Terminal 1 (API conectada ao PostgreSQL)
  npm run server

  # Terminal 2 (Portal com Editor Visual + Gerenciador)
  npm run dev
  ```
  Faça todos os ajustes de texto, layout, ranking, fotos e culturas e clique em **Publish / Salvar**.
* **Gerar a versão pública somente-leitura para o DATANE (sem botões nem rotas `/editor/*`):**
  ```powershell
  npm run build:publico
  ```
  * Esse comando exporta automaticamente os dados do PostgreSQL para `public/data/` no formato rápido (`site.json` + `culturas/<id>.json`), remove todos os botões e rotas de edição (`VITE_READONLY=true`) e gera a pasta **`dist/`**.
* **Envio para a equipe de TI do DATANE:**
  * **1ª publicação (ou após mudança de código):** envie a pasta **`dist/`** inteira.
  * **Atualizações futuras só de dados, textos, fotos, cores ou ranking:** rode **`npm run db:export`** (ou `npm run build:publico`) e envie **somente a pasta `data/`** (`public/data/` ou `dist/data/`). Se também alterou algum shapefile ou malha, envie junto a pasta **`geo/`** (`public/geo/` ou `dist/geo/`).
