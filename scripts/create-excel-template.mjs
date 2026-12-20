import path from 'node:path';
import fs from 'node:fs';
import XLSX from 'xlsx';
import { ROOT_DIR } from './loadEnv.mjs';

const outPath = path.join(ROOT_DIR, 'database', 'modelo_pam_sudene.xlsx');
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const culturasSheet = [
  {
    id: 'agave-sisal',
    nome: 'Agave (Sisal)',
    categoria: 'permanente',
    ranking: 1,
    cor_hex: '#9A8C38',
    imagem_url: 'https://images.unsplash.com/photo-1509423350716-97f9360b4e09?auto=format&fit=crop&w=900&q=80',
    texto_hover: 'O Nordeste detém **100% da produção nacional** de agave para sisal, cultura que ocupa o **primeiro lugar** entre as lavouras permanentes.',
    nome_cientifico: 'Agave sisalana Perrine ex Engelm.',
    caracteristicas: 'Planta originária do México, adaptou-se bem ao semiárido nordestino, sendo fonte de fibras naturais destinadas à indústria de cordas e compósitos.',
  },
  {
    id: 'castanha-de-caju',
    nome: 'Castanha de Caju',
    categoria: 'permanente',
    ranking: 2,
    cor_hex: '#C25934',
    imagem_url: 'https://images.unsplash.com/photo-1628773822503-930a7eaecf80?auto=format&fit=crop&w=900&q=80',
    texto_hover: 'O Nordeste responde por **99,1% da produção nacional** de castanha de caju, com destaque no **Ceará, Piauí e Rio Grande do Norte**.',
    nome_cientifico: 'Anacardium occidentale L.',
    caracteristicas: 'Nativa do litoral nordestino, a cajucultura é uma das principais atividades geradoras de renda rural no semiárido.',
  },
  {
    id: 'soja',
    nome: 'Soja',
    categoria: 'temporaria',
    ranking: 1,
    cor_hex: '#A16207',
    imagem_url: 'https://images.unsplash.com/photo-1599420186946-7b6fb4e297f0?auto=format&fit=crop&w=900&q=80',
    texto_hover: 'Motor do **MATOPIBA**, a soja lidera o valor da produção agrícola na **Bahia, Maranhão e Piauí**.',
    nome_cientifico: 'Glycine max (L.) Merr.',
    caracteristicas: 'Principal commodity de grãos da fronteira agrícola do MATOPIBA.',
  },
];

const municipiosSheet = [
  { codigo_ibge: '2906006', nome: 'Campo Formoso', uf: 'BA', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Sim', is_caatinga: 'Sim', lat: -10.507, lng: -40.321 },
  { codigo_ibge: '2902104', nome: 'Araci', uf: 'BA', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Sim', is_caatinga: 'Sim', lat: -11.333, lng: -38.966 },
  { codigo_ibge: '2908408', nome: 'Conceição do Coité', uf: 'BA', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Sim', is_caatinga: 'Sim', lat: -11.564, lng: -39.282 },
  { codigo_ibge: '2506004', nome: 'Esperança', uf: 'PB', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Sim', is_caatinga: 'Sim', lat: -7.022, lng: -35.859 },
  { codigo_ibge: '2302206', nome: 'Beberibe', uf: 'CE', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Não', is_caatinga: 'Sim', lat: -4.179, lng: -38.131 },
  { codigo_ibge: '2928901', nome: 'São Desidério', uf: 'BA', is_nordeste: 'Sim', is_sudene: 'Sim', is_semiarido: 'Não', is_caatinga: 'Não', lat: -12.362, lng: -44.974 },
];

const pamMunicipalSheet = [
  { cultura_id: 'agave-sisal', codigo_ibge: '2906006', ano: 2023, producao_t: 22100, valor_mil_reais: 82500, area_plantada_ha: 21000, area_colhida_ha: 20100, rendimento_kg_ha: 1100 },
  { cultura_id: 'agave-sisal', codigo_ibge: '2906006', ano: 2024, producao_t: 23128, valor_mil_reais: 86500, area_plantada_ha: 21500, area_colhida_ha: 20650, rendimento_kg_ha: 1120 },
  { cultura_id: 'agave-sisal', codigo_ibge: '2902104', ano: 2024, producao_t: 10730, valor_mil_reais: 40100, area_plantada_ha: 11500, area_colhida_ha: 11177, rendimento_kg_ha: 960 },
  { cultura_id: 'agave-sisal', codigo_ibge: '2908408', ano: 2024, producao_t: 10680, valor_mil_reais: 39900, area_plantada_ha: 11200, area_colhida_ha: 10898, rendimento_kg_ha: 980 },
  { cultura_id: 'agave-sisal', codigo_ibge: '2506004', ano: 2024, producao_t: 1650, valor_mil_reais: 6200, area_plantada_ha: 1150, area_colhida_ha: 1100, rendimento_kg_ha: 1500 },
  { cultura_id: 'castanha-de-caju', codigo_ibge: '2302206', ano: 2024, producao_t: 12400, valor_mil_reais: 59800, area_plantada_ha: 31000, area_colhida_ha: 30244, rendimento_kg_ha: 410 },
  { cultura_id: 'soja', codigo_ibge: '2928901', ano: 2024, producao_t: 2320000, valor_mil_reais: 4408000, area_plantada_ha: 580000, area_colhida_ha: 572840, rendimento_kg_ha: 4050 },
];

const pamEstadualExtraSheet = [
  { cultura_id: 'soja', uf: 'MT', ano: 2024, producao_t: 39400000, valor_mil_reais: 74800000, area_plantada_ha: 12200000, area_colhida_ha: 12123077, rendimento_kg_ha: 3250 },
  { cultura_id: 'soja', uf: 'PR', ano: 2024, producao_t: 18900000, valor_mil_reais: 35900000, area_plantada_ha: 5800000, area_colhida_ha: 5762195, rendimento_kg_ha: 3280 },
];

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(culturasSheet), 'Culturas');
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(municipiosSheet), 'Municipios');
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pamMunicipalSheet), 'PAM_Municipal');
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pamEstadualExtraSheet), 'PAM_Estadual_Extra');

XLSX.writeFile(wb, outPath);
console.log(`Planilha modelo criada com sucesso em: ${outPath}`);
