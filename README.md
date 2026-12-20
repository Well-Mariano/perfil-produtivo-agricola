# Perfil Produtivo Agrícola — Data Nordeste (SUDENE)

Aplicação web interativa com **ArcGIS Maps SDK for JavaScript** (`@arcgis/core`), **100% independente de hospedagem de dados no ArcGIS Online**, com **Editor Visual (*Page Builder*)** completo para Página Inicial e Painel das Culturas (todas as 3 abas), **cor automática por cultura** e integração pronta com **PostgreSQL + Excel**.

## Como Executar

```bash
npm install
npm run dev
```

## Fluxo de Dados com Excel + PostgreSQL

### 1. Planilha Modelo
Gere (ou consulte) a planilha modelo pronta com as abas `Culturas`, `Municipios`, `PAM_Municipal` e `PAM_Estadual_Extra`:
```bash
npm run db:template
```
Arquivo gerado em: `database/modelo_pam_sudene.xlsx`.

### 2. Configurar PostgreSQL
1. Copie `.env.example` para `.env` e informe sua `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://postgres:sua_senha@localhost:5432/perfil_produtivo_agricola
   ```
2. Crie o banco `perfil_produtivo_agricola` no PostgreSQL (o schema `database/schema.sql` é aplicado automaticamente na primeira importação ou ao iniciar o servidor).

### 3. Importar a planilha Excel para o PostgreSQL
```bash
npm run db:import -- ./database/modelo_pam_sudene.xlsx
```
*(Pode rodar novamente sempre que atualizar os números ou adicionar um ano novo como 2025 — faz `UPSERT` sem duplicar dados.)*

### 4. Publicar no Data Nordeste (os 2 cenários cobertos!)

#### Cenário A — Se o Data Nordeste suportar API conectada ao PostgreSQL
1. No `.env`, ative `VITE_API_URL=http://localhost:4001` (ou a URL de produção da API).
2. Suba a API:
   ```bash
   npm run server
   ```
3. O site passa a ler os dados da PAM direto do PostgreSQL e salvar todas as edições do Modo Editor no banco automaticamente.

#### Cenário B — Se o Data Nordeste hospedar apenas arquivos estáticos (HTML/JS/JSON)
1. Gere o JSON estático direto do PostgreSQL:
   ```bash
   npm run db:export
   ```
   *(Ou gere direto da planilha Excel sem passar pelo banco: `npm run data:from-excel -- ./sua_planilha.xlsx`)*
2. O arquivo `public/data/conteudo.json` será gerado pronto para publicação com `npm run build`.
