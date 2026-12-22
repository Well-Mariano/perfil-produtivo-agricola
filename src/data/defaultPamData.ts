import type { AreaOfInterest, CropItem, CropYearStats, MunicipalityProductionRecord, StateProductionRecord } from '../types/pam';

function buildMultiYearAreaStats(
  base2024: {
    productionTons: number;
    yieldKgHa: number;
    productionValueBRL: number;
    plantedAreaHa: number;
    harvestedAreaHa: number;
    nationalSharePct: number;
    nationalProductionTons: number;
    nationalYieldKgHa: number;
    nationalValueBRL: number;
  }
): Record<AreaOfInterest, Record<number, CropYearStats>> {
  const areaFactors: Record<AreaOfInterest, number> = {
    nordeste: 1.0,
    sudene: 1.06,
    semiarido: 0.78,
    caatinga: 0.69,
  };
  const yearFactors: Record<number, number> = {
    2022: 0.91,
    2023: 0.96,
    2024: 1.0,
  };

  const result = {} as Record<AreaOfInterest, Record<number, CropYearStats>>;
  (Object.keys(areaFactors) as AreaOfInterest[]).forEach((area) => {
    result[area] = {};
    const af = areaFactors[area];
    [2022, 2023, 2024].forEach((year) => {
      const yf = yearFactors[year];
      const prod = Math.round(base2024.productionTons * af * yf);
      const natProd = Math.round(base2024.nationalProductionTons * yf);
      const val = Math.round(base2024.productionValueBRL * af * yf);
      const natVal = Math.round(base2024.nationalValueBRL * yf);
      const share = Math.min(100, Number(((val / Math.max(1, natVal)) * 100).toFixed(1)));
      result[area][year] = {
        year,
        productionTons: prod,
        yieldKgHa: Math.round(base2024.yieldKgHa * (0.97 + (yf - 0.91) * 0.4)),
        productionValueBRL: val,
        plantedAreaHa: Math.round(base2024.plantedAreaHa * af * (0.96 + (yf - 0.91) * 0.45)),
        harvestedAreaHa: Math.round(base2024.harvestedAreaHa * af * (0.96 + (yf - 0.91) * 0.45)),
        nationalSharePct: area === 'nordeste' && year === 2024 ? base2024.nationalSharePct : share,
        nationalProductionTons: natProd,
        nationalYieldKgHa: Math.round(base2024.nationalYieldKgHa * (0.98 + (yf - 0.91) * 0.3)),
        nationalValueBRL: natVal,
      };
    });
  });

  return result;
}

function expandStateYears(records2024: Omit<StateProductionRecord, 'year'>[]): StateProductionRecord[] {
  const out: StateProductionRecord[] = [];
  const factors: Record<number, number> = { 2022: 0.9, 2023: 0.96, 2024: 1.0 };
  [2022, 2023, 2024].forEach((year) => {
    const f = factors[year];
    records2024.forEach((r) => {
      out.push({
        ...r,
        year,
        productionTons: Math.round(r.productionTons * f),
        yieldKgHa: Math.round(r.yieldKgHa * (0.97 + (f - 0.9) * 0.3)),
        productionValueBRL: Math.round(r.productionValueBRL * f),
        plantedAreaHa: Math.round(r.plantedAreaHa * (0.96 + (f - 0.9) * 0.4)),
        harvestedAreaHa: Math.round(r.harvestedAreaHa * (0.96 + (f - 0.9) * 0.4)),
      });
    });
  });
  return out;
}

function expandMuniYears(records2024: Omit<MunicipalityProductionRecord, 'year'>[]): MunicipalityProductionRecord[] {
  const out: MunicipalityProductionRecord[] = [];
  const factors: Record<number, number> = { 2022: 0.91, 2023: 0.96, 2024: 1.0 };
  [2022, 2023, 2024].forEach((year) => {
    const f = factors[year];
    records2024.forEach((r) => {
      out.push({
        ...r,
        year,
        productionTons: Math.round(r.productionTons * f),
        yieldKgHa: Math.round(r.yieldKgHa * (0.97 + (f - 0.91) * 0.3)),
        productionValueBRL: Math.round(r.productionValueBRL * f),
        plantedAreaHa: Math.round(r.plantedAreaHa * f),
        harvestedAreaHa: Math.round(r.harvestedAreaHa * f),
      });
    });
  });
  return out;
}

