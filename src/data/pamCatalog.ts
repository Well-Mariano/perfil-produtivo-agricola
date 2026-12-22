import type { CropCategory, CropQuantityUnit, CropYieldUnit } from '../types/pam';

export interface PamCatalogItem {
  id: string;
  name: string;
  category: CropCategory;
  sidraCode: string;
  quantityUnit: CropQuantityUnit;
  yieldUnit: CropYieldUnit;
  /** Culturas incluídas na PAM 2025 sem série histórica anterior */
  isNewIn2025?: boolean;
}

/**
 * Catálogo oficial das culturas da PAM/IBGE (Tabelas 1612 Temporárias e 1613 Permanentes),
 * usando exatamente o mesmo `cultura_id` gerado pelo pipeline Python (etl_pam/extrair_pam_sidra.py).
 */
export const PAM_OFFICIAL_CATALOG: PamCatalogItem[] = [
  // Lavouras Permanentes (Tabela 1613)
  { id: 'sisal-ou-agave-fibra', name: 'Sisal ou agave (fibra)', category: 'permanente', sidraCode: '2744', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'castanha-de-caju', name: 'Castanha de caju', category: 'permanente', sidraCode: '2725', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'graviola', name: 'Graviola', category: 'permanente', sidraCode: '83387', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'acerola', name: 'Acerola', category: 'permanente', sidraCode: '83385', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'manga', name: 'Manga', category: 'permanente', sidraCode: '2737', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'coco-da-baia', name: 'Coco-da-baía', category: 'permanente', sidraCode: '2727', quantityUnit: 'mil_frutos', yieldUnit: 'frutos/ha' },
  { id: 'maracuja', name: 'Maracujá', category: 'permanente', sidraCode: '2738', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'guarana-semente', name: 'Guaraná (semente)', category: 'permanente', sidraCode: '2732', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'mamao', name: 'Mamão', category: 'permanente', sidraCode: '2736', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'goiaba', name: 'Goiaba', category: 'permanente', sidraCode: '2731', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'uva', name: 'Uva', category: 'permanente', sidraCode: '2748', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'cacau-em-amendoa', name: 'Cacau (em amêndoa)', category: 'permanente', sidraCode: '2722', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'banana-cacho', name: 'Banana (cacho)', category: 'permanente', sidraCode: '2720', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'urucum-semente', name: 'Urucum (semente)', category: 'permanente', sidraCode: '2747', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'abacate', name: 'Abacate', category: 'permanente', sidraCode: '2717', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'cafe-em-grao-total', name: 'Café (em grão) Total', category: 'permanente', sidraCode: '2723', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'limao', name: 'Limão', category: 'permanente', sidraCode: '2734', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'palmito', name: 'Palmito', category: 'permanente', sidraCode: '90001', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'laranja', name: 'Laranja', category: 'permanente', sidraCode: '2733', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'pimenta-do-reino', name: 'Pimenta-do-reino', category: 'permanente', sidraCode: '2743', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'borracha-latex-coagulado', name: 'Borracha (látex coagulado)', category: 'permanente', sidraCode: '2721', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'tangerina', name: 'Tangerina', category: 'permanente', sidraCode: '2745', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'dende-cacho-de-coco', name: 'Dendê (cacho de coco)', category: 'permanente', sidraCode: '2728', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'acai', name: 'Açaí', category: 'permanente', sidraCode: '45981', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'figo', name: 'Figo', category: 'permanente', sidraCode: '2730', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'caqui', name: 'Caqui', category: 'permanente', sidraCode: '2724', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'azeitona', name: 'Azeitona', category: 'permanente', sidraCode: '2719', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'cupuacu', name: 'Cupuaçu', category: 'permanente', sidraCode: '83386', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'erva-mate-folha-verde', name: 'Erva-mate (folha verde)', category: 'permanente', sidraCode: '2729', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'maca', name: 'Maçã', category: 'permanente', sidraCode: '2735', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'noz-fruto-seco', name: 'Noz (fruto seco)', category: 'permanente', sidraCode: '2740', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'pera', name: 'Pera', category: 'permanente', sidraCode: '2741', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'pessego', name: 'Pêssego', category: 'permanente', sidraCode: '2742', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },

  // Lavouras Temporárias (Tabela 1612)
  { id: 'fava-em-grao', name: 'Fava (em grão)', category: 'temporaria', sidraCode: '2701', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'melao', name: 'Melão', category: 'temporaria', sidraCode: '2710', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'mamona-baga', name: 'Mamona (baga)', category: 'temporaria', sidraCode: '2707', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'batata-doce', name: 'Batata-doce', category: 'temporaria', sidraCode: '2694', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'inhame', name: 'Inhame', category: 'temporaria', sidraCode: '83382', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'abacaxi', name: 'Abacaxi', category: 'temporaria', sidraCode: '2688', quantityUnit: 'mil_frutos', yieldUnit: 'frutos/ha' },
  { id: 'melancia', name: 'Melancia', category: 'temporaria', sidraCode: '2709', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'milho-verde', name: 'Milho verde', category: 'temporaria', sidraCode: '83377', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'pimentao', name: 'Pimentão', category: 'temporaria', sidraCode: '83376', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'mandioca', name: 'Mandioca', category: 'temporaria', sidraCode: '2708', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'algodao-herbaceo-em-caroco', name: 'Algodão herbáceo (em caroço)', category: 'temporaria', sidraCode: '2689', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'abobora', name: 'Abóbora', category: 'temporaria', sidraCode: '83374', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'cebola', name: 'Cebola', category: 'temporaria', sidraCode: '2697', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'tomate', name: 'Tomate', category: 'temporaria', sidraCode: '2715', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'chuchu', name: 'Chuchu', category: 'temporaria', sidraCode: '83379', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'feijao-em-grao', name: 'Feijão (em grão)', category: 'temporaria', sidraCode: '2702', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'soja-em-grao', name: 'Soja (em grão)', category: 'temporaria', sidraCode: '2713', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'morango', name: 'Morango', category: 'temporaria', sidraCode: '83378', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'batata-inglesa', name: 'Batata-inglesa', category: 'temporaria', sidraCode: '2695', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'alface', name: 'Alface', category: 'temporaria', sidraCode: '83375', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'cenoura', name: 'Cenoura', category: 'temporaria', sidraCode: '83381', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'sorgo-em-grao', name: 'Sorgo (em grão)', category: 'temporaria', sidraCode: '2714', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'cana-de-acucar', name: 'Cana-de-açúcar', category: 'temporaria', sidraCode: '2696', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'fumo-em-folha', name: 'Fumo (em folha)', category: 'temporaria', sidraCode: '2703', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'milho-em-grao', name: 'Milho (em grão)', category: 'temporaria', sidraCode: '2711', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'alho', name: 'Alho', category: 'temporaria', sidraCode: '2690', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'repolho', name: 'Repolho', category: 'temporaria', sidraCode: '83380', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'arroz-em-casca', name: 'Arroz (em casca)', category: 'temporaria', sidraCode: '2692', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'amendoim-em-casca', name: 'Amendoim (em casca)', category: 'temporaria', sidraCode: '2691', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'trigo-em-grao', name: 'Trigo (em grão)', category: 'temporaria', sidraCode: '2716', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'gergelim', name: 'Gergelim', category: 'temporaria', sidraCode: '83383', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
  { id: 'girassol-em-grao', name: 'Girassol (em grão)', category: 'temporaria', sidraCode: '109179', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'triticale-em-grao', name: 'Triticale (em grão)', category: 'temporaria', sidraCode: '109180', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'aveia-em-grao', name: 'Aveia (em grão)', category: 'temporaria', sidraCode: '2693', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'cevada-em-grao', name: 'Cevada (em grão)', category: 'temporaria', sidraCode: '2699', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'malva-fibra', name: 'Malva (fibra)', category: 'temporaria', sidraCode: '2706', quantityUnit: 'toneladas', yieldUnit: 'kg/ha' },
  { id: 'canola', name: 'Canola', category: 'temporaria', sidraCode: '83384', quantityUnit: 'toneladas', yieldUnit: 'kg/ha', isNewIn2025: true },
];

export function findPamCatalogItem(idOrSidra: string): PamCatalogItem | undefined {
  const key = idOrSidra.trim().toLowerCase();
  if (!key) return undefined;
  return PAM_OFFICIAL_CATALOG.find(
    (item) => item.id.toLowerCase() === key || item.sidraCode === key
  );
}
