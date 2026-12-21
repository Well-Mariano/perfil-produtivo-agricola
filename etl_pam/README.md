# ETL Automático da PAM (IBGE / SIDRA)

Este módulo substitui o download manual de múltiplos CSVs/notebooks por **um único script Python** que consulta a API oficial do SIDRA respeitando o limite de 50.000 células por requisição (fatiamento automático por `tabela × ano × produto`).

## Como executar

Na raiz do projeto (`c:\Users\Well\Desktop\projetos\perfil_produtivo_agricola`):

### 1. Extração completa (2014 a 2025, todas as culturas temporárias e permanentes)
```powershell
python etl_pam/extrair_pam_sidra.py --inicio 2014 --fim 2025
```

### 2. Extração rápida de apenas 1 ano (ex.: conferir só 2025 primeiro)
```powershell
python etl_pam/extrair_pam_sidra.py --inicio 2025 --fim 2025
```

## Arquivos gerados em `etl_pam/saida/` (prontos para abrir no Excel)
1. `pam_municipal_consolidada_<inicio>_<fim>.csv` — todas as 5 variáveis da PAM em colunas (`area_plantada_ou_destinada_ha`, `area_colhida_ha`, `quantidade_produzida`, `rendimento_medio_kg_ha`, `valor_producao_mil_reais`), apenas municípios com valores válidos.
2. `ranking_nordeste_<ano>.csv` — todas as culturas permanentes e temporárias ordenadas pela **participação (%) do Nordeste na quantidade produzida** no ano mais recente.
3. `ranking_nordeste_top10_<ano>.csv` — recorte direto das Top 10 Permanentes e Top 10 Temporárias.
4. `resumo_estadual_nordeste_<inicio>_<fim>.csv` — totais por estado do Nordeste para conferência rápida do mapa estadual.

## Cache incremental
Cada bloco `(tabela, ano, produto)` baixado fica salvo em `etl_pam/cache/`. Se a internet oscilar ou você interromper o script, basta rodar o mesmo comando novamente que ele continua exatamente de onde parou.