export const DEFAULT_CROPS: CropItem[] = [
  // ==================== CULTURAS PERMANENTES (1..10) ====================
  {
    id: 'agave-sisal',
    rank: 1,
    name: 'Agave (Sisal)',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1509423350716-97f9360b4e09?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste detém **100% da produção nacional** de agave para sisal, cultura que ocupa o **primeiro lugar** entre as lavouras permanentes.',
    scientificName: 'Agave sisalana Perrine ex Engelm.',
    characteristics:
      'Planta originária do México, foi introduzida no Brasil no início do século XX e adaptou-se bem ao semiárido nordestino. Os dados da PAM (2024) referem-se especificamente ao Sisal, do qual o Nordeste é o maior produtor. Desenvolve-se em climas secos com temperaturas entre 25° e 32° C, sendo fonte de fibras naturais destinadas à indústria de cordas, tapetes e compósitos.',
    accentColor: '#9A8C38',
    areaStats: buildMultiYearAreaStats({
      productionTons: 93261,
      yieldKgHa: 951,
      productionValueBRL: 348_900_000,
      plantedAreaHa: 102400,
      harvestedAreaHa: 98066,
      nationalSharePct: 100,
      nationalProductionTons: 93261,
      nationalYieldKgHa: 951,
      nationalValueBRL: 348_900_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 88436, yieldKgHa: 951, productionValueBRL: 330_800_000, plantedAreaHa: 96500, harvestedAreaHa: 92992 },
      { uf: 'PB', ufName: 'Paraíba', ibgeCode: '25', productionTons: 4749, yieldKgHa: 947, productionValueBRL: 17_800_000, plantedAreaHa: 5400, harvestedAreaHa: 5014 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 76, yieldKgHa: 2815, productionValueBRL: 300_000, plantedAreaHa: 30, harvestedAreaHa: 27 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2906006', name: 'Campo Formoso', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 23128, yieldKgHa: 1120, productionValueBRL: 86_500_000, plantedAreaHa: 21500, harvestedAreaHa: 20650, lat: -10.507, lng: -40.321 },
      { ibgeCode: '2902104', name: 'Araci', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 10730, yieldKgHa: 960, productionValueBRL: 40_100_000, plantedAreaHa: 11500, harvestedAreaHa: 11177, lat: -11.333, lng: -38.966 },
      { ibgeCode: '2908408', name: 'Conceição do Coité', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 10680, yieldKgHa: 980, productionValueBRL: 39_900_000, plantedAreaHa: 11200, harvestedAreaHa: 10898, lat: -11.564, lng: -39.282 },
      { ibgeCode: '2928000', name: 'Santaluz', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 10368, yieldKgHa: 940, productionValueBRL: 38_700_000, plantedAreaHa: 11300, harvestedAreaHa: 11030, lat: -11.254, lng: -39.376 },
      { ibgeCode: '2933158', name: 'Várzea Nova', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 6600, yieldKgHa: 920, productionValueBRL: 24_600_000, plantedAreaHa: 7400, harvestedAreaHa: 7174, lat: -11.269, lng: -40.916 },
      { ibgeCode: '2926301', name: 'Retirolândia', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 3600, yieldKgHa: 950, productionValueBRL: 13_400_000, plantedAreaHa: 3900, harvestedAreaHa: 3789, lat: -11.495, lng: -39.423 },
      { ibgeCode: '2933000', name: 'Valente', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 3427, yieldKgHa: 930, productionValueBRL: 12_800_000, plantedAreaHa: 3800, harvestedAreaHa: 3685, lat: -11.412, lng: -39.462 },
      { ibgeCode: '2512002', name: 'Pocinhos', uf: 'PB', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 2700, yieldKgHa: 945, productionValueBRL: 10_100_000, plantedAreaHa: 2950, harvestedAreaHa: 2857, lat: -7.075, lng: -36.061 },
      { ibgeCode: '2931509', name: 'Teofilândia', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 2580, yieldKgHa: 2000, productionValueBRL: 9_650_000, plantedAreaHa: 1350, harvestedAreaHa: 1290, lat: -11.569, lng: -38.974 },
      { ibgeCode: '2928950', name: 'São Domingos', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 2160, yieldKgHa: 910, productionValueBRL: 8_050_000, plantedAreaHa: 2450, harvestedAreaHa: 2374, lat: -11.466, lng: -39.527 },
      { ibgeCode: '2506004', name: 'Esperança', uf: 'PB', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 1650, yieldKgHa: 1500, productionValueBRL: 6_200_000, plantedAreaHa: 1150, harvestedAreaHa: 1100, lat: -7.022, lng: -35.859 },
      { ibgeCode: '2303204', name: 'Caririaçu', uf: 'CE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 76, yieldKgHa: 2815, productionValueBRL: 300_000, plantedAreaHa: 30, harvestedAreaHa: 27, lat: -7.041, lng: -39.284 },
    ]),
  },
  {
    id: 'castanha-de-caju',
    rank: 2,
    name: 'Castanha de Caju',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1628773822503-930a7eaecf80?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste responde por **99,1% da produção nacional** de castanha de caju, com forte concentração no **Ceará, Piauí e Rio Grande do Norte**.',
    scientificName: 'Anacardium occidentale L.',
    characteristics:
      'Nativa do litoral nordestino, a cajucultura é uma das principais atividades geradoras de renda rural no semiárido e na faixa litorânea. Tanto a castanha quanto o pedúnculo possuem alto valor comercial nos mercados interno e externo.',
    accentColor: '#C25934',
    areaStats: buildMultiYearAreaStats({
      productionTons: 147800,
      yieldKgHa: 342,
      productionValueBRL: 712_400_000,
      plantedAreaHa: 438000,
      harvestedAreaHa: 432160,
      nationalSharePct: 99.1,
      nationalProductionTons: 149100,
      nationalYieldKgHa: 344,
      nationalValueBRL: 718_800_000,
    }),
    stateStats: expandStateYears([
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 91200, yieldKgHa: 358, productionValueBRL: 439_000_000, plantedAreaHa: 258000, harvestedAreaHa: 254748 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 28400, yieldKgHa: 335, productionValueBRL: 136_500_000, plantedAreaHa: 86000, harvestedAreaHa: 84776 },
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 19800, yieldKgHa: 315, productionValueBRL: 96_200_000, plantedAreaHa: 64000, harvestedAreaHa: 62857 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 5100, yieldKgHa: 340, productionValueBRL: 24_800_000, plantedAreaHa: 15500, harvestedAreaHa: 15000 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 3300, yieldKgHa: 300, productionValueBRL: 15_900_000, plantedAreaHa: 11200, harvestedAreaHa: 11000 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2302206', name: 'Beberibe', uf: 'CE', areas: ['nordeste', 'sudene', 'caatinga'], productionTons: 12400, yieldKgHa: 410, productionValueBRL: 59_800_000, plantedAreaHa: 31000, harvestedAreaHa: 30244, lat: -4.179, lng: -38.131 },
      { ibgeCode: '2301901', name: 'Barreira', uf: 'CE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 9800, yieldKgHa: 455, productionValueBRL: 47_200_000, plantedAreaHa: 22000, harvestedAreaHa: 21538, lat: -4.287, lng: -38.642 },
      { ibgeCode: '2208007', name: 'Picos', uf: 'PI', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 7900, yieldKgHa: 380, productionValueBRL: 38_000_000, plantedAreaHa: 21200, harvestedAreaHa: 20789, lat: -7.077, lng: -41.467 },
      { ibgeCode: '2412203', name: 'Serra do Mel', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 9400, yieldKgHa: 490, productionValueBRL: 45_500_000, plantedAreaHa: 19800, harvestedAreaHa: 19183, lat: -5.169, lng: -37.028 },
    ]),
  },
  {
    id: 'manga',
    rank: 3,
    name: 'Manga',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Vale do São Francisco posiciona o Nordeste com **78,5% da produção nacional** de manga, destaque nas **exportações de frutas frescas**.',
    scientificName: 'Mangifera indica L.',
    characteristics:
      'A fruticultura irrigada no submédio São Francisco (Petrolina-PE e Juazeiro-BA) permite colheita durante o ano inteiro com tecnologia de indução floral, atendendo aos principais mercados da Europa e dos Estados Unidos.',
    accentColor: '#D97706',
    areaStats: buildMultiYearAreaStats({
      productionTons: 1_395_000,
      yieldKgHa: 23800,
      productionValueBRL: 2_890_000_000,
      plantedAreaHa: 60200,
      harvestedAreaHa: 58613,
      nationalSharePct: 78.5,
      nationalProductionTons: 1_777_000,
      nationalYieldKgHa: 21500,
      nationalValueBRL: 3_680_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 695000, yieldKgHa: 24100, productionValueBRL: 1_440_000_000, plantedAreaHa: 29500, harvestedAreaHa: 28838 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 540000, yieldKgHa: 25600, productionValueBRL: 1_120_000_000, plantedAreaHa: 21800, harvestedAreaHa: 21094 },
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 68000, yieldKgHa: 21500, productionValueBRL: 141_000_000, plantedAreaHa: 3250, harvestedAreaHa: 3163 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 54000, yieldKgHa: 18900, productionValueBRL: 112_000_000, plantedAreaHa: 2950, harvestedAreaHa: 2857 },
      { uf: 'SP', ufName: 'São Paulo', ibgeCode: '35', productionTons: 215000, yieldKgHa: 18400, productionValueBRL: 430_000_000, plantedAreaHa: 12100, harvestedAreaHa: 11685 },
      { uf: 'MG', ufName: 'Minas Gerais', ibgeCode: '31', productionTons: 128000, yieldKgHa: 19200, productionValueBRL: 265_000_000, plantedAreaHa: 6900, harvestedAreaHa: 6667 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2611101', name: 'Petrolina', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 445000, yieldKgHa: 27400, productionValueBRL: 920_000_000, plantedAreaHa: 16800, harvestedAreaHa: 16241, lat: -9.389, lng: -40.503 },
      { ibgeCode: '2918407', name: 'Juazeiro', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 328000, yieldKgHa: 25900, productionValueBRL: 680_000_000, plantedAreaHa: 13100, harvestedAreaHa: 12664, lat: -9.416, lng: -40.503 },
      { ibgeCode: '2906501', name: 'Casa Nova', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 142000, yieldKgHa: 24800, productionValueBRL: 294_000_000, plantedAreaHa: 5900, harvestedAreaHa: 5726, lat: -9.167, lng: -40.971 },
      { ibgeCode: '2400208', name: 'Açu', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 41000, yieldKgHa: 22900, productionValueBRL: 85_000_000, plantedAreaHa: 1850, harvestedAreaHa: 1790, lat: -5.576, lng: -36.908 },
    ]),
  },
  {
    id: 'coco-da-baia',
    rank: 4,
    name: 'Coco-da-baía',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1580984969071-a8da5656c2fb?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste lidera a cocoicultura brasileira com **74,2% da produção**, destacando-se na **Bahia, Ceará e Sergipe**.',
    scientificName: 'Cocos nucifera L.',
    characteristics:
      'Cultivado amplamente na faixa litorânea e em perímetros irrigados, o coco-da-baía abastece tanto o mercado de água de coco in natura quanto a agroindústria de leite de coco e coco ralado.',
    accentColor: '#2E6B4E',
    quantityUnit: 'mil_frutos',
    yieldUnit: 'frutos/ha',
    areaStats: buildMultiYearAreaStats({
      productionTons: 1_240_000,
      yieldKgHa: 11200,
      productionValueBRL: 1_650_000_000,
      plantedAreaHa: 114000,
      harvestedAreaHa: 110714,
      nationalSharePct: 74.2,
      nationalProductionTons: 1_671_000,
      nationalYieldKgHa: 11800,
      nationalValueBRL: 2_224_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 458000, yieldKgHa: 11900, productionValueBRL: 610_000_000, plantedAreaHa: 39500, harvestedAreaHa: 38487 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 295000, yieldKgHa: 13400, productionValueBRL: 392_000_000, plantedAreaHa: 22500, harvestedAreaHa: 22015 },
      { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', productionTons: 218000, yieldKgHa: 10800, productionValueBRL: 290_000_000, plantedAreaHa: 20800, harvestedAreaHa: 20185 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 142000, yieldKgHa: 12500, productionValueBRL: 189_000_000, plantedAreaHa: 11800, harvestedAreaHa: 11360 },
      { uf: 'AL', ufName: 'Alagoas', ibgeCode: '27', productionTons: 74000, yieldKgHa: 9400, productionValueBRL: 98_000_000, plantedAreaHa: 8100, harvestedAreaHa: 7872 },
      { uf: 'PA', ufName: 'Pará', ibgeCode: '15', productionTons: 185000, yieldKgHa: 12100, productionValueBRL: 246_000_000, plantedAreaHa: 15800, harvestedAreaHa: 15289 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2908507', name: 'Conde', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 112000, yieldKgHa: 13200, productionValueBRL: 149_000_000, plantedAreaHa: 8800, harvestedAreaHa: 8485, lat: -11.813, lng: -37.611 },
      { ibgeCode: '2310209', name: 'Paraipaba', uf: 'CE', areas: ['nordeste', 'sudene'], productionTons: 98000, yieldKgHa: 15800, productionValueBRL: 130_000_000, plantedAreaHa: 6400, harvestedAreaHa: 6202, lat: -3.439, lng: -39.148 },
      { ibgeCode: '2804508', name: 'Neópolis', uf: 'SE', areas: ['nordeste', 'sudene'], productionTons: 76000, yieldKgHa: 14100, productionValueBRL: 101_000_000, plantedAreaHa: 5600, harvestedAreaHa: 5390, lat: -10.321, lng: -36.579 },
    ]),
  },
  {
    id: 'maracuja',
    rank: 5,
    name: 'Maracujá',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1604495772376-9657f0035eb5?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste concentra **70,8% da colheita nacional** de maracujá, impulsionado pela **agricultura familiar na Bahia e no Ceará**.',
    scientificName: 'Passiflora edulis Sims',
    characteristics:
      'Cultura de alto valor agregado por hectare e grande importância social na agricultura familiar nordestina, com forte presença em projetos de irrigação no semiárido baiano e cearense.',
    accentColor: '#CA8A04',
    areaStats: buildMultiYearAreaStats({
      productionTons: 498000,
      yieldKgHa: 15200,
      productionValueBRL: 1_420_000_000,
      plantedAreaHa: 33500,
      harvestedAreaHa: 32763,
      nationalSharePct: 70.8,
      nationalProductionTons: 703000,
      nationalYieldKgHa: 15400,
      nationalValueBRL: 2_005_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 256000, yieldKgHa: 14900, productionValueBRL: 730_000_000, plantedAreaHa: 17500, harvestedAreaHa: 17181 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 148000, yieldKgHa: 17400, productionValueBRL: 422_000_000, plantedAreaHa: 8700, harvestedAreaHa: 8506 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 44000, yieldKgHa: 13800, productionValueBRL: 125_000_000, plantedAreaHa: 3300, harvestedAreaHa: 3188 },
      { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', productionTons: 28000, yieldKgHa: 12600, productionValueBRL: 80_000_000, plantedAreaHa: 2300, harvestedAreaHa: 2222 },
      { uf: 'SC', ufName: 'Santa Catarina', ibgeCode: '42', productionTons: 54000, yieldKgHa: 21500, productionValueBRL: 162_000_000, plantedAreaHa: 2600, harvestedAreaHa: 2512 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2919553', name: 'Livramento de Nossa Senhora', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 48000, yieldKgHa: 16500, productionValueBRL: 136_000_000, plantedAreaHa: 3000, harvestedAreaHa: 2909, lat: -13.643, lng: -41.841 },
      { ibgeCode: '2312304', name: 'São Benedito', uf: 'CE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 39000, yieldKgHa: 19200, productionValueBRL: 111_000_000, plantedAreaHa: 2100, harvestedAreaHa: 2031, lat: -4.048, lng: -40.865 },
      { ibgeCode: '2910057', name: 'Dom Basílio', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 31000, yieldKgHa: 15800, productionValueBRL: 88_000_000, plantedAreaHa: 2020, harvestedAreaHa: 1962, lat: -13.758, lng: -41.771 },
    ]),
  },
  {
    id: 'guarana',
    rank: 6,
    name: 'Guaraná',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1596591868231-05e908752cc9?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'A **Bahia** lidera a produção brasileira de guaraná, fazendo o Nordeste responder por **66,4% do total nacional**.',
    scientificName: 'Paullinia cupana Kunth',
    characteristics:
      'No Baixo Sul da Bahia, o guaraná encontrou clima úmido ideal para alta produtividade, abastecendo a indústria nacional de bebidas, energéticos e suplementos.',
    accentColor: '#B91C1C',
    areaStats: buildMultiYearAreaStats({
      productionTons: 1920,
      yieldKgHa: 410,
      productionValueBRL: 38_400_000,
      plantedAreaHa: 4850,
      harvestedAreaHa: 4683,
      nationalSharePct: 66.4,
      nationalProductionTons: 2890,
      nationalYieldKgHa: 365,
      nationalValueBRL: 57_800_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 1920, yieldKgHa: 410, productionValueBRL: 38_400_000, plantedAreaHa: 4850, harvestedAreaHa: 4683 },
      { uf: 'AM', ufName: 'Amazonas', ibgeCode: '13', productionTons: 680, yieldKgHa: 290, productionValueBRL: 13_600_000, plantedAreaHa: 2450, harvestedAreaHa: 2345 },
      { uf: 'MT', ufName: 'Mato Grosso', ibgeCode: '51', productionTons: 290, yieldKgHa: 350, productionValueBRL: 5_800_000, plantedAreaHa: 860, harvestedAreaHa: 829 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2931202', name: 'Taperoá', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 590, yieldKgHa: 445, productionValueBRL: 11_800_000, plantedAreaHa: 1380, harvestedAreaHa: 1326, lat: -13.538, lng: -39.098 },
      { ibgeCode: '2932903', name: 'Valença', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 470, yieldKgHa: 420, productionValueBRL: 9_400_000, plantedAreaHa: 1160, harvestedAreaHa: 1119, lat: -13.37, lng: -39.073 },
      { ibgeCode: '2905404', name: 'Cairu', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 340, yieldKgHa: 405, productionValueBRL: 6_800_000, plantedAreaHa: 870, harvestedAreaHa: 840, lat: -13.485, lng: -39.044 },
    ]),
  },
  {
    id: 'mamao',
    rank: 7,
    name: 'Mamão',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste concentra **63,5% da produção brasileira** de mamão, com destaque no **Extremo Sul da Bahia e no Rio Grande do Norte**.',
    scientificName: 'Carica papaya L.',
    characteristics:
      'Cultivado com alto nível tecnológico no Extremo Sul da Bahia e na Chapada do Apodi (RN/CE), o mamão nordestino abastece grandes centros consumidores e exportações.',
    accentColor: '#EA580C',
    areaStats: buildMultiYearAreaStats({
      productionTons: 742000,
      yieldKgHa: 44800,
      productionValueBRL: 1_510_000_000,
      plantedAreaHa: 17100,
      harvestedAreaHa: 16562,
      nationalSharePct: 63.5,
      nationalProductionTons: 1_168_000,
      nationalYieldKgHa: 43200,
      nationalValueBRL: 2_378_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 445000, yieldKgHa: 46200, productionValueBRL: 905_000_000, plantedAreaHa: 9900, harvestedAreaHa: 9632 },
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 142000, yieldKgHa: 43900, productionValueBRL: 289_000_000, plantedAreaHa: 3350, harvestedAreaHa: 3235 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 115000, yieldKgHa: 41800, productionValueBRL: 234_000_000, plantedAreaHa: 2850, harvestedAreaHa: 2751 },
      { uf: 'ES', ufName: 'Espírito Santo', ibgeCode: '32', productionTons: 348000, yieldKgHa: 45100, productionValueBRL: 710_000_000, plantedAreaHa: 7950, harvestedAreaHa: 7716 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2925303', name: 'Porto Seguro', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 118000, yieldKgHa: 49500, productionValueBRL: 240_000_000, plantedAreaHa: 2450, harvestedAreaHa: 2384, lat: -16.45, lng: -39.065 },
      { ibgeCode: '2401453', name: 'Baraúna', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 74000, yieldKgHa: 46800, productionValueBRL: 150_000_000, plantedAreaHa: 1620, harvestedAreaHa: 1581, lat: -5.08, lng: -37.617 },
      { ibgeCode: '2925501', name: 'Prado', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 82000, yieldKgHa: 47200, productionValueBRL: 167_000_000, plantedAreaHa: 1790, harvestedAreaHa: 1737, lat: -17.341, lng: -39.221 },
    ]),
  },
  {
    id: 'goiaba',
    rank: 8,
    name: 'Goiaba',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1536511132770-e5058c7e8c46?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Com **54,8% da produção nacional**, a goiaba nordestina se destaca nos perímetros irrigados de **Pernambuco e Bahia**.',
    scientificName: 'Psidium guajava L.',
    characteristics:
      'Cultivada para consumo in natura e para a indústria de doces, polpas e sucos, tem no submédio São Francisco um dos maiores polos produtivos do país.',
    accentColor: '#65A30D',
    areaStats: buildMultiYearAreaStats({
      productionTons: 318000,
      yieldKgHa: 25600,
      productionValueBRL: 695_000_000,
      plantedAreaHa: 12900,
      harvestedAreaHa: 12422,
      nationalSharePct: 54.8,
      nationalProductionTons: 580000,
      nationalYieldKgHa: 24200,
      nationalValueBRL: 1_268_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 205000, yieldKgHa: 27800, productionValueBRL: 448_000_000, plantedAreaHa: 7600, harvestedAreaHa: 7374 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 78000, yieldKgHa: 23400, productionValueBRL: 170_000_000, plantedAreaHa: 3450, harvestedAreaHa: 3333 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 24000, yieldKgHa: 21200, productionValueBRL: 52_000_000, plantedAreaHa: 1180, harvestedAreaHa: 1132 },
      { uf: 'SP', ufName: 'São Paulo', ibgeCode: '35', productionTons: 192000, yieldKgHa: 25100, productionValueBRL: 420_000_000, plantedAreaHa: 7900, harvestedAreaHa: 7649 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2611101', name: 'Petrolina', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 124000, yieldKgHa: 29400, productionValueBRL: 271_000_000, plantedAreaHa: 4350, harvestedAreaHa: 4218, lat: -9.389, lng: -40.503 },
      { ibgeCode: '2612604', name: 'Santa Maria da Boa Vista', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 52000, yieldKgHa: 26800, productionValueBRL: 113_000_000, plantedAreaHa: 2000, harvestedAreaHa: 1940, lat: -8.806, lng: -39.825 },
      { ibgeCode: '2918407', name: 'Juazeiro', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 44000, yieldKgHa: 24600, productionValueBRL: 96_000_000, plantedAreaHa: 1850, harvestedAreaHa: 1789, lat: -9.416, lng: -40.503 },
    ]),
  },
  {
    id: 'uva',
    rank: 9,
    name: 'Uva',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1537640538966-79f369143f8f?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Com **duas safras por ano**, o Vale do São Francisco garante ao Nordeste **39,4% do valor nacional** da viticultura.',
    scientificName: 'Vitis vinifera L.',
    characteristics:
      'Graças à alta insolação e à irrigação localizada, a viticultura tropical em Pernambuco e na Bahia permite até duas colheitas anuais de uvas de mesa sem semente e uvas para vinhos finos.',
    accentColor: '#6D28D9',
    areaStats: buildMultiYearAreaStats({
      productionTons: 625000,
      yieldKgHa: 34200,
      productionValueBRL: 3_120_000_000,
      plantedAreaHa: 18900,
      harvestedAreaHa: 18275,
      nationalSharePct: 39.4,
      nationalProductionTons: 1_758_000,
      nationalYieldKgHa: 22800,
      nationalValueBRL: 7_918_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 512000, yieldKgHa: 35800, productionValueBRL: 2_560_000_000, plantedAreaHa: 14700, harvestedAreaHa: 14302 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 108000, yieldKgHa: 29200, productionValueBRL: 535_000_000, plantedAreaHa: 3850, harvestedAreaHa: 3699 },
      { uf: 'RS', ufName: 'Rio Grande do Sul', ibgeCode: '43', productionTons: 890000, yieldKgHa: 19400, productionValueBRL: 3_650_000_000, plantedAreaHa: 47000, harvestedAreaHa: 45876 },
      { uf: 'SP', ufName: 'São Paulo', ibgeCode: '35', productionTons: 145000, yieldKgHa: 18900, productionValueBRL: 720_000_000, plantedAreaHa: 7900, harvestedAreaHa: 7672 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2611101', name: 'Petrolina', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 342000, yieldKgHa: 37200, productionValueBRL: 1_710_000_000, plantedAreaHa: 9500, harvestedAreaHa: 9194, lat: -9.389, lng: -40.503 },
      { ibgeCode: '2608750', name: 'Lagoa Grande', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 118000, yieldKgHa: 34500, productionValueBRL: 590_000_000, plantedAreaHa: 3550, harvestedAreaHa: 3420, lat: -8.995, lng: -40.273 },
      { ibgeCode: '2906501', name: 'Casa Nova', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 64000, yieldKgHa: 31200, productionValueBRL: 318_000_000, plantedAreaHa: 2150, harvestedAreaHa: 2051, lat: -9.167, lng: -40.971 },
    ]),
  },
  {
    id: 'cacau',
    rank: 10,
    name: 'Cacau',
    category: 'permanente',
    imageUrl: 'https://images.unsplash.com/photo-1606312619070-d48b4c652a52?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'A região cacaueira do **Sul da Bahia** consolida o Nordeste com **44,2% da produção nacional** de amêndoas de cacau.',
    scientificName: 'Theobroma cacao L.',
    characteristics:
      'Tradicionalmente cultivado no sistema agroflorestal cabruca (à sombra da Mata Atlântica), o cacau baiano tem ganhado forte destaque em amêndoas finas e especiais de origem controlada.',
    accentColor: '#7C2D12',
    areaStats: buildMultiYearAreaStats({
      productionTons: 128000,
      yieldKgHa: 305,
      productionValueBRL: 2_680_000_000,
      plantedAreaHa: 432000,
      harvestedAreaHa: 419672,
      nationalSharePct: 44.2,
      nationalProductionTons: 289600,
      nationalYieldKgHa: 452,
      nationalValueBRL: 6_063_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 128000, yieldKgHa: 305, productionValueBRL: 2_680_000_000, plantedAreaHa: 432000, harvestedAreaHa: 419672 },
      { uf: 'PA', ufName: 'Pará', ibgeCode: '15', productionTons: 146000, yieldKgHa: 890, productionValueBRL: 3_050_000_000, plantedAreaHa: 169000, harvestedAreaHa: 164045 },
      { uf: 'ES', ufName: 'Espírito Santo', ibgeCode: '32', productionTons: 11200, yieldKgHa: 620, productionValueBRL: 234_000_000, plantedAreaHa: 18600, harvestedAreaHa: 18065 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2913606', name: 'Ilhéus', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 14200, yieldKgHa: 335, productionValueBRL: 297_000_000, plantedAreaHa: 43500, harvestedAreaHa: 42388, lat: -14.789, lng: -39.049 },
      { ibgeCode: '2914802', name: 'Itabuna', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 9800, yieldKgHa: 340, productionValueBRL: 205_000_000, plantedAreaHa: 29800, harvestedAreaHa: 28824, lat: -14.786, lng: -39.28 },
      { ibgeCode: '2912103', name: 'Ibicaraí', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 7400, yieldKgHa: 360, productionValueBRL: 155_000_000, plantedAreaHa: 21200, harvestedAreaHa: 20556, lat: -14.862, lng: -39.589 },
    ]),
  },

  // ==================== CULTURAS TEMPORÁRIAS (1..10) ====================
  {
    id: 'cana-de-acucar',
    rank: 1,
    name: 'Cana-de-açúcar',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1595855759920-86582396756a?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'A cana-de-açúcar é a **maior cultura em volume** da Zona da Mata nordestina, liderando em **Alagoas, Pernambuco e Paraíba**.',
    scientificName: 'Saccharum officinarum L.',
    characteristics:
      'Cultura histórica da economia nordestina, concentra-se na Zona da Mata de Alagoas, Pernambuco, Paraíba, Rio Grande do Norte e Sergipe, além de polos irrigados na Bahia e no Maranhão.',
    accentColor: '#15803D',
    areaStats: buildMultiYearAreaStats({
      productionTons: 54_800_000,
      yieldKgHa: 62400,
      productionValueBRL: 8_920_000_000,
      plantedAreaHa: 895000,
      harvestedAreaHa: 878205,
      nationalSharePct: 7.4,
      nationalProductionTons: 740_500_000,
      nationalYieldKgHa: 75200,
      nationalValueBRL: 120_500_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'AL', ufName: 'Alagoas', ibgeCode: '27', productionTons: 19_400_000, yieldKgHa: 64500, productionValueBRL: 3_150_000_000, plantedAreaHa: 306000, harvestedAreaHa: 300775 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 14_200_000, yieldKgHa: 61200, productionValueBRL: 2_310_000_000, plantedAreaHa: 236000, harvestedAreaHa: 232026 },
      { uf: 'PB', ufName: 'Paraíba', ibgeCode: '25', productionTons: 7_100_000, yieldKgHa: 59800, productionValueBRL: 1_155_000_000, plantedAreaHa: 121000, harvestedAreaHa: 118729 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 5_200_000, yieldKgHa: 74000, productionValueBRL: 846_000_000, plantedAreaHa: 72000, harvestedAreaHa: 70270 },
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 3_600_000, yieldKgHa: 58400, productionValueBRL: 586_000_000, plantedAreaHa: 63000, harvestedAreaHa: 61644 },
      { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', productionTons: 2_850_000, yieldKgHa: 60100, productionValueBRL: 464_000_000, plantedAreaHa: 48500, harvestedAreaHa: 47421 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 1_750_000, yieldKgHa: 55200, productionValueBRL: 285_000_000, plantedAreaHa: 32500, harvestedAreaHa: 31703 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 700_000, yieldKgHa: 57500, productionValueBRL: 114_000_000, plantedAreaHa: 12500, harvestedAreaHa: 12174 },
      { uf: 'SP', ufName: 'São Paulo', ibgeCode: '35', productionTons: 398_000_000, yieldKgHa: 78500, productionValueBRL: 64_800_000_000, plantedAreaHa: 5_150_000, harvestedAreaHa: 5_070_064 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2702306', name: 'Coruripe', uf: 'AL', areas: ['nordeste', 'sudene'], productionTons: 3_250_000, yieldKgHa: 67200, productionValueBRL: 528_000_000, plantedAreaHa: 49500, harvestedAreaHa: 48363, lat: -10.125, lng: -36.176 },
      { ibgeCode: '2708600', name: 'São Miguel dos Campos', uf: 'AL', areas: ['nordeste', 'sudene'], productionTons: 2_180_000, yieldKgHa: 65800, productionValueBRL: 354_000_000, plantedAreaHa: 33800, harvestedAreaHa: 33131, lat: -9.781, lng: -36.094 },
      { ibgeCode: '2606002', name: 'Goiana', uf: 'PE', areas: ['nordeste', 'sudene'], productionTons: 1_890_000, yieldKgHa: 63400, productionValueBRL: 307_000_000, plantedAreaHa: 30400, harvestedAreaHa: 29811, lat: -7.56, lng: -35.002 },
      { ibgeCode: '2513703', name: 'Santa Rita', uf: 'PB', areas: ['nordeste', 'sudene'], productionTons: 1_450_000, yieldKgHa: 61500, productionValueBRL: 236_000_000, plantedAreaHa: 24200, harvestedAreaHa: 23577, lat: -7.114, lng: -34.978 },
    ]),
  },
  {
    id: 'soja',
    rank: 2,
    name: 'Soja',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1599420186946-7b6fb4e297f0?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Motor do **MATOPIBA**, a soja lidera o valor da produção agrícola na **Bahia, Maranhão e Piauí**.',
    scientificName: 'Glycine max (L.) Merr.',
    characteristics:
      'Principal commodity de grãos da fronteira agrícola do MATOPIBA (Maranhão, Tocantins, Piauí e Oeste da Bahia), impulsionada por mecanização avançada e alta produtividade.',
    accentColor: '#A16207',
    areaStats: buildMultiYearAreaStats({
      productionTons: 16_450_000,
      yieldKgHa: 3680,
      productionValueBRL: 31_250_000_000,
      plantedAreaHa: 4_520_000,
      harvestedAreaHa: 4_470_109,
      nationalSharePct: 11.2,
      nationalProductionTons: 146_800_000,
      nationalYieldKgHa: 3340,
      nationalValueBRL: 279_000_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 7_850_000, yieldKgHa: 3920, productionValueBRL: 14_910_000_000, plantedAreaHa: 2_030_000, harvestedAreaHa: 2_002_551 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 4_480_000, yieldKgHa: 3480, productionValueBRL: 8_510_000_000, plantedAreaHa: 1_305_000, harvestedAreaHa: 1_287_356 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 4_120_000, yieldKgHa: 3520, productionValueBRL: 7_830_000_000, plantedAreaHa: 1_185_000, harvestedAreaHa: 1_170_455 },
      { uf: 'MT', ufName: 'Mato Grosso', ibgeCode: '51', productionTons: 39_400_000, yieldKgHa: 3250, productionValueBRL: 74_800_000_000, plantedAreaHa: 12_200_000, harvestedAreaHa: 12_123_077 },
      { uf: 'PR', ufName: 'Paraná', ibgeCode: '41', productionTons: 18_900_000, yieldKgHa: 3280, productionValueBRL: 35_900_000_000, plantedAreaHa: 5_800_000, harvestedAreaHa: 5_762_195 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2928901', name: 'São Desidério', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 2_320_000, yieldKgHa: 4050, productionValueBRL: 4_408_000_000, plantedAreaHa: 580000, harvestedAreaHa: 572840, lat: -12.362, lng: -44.974 },
      { ibgeCode: '2911105', name: 'Formosa do Rio Preto', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 1_940_000, yieldKgHa: 3980, productionValueBRL: 3_686_000_000, plantedAreaHa: 495000, harvestedAreaHa: 487437, lat: -11.047, lng: -45.193 },
      { ibgeCode: '2101400', name: 'Balsas', uf: 'MA', areas: ['nordeste', 'sudene'], productionTons: 1_120_000, yieldKgHa: 3560, productionValueBRL: 2_128_000_000, plantedAreaHa: 320000, harvestedAreaHa: 314607, lat: -7.532, lng: -46.035 },
      { ibgeCode: '2201150', name: 'Baixa Grande do Ribeiro', uf: 'PI', areas: ['nordeste', 'sudene'], productionTons: 1_050_000, yieldKgHa: 3610, productionValueBRL: 1_995_000_000, plantedAreaHa: 295000, harvestedAreaHa: 290859, lat: -7.848, lng: -45.217 },
    ]),
  },
  {
    id: 'milho',
    rank: 3,
    name: 'Milho',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Presente em **todos os 9 estados**, o milho une a agricultura familiar do semiárido e a grande produção do **Oeste Baiano e Sergipe**.',
    scientificName: 'Zea mays L.',
    characteristics:
      'Base da alimentação humana e animal na região, o milho é cultivado desde pequenas propriedades no Agreste e Sertão até lavouras altamente tecnificadas no Cerrado nordestino e no polo sergipano.',
    accentColor: '#EAB308',
    areaStats: buildMultiYearAreaStats({
      productionTons: 10_850_000,
      yieldKgHa: 4650,
      productionValueBRL: 10_420_000_000,
      plantedAreaHa: 2_410_000,
      harvestedAreaHa: 2_333_333,
      nationalSharePct: 9.3,
      nationalProductionTons: 116_600_000,
      nationalYieldKgHa: 5480,
      nationalValueBRL: 112_000_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 3_420_000, yieldKgHa: 5820, productionValueBRL: 3_280_000_000, plantedAreaHa: 605000, harvestedAreaHa: 587629 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 2_980_000, yieldKgHa: 5210, productionValueBRL: 2_860_000_000, plantedAreaHa: 585000, harvestedAreaHa: 571977 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 2_410_000, yieldKgHa: 5140, productionValueBRL: 2_310_000_000, plantedAreaHa: 480000, harvestedAreaHa: 468872 },
      { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', productionTons: 1_040_000, yieldKgHa: 5980, productionValueBRL: 998_000_000, plantedAreaHa: 178000, harvestedAreaHa: 173913 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 540_000, yieldKgHa: 1250, productionValueBRL: 520_000_000, plantedAreaHa: 445000, harvestedAreaHa: 432000 },
      { uf: 'MT', ufName: 'Mato Grosso', ibgeCode: '51', productionTons: 47_200_000, yieldKgHa: 6350, productionValueBRL: 42_500_000_000, plantedAreaHa: 7_500_000, harvestedAreaHa: 7_433_071 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2928901', name: 'São Desidério', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 780_000, yieldKgHa: 8400, productionValueBRL: 748_000_000, plantedAreaHa: 95000, harvestedAreaHa: 92857, lat: -12.362, lng: -44.974 },
      { ibgeCode: '2801405', name: 'Carira', uf: 'SE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 245_000, yieldKgHa: 6420, productionValueBRL: 235_000_000, plantedAreaHa: 39000, harvestedAreaHa: 38162, lat: -10.358, lng: -37.701 },
      { ibgeCode: '2211209', name: 'Uruçuí', uf: 'PI', areas: ['nordeste', 'sudene'], productionTons: 510_000, yieldKgHa: 6850, productionValueBRL: 490_000_000, plantedAreaHa: 76000, harvestedAreaHa: 74453, lat: -7.23, lng: -44.556 },
    ]),
  },
  {
    id: 'algodao-herbaceo',
    rank: 4,
    name: 'Algodão Herbáceo',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1595351298020-038700609878?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'A **Bahia** é o 2º maior produtor nacional de algodão, dando ao Nordeste **22,4% da produção brasileira** da pluma.',
    scientificName: 'Gossypium hirsutum L.',
    characteristics:
      'Cultivado com altíssima produtividade no Oeste da Bahia e no Sul do Maranhão, o algodão nordestino se destaca pela qualidade da fibra voltada à exportação e à indústria têxtil.',
    accentColor: '#64748B',
    areaStats: buildMultiYearAreaStats({
      productionTons: 1_960_000,
      yieldKgHa: 4820,
      productionValueBRL: 11_450_000_000,
      plantedAreaHa: 412000,
      harvestedAreaHa: 406639,
      nationalSharePct: 22.4,
      nationalProductionTons: 8_750_000,
      nationalYieldKgHa: 4510,
      nationalValueBRL: 51_100_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 1_780_000, yieldKgHa: 4920, productionValueBRL: 10_400_000_000, plantedAreaHa: 366000, harvestedAreaHa: 361789 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 148_000, yieldKgHa: 4120, productionValueBRL: 865_000_000, plantedAreaHa: 36800, harvestedAreaHa: 35922 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 32_000, yieldKgHa: 3980, productionValueBRL: 185_000_000, plantedAreaHa: 8200, harvestedAreaHa: 8040 },
      { uf: 'MT', ufName: 'Mato Grosso', ibgeCode: '51', productionTons: 6_120_000, yieldKgHa: 4480, productionValueBRL: 35_700_000_000, plantedAreaHa: 1_380_000, harvestedAreaHa: 1_366_071 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2928901', name: 'São Desidério', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 690_000, yieldKgHa: 5040, productionValueBRL: 4_030_000_000, plantedAreaHa: 139000, harvestedAreaHa: 136905, lat: -12.362, lng: -44.974 },
      { ibgeCode: '2919553', name: 'Luís Eduardo Magalhães', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 365_000, yieldKgHa: 4950, productionValueBRL: 2_130_000_000, plantedAreaHa: 75000, harvestedAreaHa: 73737, lat: -12.092, lng: -45.787 },
      { ibgeCode: '2903201', name: 'Barreiras', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 290_000, yieldKgHa: 4880, productionValueBRL: 1_695_000_000, plantedAreaHa: 60500, harvestedAreaHa: 59426, lat: -12.152, lng: -44.996 },
    ]),
  },
  {
    id: 'mandioca',
    rank: 5,
    name: 'Mandioca',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1598512752271-33f913a5af13?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Essencial para a segurança alimentar, a mandioca nordestina responde por **24,1% da produção nacional**, com forte peso no **Maranhão e Bahia**.',
    scientificName: 'Manihot esculenta Crantz',
    characteristics:
      'Cultura rústica e adaptada às condições climáticas regionais, sustenta milhares de casas de farinha e fecularias em toda a Região Nordeste.',
    accentColor: '#92400E',
    areaStats: buildMultiYearAreaStats({
      productionTons: 4_420_000,
      yieldKgHa: 11850,
      productionValueBRL: 3_680_000_000,
      plantedAreaHa: 388000,
      harvestedAreaHa: 372996,
      nationalSharePct: 24.1,
      nationalProductionTons: 18_340_000,
      nationalYieldKgHa: 15100,
      nationalValueBRL: 15_270_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 1_240_000, yieldKgHa: 10900, productionValueBRL: 1_030_000_000, plantedAreaHa: 118000, harvestedAreaHa: 113761 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 1_120_000, yieldKgHa: 12400, productionValueBRL: 932_000_000, plantedAreaHa: 93000, harvestedAreaHa: 90323 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 620_000, yieldKgHa: 11200, productionValueBRL: 516_000_000, plantedAreaHa: 57500, harvestedAreaHa: 55357 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 540_000, yieldKgHa: 13100, productionValueBRL: 450_000_000, plantedAreaHa: 42500, harvestedAreaHa: 41221 },
      { uf: 'AL', ufName: 'Alagoas', ibgeCode: '27', productionTons: 390_000, yieldKgHa: 14800, productionValueBRL: 325_000_000, plantedAreaHa: 27200, harvestedAreaHa: 26351 },
      { uf: 'PA', ufName: 'Pará', ibgeCode: '15', productionTons: 4_120_000, yieldKgHa: 14900, productionValueBRL: 3_420_000_000, plantedAreaHa: 282000, harvestedAreaHa: 276510 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2700300', name: 'Arapiraca', uf: 'AL', areas: ['nordeste', 'sudene', 'semiarido'], productionTons: 148_000, yieldKgHa: 16200, productionValueBRL: 123_000_000, plantedAreaHa: 9400, harvestedAreaHa: 9136, lat: -9.752, lng: -36.661 },
      { ibgeCode: '2933307', name: 'Vitória da Conquista', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido'], productionTons: 112_000, yieldKgHa: 14100, productionValueBRL: 93_000_000, plantedAreaHa: 8200, harvestedAreaHa: 7943, lat: -14.866, lng: -40.839 },
      { ibgeCode: '2102804', name: 'Carolina', uf: 'MA', areas: ['nordeste', 'sudene'], productionTons: 96_000, yieldKgHa: 12500, productionValueBRL: 80_000_000, plantedAreaHa: 7900, harvestedAreaHa: 7680, lat: -7.333, lng: -47.469 },
    ]),
  },
  {
    id: 'melao',
    rank: 6,
    name: 'Melão',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1571575173700-afb9492e6a50?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste concentra **95,8% da produção nacional** de melão, com o polo **Mossoró (RN) – Chapada do Apodi (CE)** liderando as exportações.',
    scientificName: 'Cucumis melo L.',
    characteristics:
      'Uma das culturas mais competitivas da fruticultura brasileira no comércio exterior, beneficiada pelo clima seco e alta luminosidade do Rio Grande do Norte e do Ceará.',
    accentColor: '#D97706',
    areaStats: buildMultiYearAreaStats({
      productionTons: 748_000,
      yieldKgHa: 28900,
      productionValueBRL: 1_580_000_000,
      plantedAreaHa: 26400,
      harvestedAreaHa: 25882,
      nationalSharePct: 95.8,
      nationalProductionTons: 781_000,
      nationalYieldKgHa: 27900,
      nationalValueBRL: 1_649_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 492_000, yieldKgHa: 30400, productionValueBRL: 1_040_000_000, plantedAreaHa: 16500, harvestedAreaHa: 16184 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 174_000, yieldKgHa: 27800, productionValueBRL: 368_000_000, plantedAreaHa: 6400, harvestedAreaHa: 6259 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 54_000, yieldKgHa: 25100, productionValueBRL: 114_000_000, plantedAreaHa: 2200, harvestedAreaHa: 2151 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 28_000, yieldKgHa: 24200, productionValueBRL: 58_000_000, plantedAreaHa: 1200, harvestedAreaHa: 1157 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2408003', name: 'Mossoró', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 268_000, yieldKgHa: 31200, productionValueBRL: 566_000_000, plantedAreaHa: 8800, harvestedAreaHa: 8590, lat: -5.188, lng: -37.344 },
      { ibgeCode: '2401453', name: 'Baraúna', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 132_000, yieldKgHa: 30100, productionValueBRL: 279_000_000, plantedAreaHa: 4500, harvestedAreaHa: 4385, lat: -5.08, lng: -37.617 },
      { ibgeCode: '2305357', name: 'Icapuí', uf: 'CE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 94_000, yieldKgHa: 29400, productionValueBRL: 198_000_000, plantedAreaHa: 3250, harvestedAreaHa: 3197, lat: -4.713, lng: -37.355 },
    ]),
  },
  {
    id: 'feijao',
    rank: 7,
    name: 'Feijão',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1551462147-ff29053bfc14?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'Cultura fundamental na mesa nordestina, o feijão reúne **28,5% da área colhida** nacional com grande destaque na **Bahia, Ceará e Piauí**.',
    scientificName: 'Phaseolus vulgaris L. / Vigna unguiculata',
    characteristics:
      'Engloba o feijão-caupi (macassar), amplamente adaptado ao semiárido, e o feijão-comum (carioca/preto) em polos irrigados da Bahia e de Pernambuco.',
    accentColor: '#78350F',
    areaStats: buildMultiYearAreaStats({
      productionTons: 785_000,
      yieldKgHa: 645,
      productionValueBRL: 3_450_000_000,
      plantedAreaHa: 1_280_000,
      harvestedAreaHa: 1_217_054,
      nationalSharePct: 24.8,
      nationalProductionTons: 3_165_000,
      nationalYieldKgHa: 1120,
      nationalValueBRL: 13_910_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 312_000, yieldKgHa: 980, productionValueBRL: 1_370_000_000, plantedAreaHa: 332000, harvestedAreaHa: 318367 },
      { uf: 'CE', ufName: 'Ceará', ibgeCode: '23', productionTons: 148_000, yieldKgHa: 485, productionValueBRL: 651_000_000, plantedAreaHa: 320000, harvestedAreaHa: 305155 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 118_000, yieldKgHa: 540, productionValueBRL: 519_000_000, plantedAreaHa: 228000, harvestedAreaHa: 218519 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 96_000, yieldKgHa: 580, productionValueBRL: 422_000_000, plantedAreaHa: 172000, harvestedAreaHa: 165517 },
      { uf: 'PR', ufName: 'Paraná', ibgeCode: '41', productionTons: 745_000, yieldKgHa: 1850, productionValueBRL: 3_280_000_000, plantedAreaHa: 410000, harvestedAreaHa: 402703 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2914604', name: 'Irecê', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 42_000, yieldKgHa: 1450, productionValueBRL: 185_000_000, plantedAreaHa: 29800, harvestedAreaHa: 28966, lat: -11.304, lng: -41.856 },
      { ibgeCode: '2900405', name: 'Adustina', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 29_000, yieldKgHa: 1120, productionValueBRL: 127_000_000, plantedAreaHa: 26500, harvestedAreaHa: 25893, lat: -10.538, lng: -38.113 },
      { ibgeCode: '2313302', name: 'Tauá', uf: 'CE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 18_500, yieldKgHa: 520, productionValueBRL: 81_000_000, plantedAreaHa: 36800, harvestedAreaHa: 35577, lat: -6.003, lng: -40.293 },
    ]),
  },
  {
    id: 'melancia',
    rank: 8,
    name: 'Melancia',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1589984662646-e7b2e4962f18?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O Nordeste responde por **41,5% da produção nacional** de melancia, com forte participação do **Rio Grande do Norte e Bahia**.',
    scientificName: 'Citrullus lanatus (Thunb.) Matsum. & Nakai',
    characteristics:
      'Produzida em áreas irrigadas no Vale do Açu (RN), no Vale do São Francisco e no Oeste Baiano, destacando-se pelo rápido ciclo produtivo e alta aceitação no mercado externo.',
    accentColor: '#DC2626',
    areaStats: buildMultiYearAreaStats({
      productionTons: 912_000,
      yieldKgHa: 26800,
      productionValueBRL: 1_185_000_000,
      plantedAreaHa: 35200,
      harvestedAreaHa: 34030,
      nationalSharePct: 41.5,
      nationalProductionTons: 2_198_000,
      nationalYieldKgHa: 23400,
      nationalValueBRL: 2_855_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'RN', ufName: 'Rio Grande do Norte', ibgeCode: '24', productionTons: 315_000, yieldKgHa: 31500, productionValueBRL: 410_000_000, plantedAreaHa: 10200, harvestedAreaHa: 10000 },
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 298_000, yieldKgHa: 25600, productionValueBRL: 387_000_000, plantedAreaHa: 11900, harvestedAreaHa: 11641 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 124_000, yieldKgHa: 24900, productionValueBRL: 161_000_000, plantedAreaHa: 5150, harvestedAreaHa: 4980 },
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 89_000, yieldKgHa: 21800, productionValueBRL: 115_000_000, plantedAreaHa: 4200, harvestedAreaHa: 4083 },
      { uf: 'RS', ufName: 'Rio Grande do Sul', ibgeCode: '43', productionTons: 345_000, yieldKgHa: 24800, productionValueBRL: 448_000_000, plantedAreaHa: 14200, harvestedAreaHa: 13911 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2408003', name: 'Mossoró', uf: 'RN', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 145_000, yieldKgHa: 33200, productionValueBRL: 188_000_000, plantedAreaHa: 4450, harvestedAreaHa: 4367, lat: -5.188, lng: -37.344 },
      { ibgeCode: '2931350', name: 'Teixeira de Freitas', uf: 'BA', areas: ['nordeste', 'sudene'], productionTons: 96_000, yieldKgHa: 27800, productionValueBRL: 125_000_000, plantedAreaHa: 3550, harvestedAreaHa: 3453, lat: -17.539, lng: -39.742 },
      { ibgeCode: '2602001', name: 'Belém do São Francisco', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 58_000, yieldKgHa: 26400, productionValueBRL: 75_000_000, plantedAreaHa: 2250, harvestedAreaHa: 2197, lat: -8.754, lng: -38.966 },
    ]),
  },
  {
    id: 'cebola',
    rank: 9,
    name: 'Cebola',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1518977956812-cd3dbadaaf31?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O polo de **Irecê (BA)** e o **Vale do São Francisco (PE)** asseguram **26,8% da produção nacional** de cebola ao Nordeste.',
    scientificName: 'Allium cepa L.',
    characteristics:
      'Cultivada sob irrigação por gotejamento na Chapada Diamantina, Irecê e submédio São Francisco, gera intenso volume de empregos diretos na colheita e beneficiamento.',
    accentColor: '#A21CAF',
    areaStats: buildMultiYearAreaStats({
      productionTons: 465_000,
      yieldKgHa: 34200,
      productionValueBRL: 1_210_000_000,
      plantedAreaHa: 13900,
      harvestedAreaHa: 13596,
      nationalSharePct: 26.8,
      nationalProductionTons: 1_735_000,
      nationalYieldKgHa: 33100,
      nationalValueBRL: 4_515_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'BA', ufName: 'Bahia', ibgeCode: '29', productionTons: 312_000, yieldKgHa: 35400, productionValueBRL: 811_000_000, plantedAreaHa: 9000, harvestedAreaHa: 8814 },
      { uf: 'PE', ufName: 'Pernambuco', ibgeCode: '26', productionTons: 148_000, yieldKgHa: 32100, productionValueBRL: 385_000_000, plantedAreaHa: 4720, harvestedAreaHa: 4611 },
      { uf: 'SC', ufName: 'Santa Catarina', ibgeCode: '42', productionTons: 512_000, yieldKgHa: 28900, productionValueBRL: 1_330_000_000, plantedAreaHa: 18100, harvestedAreaHa: 17716 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2916401', name: 'Itapicuru', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 84_000, yieldKgHa: 36800, productionValueBRL: 218_000_000, plantedAreaHa: 2320, harvestedAreaHa: 2283, lat: -11.312, lng: -38.228 },
      { ibgeCode: '2918100', name: 'João Dourado', uf: 'BA', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 78_000, yieldKgHa: 37200, productionValueBRL: 203_000_000, plantedAreaHa: 2150, harvestedAreaHa: 2097, lat: -11.351, lng: -41.662 },
      { ibgeCode: '2603009', name: 'Cabrobó', uf: 'PE', areas: ['nordeste', 'sudene', 'semiarido', 'caatinga'], productionTons: 62_000, yieldKgHa: 33400, productionValueBRL: 161_000_000, plantedAreaHa: 1900, harvestedAreaHa: 1856, lat: -8.51, lng: -39.31 },
    ]),
  },
  {
    id: 'arroz',
    rank: 10,
    name: 'Arroz',
    category: 'temporaria',
    imageUrl: 'https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?auto=format&fit=crop&w=900&q=80',
    hoverText:
      'O **Maranhão e o Baixo São Francisco** (AL/SE) sustentam a rizicultura nordestina, essencial ao abastecimento regional.',
    scientificName: 'Oryza sativa L.',
    characteristics:
      'Produzido tanto em terras altas no Maranhão e Piauí quanto em várzeas irrigadas no Baixo São Francisco (Alagoas e Sergipe), o arroz é pilar da dieta regional.',
    accentColor: '#0D9488',
    areaStats: buildMultiYearAreaStats({
      productionTons: 412_000,
      yieldKgHa: 2680,
      productionValueBRL: 785_000_000,
      plantedAreaHa: 158000,
      harvestedAreaHa: 153731,
      nationalSharePct: 3.9,
      nationalProductionTons: 10_560_000,
      nationalYieldKgHa: 6750,
      nationalValueBRL: 20_100_000_000,
    }),
    stateStats: expandStateYears([
      { uf: 'MA', ufName: 'Maranhão', ibgeCode: '21', productionTons: 198_000, yieldKgHa: 1950, productionValueBRL: 376_000_000, plantedAreaHa: 104000, harvestedAreaHa: 101538 },
      { uf: 'PI', ufName: 'Piauí', ibgeCode: '22', productionTons: 92_000, yieldKgHa: 2420, productionValueBRL: 175_000_000, plantedAreaHa: 39000, harvestedAreaHa: 38017 },
      { uf: 'SE', ufName: 'Sergipe', ibgeCode: '28', productionTons: 64_000, yieldKgHa: 6850, productionValueBRL: 122_000_000, plantedAreaHa: 9500, harvestedAreaHa: 9343 },
      { uf: 'AL', ufName: 'Alagoas', ibgeCode: '27', productionTons: 38_000, yieldKgHa: 6520, productionValueBRL: 72_000_000, plantedAreaHa: 5950, harvestedAreaHa: 5828 },
      { uf: 'RS', ufName: 'Rio Grande do Sul', ibgeCode: '43', productionTons: 7_250_000, yieldKgHa: 8350, productionValueBRL: 13_800_000_000, plantedAreaHa: 880000, harvestedAreaHa: 868263 },
    ]),
    municipalityStats: expandMuniYears([
      { ibgeCode: '2805604', name: 'Propriá', uf: 'SE', areas: ['nordeste', 'sudene'], productionTons: 28_000, yieldKgHa: 7120, productionValueBRL: 53_000_000, plantedAreaHa: 4000, harvestedAreaHa: 3933, lat: -10.213, lng: -36.841 },
      { ibgeCode: '2703304', name: 'Igreja Nova', uf: 'AL', areas: ['nordeste', 'sudene'], productionTons: 24_000, yieldKgHa: 6890, productionValueBRL: 45_600_000, plantedAreaHa: 3550, harvestedAreaHa: 3483, lat: -10.125, lng: -36.662 },
      { ibgeCode: '2100956', name: 'Arari', uf: 'MA', areas: ['nordeste', 'sudene'], productionTons: 31_000, yieldKgHa: 4120, productionValueBRL: 59_000_000, plantedAreaHa: 7700, harvestedAreaHa: 7524, lat: -3.453, lng: -44.78 },
    ]),
  },
];
