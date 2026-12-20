import type { NortheastUf, StateSummaryInfo } from '../types/pam';

export const NORTHEAST_STATES: StateSummaryInfo[] = [
  { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', center: [-45.27, -5.42], color: '#A9DFBF' },
  { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', center: [-42.82, -7.71], color: '#A9CCE3' },
  { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', center: [-39.32, -5.2], color: '#F9E79F' },
  { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', center: [-36.59, -5.81], color: '#ABEBC6' },
  { uf: 'PB', ufName: 'Paraíba', ibgeCode: '25', center: [-36.72, -7.12], color: '#D7BDE2' },
  { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', center: [-37.86, -8.38], color: '#FAD7A0' },
  { uf: 'AL', ufName: 'Alagoas', ibgeCode: '27', center: [-36.69, -9.57], color: '#F5B7B1' },
  { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', center: [-37.38, -10.57], color: '#AED6F1' },
  { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', center: [-41.71, -12.57], color: '#F5CBA7' },
];

export const IBGE_UF_MAP: Record<string, { uf: string; name: string }> = {
  '11': { uf: 'RO', name: 'Rondônia' },
  '12': { uf: 'AC', name: 'Acre' },
  '13': { uf: 'AM', name: 'Amazonas' },
  '14': { uf: 'RR', name: 'Roraima' },
  '15': { uf: 'PA', name: 'Pará' },
  '16': { uf: 'AP', name: 'Amapá' },
  '17': { uf: 'TO', name: 'Tocantins' },
  '21': { uf: 'MA', name: 'Maranhão' },
  '22': { uf: 'PI', name: 'Piauí' },
  '23': { uf: 'CE', name: 'Ceará' },
  '24': { uf: 'RN', name: 'Rio Grande do Norte' },
  '25': { uf: 'PB', name: 'Paraíba' },
  '26': { uf: 'PE', name: 'Pernambuco' },
  '27': { uf: 'AL', name: 'Alagoas' },
  '28': { uf: 'SE', name: 'Sergipe' },
  '29': { uf: 'BA', name: 'Bahia' },
  '31': { uf: 'MG', name: 'Minas Gerais' },
  '32': { uf: 'ES', name: 'Espírito Santo' },
  '33': { uf: 'RJ', name: 'Rio de Janeiro' },
  '35': { uf: 'SP', name: 'São Paulo' },
  '41': { uf: 'PR', name: 'Paraná' },
  '42': { uf: 'SC', name: 'Santa Catarina' },
  '43': { uf: 'RS', name: 'Rio Grande do Sul' },
  '50': { uf: 'MS', name: 'Mato Grosso do Sul' },
  '51': { uf: 'MT', name: 'Mato Grosso' },
  '52': { uf: 'GO', name: 'Goiás' },
  '53': { uf: 'DF', name: 'Distrito Federal' },
};

export const NORTHEAST_UF_SET = new Set<NortheastUf>([
  'MA',
  'PI',
  'CE',
  'RN',
  'PB',
  'PE',
  'AL',
  'SE',
  'BA',
]);

// Simplified fallback polygons for Northeast states (used only if IBGE API is unreachable/offline)
export const FALLBACK_NE_GEOJSON: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { codarea: '21', uf: 'MA', name: 'Maranhão' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-48.5, -1.2], [-42.0, -2.5], [-43.0, -7.0], [-46.2, -10.2], [-48.2, -6.0], [-48.5, -1.2]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '22', uf: 'PI', name: 'Piauí' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-42.0, -2.8], [-40.6, -4.5], [-40.7, -8.5], [-44.5, -10.9], [-46.0, -9.8], [-43.0, -7.0], [-42.0, -2.8]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '23', uf: 'CE', name: 'Ceará' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-41.2, -2.8], [-37.3, -4.5], [-38.3, -7.8], [-40.7, -7.5], [-41.2, -2.8]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '24', uf: 'RN', name: 'Rio Grande do Norte' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-37.3, -4.8], [-35.0, -5.2], [-35.0, -6.5], [-38.3, -6.8], [-37.3, -4.8]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '25', uf: 'PB', name: 'Paraíba' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-38.5, -6.5], [-34.8, -6.5], [-34.8, -7.6], [-38.5, -7.8], [-38.5, -6.5]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '26', uf: 'PE', name: 'Pernambuco' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-41.0, -7.6], [-34.8, -7.6], [-35.1, -9.0], [-40.8, -9.5], [-41.0, -7.6]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '27', uf: 'AL', name: 'Alagoas' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-38.2, -9.0], [-35.2, -8.9], [-36.3, -10.4], [-38.2, -9.8], [-38.2, -9.0]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '28', uf: 'SE', name: 'Sergipe' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-38.1, -9.8], [-36.4, -10.4], [-37.4, -11.5], [-38.1, -11.0], [-38.1, -9.8]]],
      },
    },
    {
      type: 'Feature',
      properties: { codarea: '29', uf: 'BA', name: 'Bahia' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[-46.2, -10.2], [-40.8, -9.0], [-38.0, -9.5], [-37.5, -11.5], [-39.0, -18.3], [-45.5, -15.5], [-46.2, -10.2]]],
      },
    },
  ],
};
