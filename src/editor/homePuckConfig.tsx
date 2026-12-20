import React from 'react';
import { DropZone, type Config } from '@measured/puck';
import { NortheastMapSection } from '../components/home/NortheastMapSection';
import { CropCard } from '../components/home/CropCard';
import { useSiteContent } from '../context/ContentContext';
import type { CropCategory, MapImageStyle } from '../types/pam';
import { parseSimpleBold } from '../utils/formatters';
import {
  createColorField,
  createImageField,
  createMediaLayoutField,
  createSliderField,
  createTextAlignField,
  createVerticalAlignField,
  type MediaLayoutMode,
  type TextAlignValue,
  type VerticalAlignValue,
} from './customFields';

type ImageFocus = 'center' | 'top' | 'bottom' | 'left' | 'right';
type ImageFit = 'cover' | 'contain';

export type HomePuckComponents = {
  HeroBanner: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    titleColor?: string;
    titleSize?: number;
    subtitleColor?: string;
    subtitleSize?: number;
    textAlign?: TextAlignValue;
    verticalAlign?: VerticalAlignValue;
    backgroundColor?: string;
    imageUrl: string;
    imageAlt: string;
    imageLayout?: MediaLayoutMode;
    imageWidthPct?: number;
    bannerHeightMode?: 'screen' | 'custom';
    bannerHeightPx?: number;
    imageFit?: ImageFit;
    imageFocus?: ImageFocus;
    overlayOpacity?: number;
  };
  TextSection: {
    heading: string;
    body: string;
    headingColor?: string;
    headingSize?: number;
    bodyColor?: string;
    bodySize?: number;
    textAlign?: TextAlignValue;
    background?: 'white' | 'gray' | 'green'; // legacy compatibility
    backgroundColor?: string;
    backgroundImageUrl?: string;
    overlayOpacity?: number;
    maxWidthPx?: number;
    paddingY?: number;
  };
  ImageBlock: {
    imageUrl: string;
    caption: string;
    maxWidth?: 'sm' | 'md' | 'full'; // legacy compatibility
    widthPct?: number;
    heightPx?: number;
    align?: TextAlignValue;
    imageFit?: ImageFit;
    borderRadius?: number;
    overlayText?: string;
    overlayTextColor?: string;
    overlayTextSize?: number;
    overlayOpacity?: number;
    overlayVerticalAlign?: VerticalAlignValue;
    overlayTextAlign?: TextAlignValue;
    backgroundColor?: string;
    paddingY?: number;
  };
  TextWithImageBlock: {
    heading: string;
    body: string;
    headingColor?: string;
    headingSize?: number;
    bodyColor?: string;
    bodySize?: number;
    textAlign?: TextAlignValue;
    verticalAlign?: VerticalAlignValue;
    imageUrl: string;
    imagePosition?: MediaLayoutMode;
    imageWidthPct?: number;
    imageHeightPx?: number;
    imageFit?: ImageFit;
    borderRadius?: number;
    overlayOpacity?: number;
    background?: 'white' | 'gray'; // legacy compatibility
    backgroundColor?: string;
    paddingY?: number;
  };
  NortheastStateMapBlock: {
    sectionTitle: string;
    dropdownLabel: string;
    defaultImageStyle: MapImageStyle;
    allStatesIntro: string;
    mapPosition?: 'left' | 'right' | 'top';
    mapWidthPct?: number;
    mapMinHeight?: number;
    titleColor?: string;
    titleSize?: number;
    backgroundColor?: string;
    paddingY?: number;
  };
  CropGridBlock: {
    category: CropCategory;
    heading: string;
    description: string;
    background?: 'white' | 'gray'; // legacy compatibility
    backgroundColor?: string;
    headingColor?: string;
    headingSize?: number;
    descriptionColor?: string;
    descriptionSize?: number;
    textAlign?: TextAlignValue;
    columns?: 3 | 4 | 5;
    hoverOverlayOpacity?: number;
    paddingY?: number;
  };
  ColumnsBlock: {
    columns: 2 | 3;
    gapPx: number;
    backgroundColor: string;
    paddingY: number;
  };
};

function resolveLegacyBg(bgColor?: string, legacy?: 'white' | 'gray' | 'green'): string {
  if (bgColor) return bgColor;
  if (legacy === 'gray') return '#F8FAFC';
  if (legacy === 'green') return '#E9F3EE';
  return '#FFFFFF';
}

function verticalAlignClass(val: VerticalAlignValue = 'center'): string {
  if (val === 'top') return 'justify-start';
  if (val === 'bottom') return 'justify-end';
  return 'justify-center';
}

function horizontalItemsClass(val: TextAlignValue = 'left'): string {
  if (val === 'center') return 'items-center text-center';
  if (val === 'right') return 'items-end text-right';
  return 'items-start text-left';
}

function objectPositionValue(focus: ImageFocus = 'center'): string {
  if (focus === 'top') return 'center top';
  if (focus === 'bottom') return 'center bottom';
  if (focus === 'left') return 'left center';
  if (focus === 'right') return 'right center';
  return 'center center';
}

function renderFormattedText(text: string): React.ReactNode {
  return parseSimpleBold(text).map((seg, i) =>
    seg.bold ? (
      <strong key={i} className="font-semibold">
        {seg.text}
      </strong>
    ) : (
      <span key={i}>{seg.text}</span>
    )
  );
}

const CropGridRenderer: React.FC<{
  category: CropCategory;
  heading: string;
  description: string;
  background?: 'white' | 'gray';
  backgroundColor?: string;
  headingColor?: string;
  headingSize?: number;
  descriptionColor?: string;
  descriptionSize?: number;
  textAlign?: TextAlignValue;
  columns?: 3 | 4 | 5;
  hoverOverlayOpacity?: number;
  paddingY?: number;
  disableLinks?: boolean;
}> = ({
  category,
  heading,
  description,
  background,
  backgroundColor,
  headingColor = '#247349',
  headingSize = 26,
  descriptionColor = '#475569',
  descriptionSize = 14,
  textAlign = 'left',
  columns = 5,
  hoverOverlayOpacity = 75,
  paddingY = 48,
  disableLinks,
}) => {
  const { content } = useSiteContent();
  const items = content.crops
    .filter((c) => c.category === category)
    .sort((a, b) => a.rank - b.rank);

  const bg = resolveLegacyBg(backgroundColor, background);
  const gridColsClass =
    columns === 3
      ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
      : columns === 4
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5';

  return (
    <section style={{ backgroundColor: bg, paddingTop: paddingY, paddingBottom: paddingY }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div
          className={
            textAlign === 'center'
              ? 'text-center mx-auto max-w-4xl'
              : textAlign === 'right'
              ? 'text-right ml-auto max-w-4xl'
              : 'text-left max-w-4xl'
          }
        >
          <h2
            className="font-bold mb-2 leading-tight"
            style={{ color: headingColor, fontSize: `${headingSize}px` }}
          >
            {heading}
          </h2>
          <p
            className="leading-relaxed mb-7"
            style={{ color: descriptionColor, fontSize: `${descriptionSize}px` }}
          >
            {renderFormattedText(description)}
          </p>
        </div>

        <div className={`grid ${gridColsClass} gap-4`}>
          {items.map((crop) => (
            <CropCard
              key={crop.id}
              crop={crop}
              disableLink={disableLinks}
              hoverOverlayOpacity={hoverOverlayOpacity}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

export function createHomePuckConfig(isEditor = false): Config<HomePuckComponents> {
  return {
    categories: {
      estrutura: {
        title: 'Estrutura e Layout Flexível',
        components: ['HeroBanner', 'TextSection', 'ImageBlock', 'TextWithImageBlock', 'ColumnsBlock'],
      },
      dados: {
        title: 'Mapas e Culturas (PAM/IBGE)',
        components: ['NortheastStateMapBlock', 'CropGridBlock'],
      },
    },
    components: {
      HeroBanner: {
        label: 'Banner Principal (Hero)',
        fields: {
          title: { type: 'textarea', label: 'Título Principal (Enter quebra linha)' },
          titleColor: createColorField('Cor do Título', '#247349'),
          titleSize: createSliderField('Tamanho do Título', 28, 92, 1, 'px', 64),
          subtitle: { type: 'textarea', label: 'Subtítulo' },
          subtitleColor: createColorField('Cor do Subtítulo', '#0F172A'),
          subtitleSize: createSliderField('Tamanho do Subtítulo', 13, 30, 1, 'px', 18),
          ctaLabel: { type: 'text', label: 'Texto do Botão (vazio para ocultar)' },
          textAlign: createTextAlignField('Alinhamento Horizontal do Texto'),
          verticalAlign: createVerticalAlignField('Posição Vertical do Texto'),
          backgroundColor: createColorField('Cor de Fundo (área de texto)', '#FFFFFF'),
          imageUrl: createImageField('Imagem do Banner'),
          imageAlt: { type: 'text', label: 'Descrição da Imagem' },
          imageLayout: createMediaLayoutField('Posição da Imagem'),
          imageWidthPct: createSliderField('Largura da Imagem (quando lado a lado)', 30, 75, 1, '%', 58),
          bannerHeightMode: {
            type: 'radio',
            label: 'Altura do Banner',
            options: [
              { label: 'Tela cheia', value: 'screen' },
              { label: 'Personalizada (px)', value: 'custom' },
            ],
          },
          bannerHeightPx: createSliderField('Altura Personalizada', 360, 960, 10, 'px', 640),
          imageFit: {
            type: 'radio',
            label: 'Ajuste da Imagem',
            options: [
              { label: 'Cobrir (sem sobras)', value: 'cover' },
              { label: 'Conter (imagem inteira)', value: 'contain' },
            ],
          },
          imageFocus: {
            type: 'select',
            label: 'Foco da Imagem',
            options: [
              { label: 'Centro', value: 'center' },
              { label: 'Topo', value: 'top' },
              { label: 'Base', value: 'bottom' },
              { label: 'Esquerda', value: 'left' },
              { label: 'Direita', value: 'right' },
            ],
          },
          overlayOpacity: createSliderField('Escurecer Imagem (quando Fundo)', 0, 85, 5, '%', 45),
        },
        defaultProps: {
          title: 'Perfil\nProdutivo\nAgrícola',
          titleColor: '#247349',
          titleSize: 64,
          subtitle: 'Ranking das 10 produções do Nordeste com maior representatividade no cenário nacional',
          subtitleColor: '#0F172A',
          subtitleSize: 18,
          ctaLabel: 'Saiba mais',
          textAlign: 'left',
          verticalAlign: 'center',
          backgroundColor: '#FFFFFF',
          imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=85',
          imageAlt: 'Agricultura nordestina',
          imageLayout: 'right',
          imageWidthPct: 58,
          bannerHeightMode: 'screen',
          bannerHeightPx: 640,
          imageFit: 'cover',
          imageFocus: 'center',
          overlayOpacity: 45,
        },
        render: ({
          title,
          subtitle,
          ctaLabel,
          titleColor = '#247349',
          titleSize = 64,
          subtitleColor = '#0F172A',
          subtitleSize = 18,
          textAlign = 'left',
          verticalAlign = 'center',
          backgroundColor = '#FFFFFF',
          imageUrl,
          imageAlt,
          imageLayout = 'right',
          imageWidthPct = 58,
          bannerHeightMode = 'screen',
          bannerHeightPx = 640,
          imageFit = 'cover',
          imageFocus = 'center',
          overlayOpacity = 45,
        }) => {
          const safeImgPct = Math.min(75, Math.max(30, imageWidthPct));
          const containerHeightStyle =
            bannerHeightMode === 'custom'
              ? { minHeight: `${bannerHeightPx}px`, height: `${bannerHeightPx}px` }
              : undefined;
          const heightClasses =
            bannerHeightMode === 'screen' ? 'md:h-screen md:min-h-[600px] md:max-h-[1080px]' : '';

          const scrollNext = (e: React.MouseEvent<HTMLButtonElement>) => {
            const headerEl = e.currentTarget.closest('header');
            const nextSection = headerEl?.parentElement?.nextElementSibling ?? headerEl?.nextElementSibling;
            if (nextSection) {
              nextSection.scrollIntoView({ behavior: 'smooth' });
            } else {
              window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
            }
          };

          const textContent = (
            <div
              className={`flex flex-col ${verticalAlignClass(verticalAlign)} ${horizontalItemsClass(textAlign)} px-8 sm:px-14 lg:px-20 xl:px-24 py-12 h-full w-full`}
            >
              <h1
                className="font-semibold tracking-tight leading-[1.12] whitespace-pre-line"
                style={{ color: titleColor, fontSize: `clamp(32px, 5vw, ${titleSize}px)` }}
              >
                {title}
              </h1>
              {subtitle && (
                <p
                  className="mt-6 font-semibold max-w-lg leading-snug"
                  style={{ color: subtitleColor, fontSize: `${subtitleSize}px` }}
                >
                  {subtitle}
                </p>
              )}
              {ctaLabel && (
                <button
                  type="button"
                  onClick={scrollNext}
                  className="mt-6 inline-flex items-center gap-2.5 text-sm font-medium transition-opacity hover:opacity-75 group"
                  style={{ color: subtitleColor }}
                >
                  <span className="text-base leading-none transition-transform duration-200 group-hover:translate-y-0.5">
                    ↓
                  </span>
                  <span>{ctaLabel}</span>
                </button>
              )}
            </div>
          );

          // Mode 1: Image as full background with text on top
          if (imageLayout === 'background') {
            return (
              <header
                className={`relative w-full overflow-hidden flex ${heightClasses}`}
                style={{
                  backgroundColor,
                  ...(containerHeightStyle ?? { minHeight: '560px' }),
                }}
              >
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt={imageAlt}
                    className="absolute inset-0 w-full h-full"
                    style={{
                      objectFit: imageFit,
                      objectPosition: objectPositionValue(imageFocus),
                    }}
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                />
                <div className="relative z-10 w-full max-w-6xl mx-auto flex">{textContent}</div>
              </header>
            );
          }

          // Mode 2: Image stacked top or bottom
          if (imageLayout === 'top' || imageLayout === 'bottom') {
            return (
              <header
                className="w-full flex flex-col overflow-hidden"
                style={{ backgroundColor }}
              >
                <div className={imageLayout === 'top' ? 'order-2' : 'order-1'}>
                  <div className="max-w-6xl mx-auto">{textContent}</div>
                </div>
                {imageUrl && (
                  <div
                    className={`relative w-full overflow-hidden ${imageLayout === 'top' ? 'order-1' : 'order-2'}`}
                    style={{ height: `${Math.round(bannerHeightPx * 0.65)}px` }}
                  >
                    <img
                      src={imageUrl}
                      alt={imageAlt}
                      className="w-full h-full"
                      style={{
                        objectFit: imageFit,
                        objectPosition: objectPositionValue(imageFocus),
                      }}
                    />
                  </div>
                )}
              </header>
            );
          }

          // Mode 3: Split Left or Right
          const isImageLeft = imageLayout === 'left';
          return (
            <header
              className={`w-full flex flex-col md:flex-row overflow-hidden ${heightClasses}`}
              style={{ backgroundColor, ...containerHeightStyle }}
            >
              <div
                className={`w-full md:h-full ${isImageLeft ? 'md:order-2' : 'md:order-1'}`}
                style={{ flexBasis: `${100 - safeImgPct}%`, backgroundColor }}
              >
                {textContent}
              </div>
              <div
                className={`relative h-80 sm:h-96 md:h-full w-full overflow-hidden ${
                  isImageLeft ? 'md:order-1' : 'md:order-2'
                }`}
                style={{ flexBasis: `${safeImgPct}%` }}
              >
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt={imageAlt}
                    className="absolute inset-0 w-full h-full"
                    style={{
                      objectFit: imageFit,
                      objectPosition: objectPositionValue(imageFocus),
                    }}
                  />
                )}
              </div>
            </header>
          );
        },
      },

      TextSection: {
        label: 'Seção de Texto',
        fields: {
          heading: { type: 'text', label: 'Título da Seção' },
          headingColor: createColorField('Cor do Título', '#247349'),
          headingSize: createSliderField('Tamanho do Título', 18, 56, 1, 'px', 26),
          body: { type: 'textarea', label: 'Texto (Enter duplo = parágrafo, **negrito**)' },
          bodyColor: createColorField('Cor do Texto', '#334155'),
          bodySize: createSliderField('Tamanho do Texto', 12, 26, 1, 'px', 15),
          textAlign: createTextAlignField('Alinhamento do Texto', true),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          backgroundImageUrl: createImageField('Imagem de Fundo (opcional)'),
          overlayOpacity: createSliderField('Escurecer Imagem de Fundo', 0, 85, 5, '%', 45),
          maxWidthPx: createSliderField('Largura Máxima do Texto', 640, 1440, 20, 'px', 1152),
          paddingY: createSliderField('Espaçamento Vertical', 16, 120, 4, 'px', 44),
        },
        defaultProps: {
          heading: 'Nova Seção de Texto',
          headingColor: '#247349',
          headingSize: 26,
          body: 'Digite aqui o conteúdo desta seção...',
          bodyColor: '#334155',
          bodySize: 15,
          textAlign: 'left',
          backgroundColor: '#FFFFFF',
          backgroundImageUrl: '',
          overlayOpacity: 45,
          maxWidthPx: 1152,
          paddingY: 44,
        },
        render: ({
          heading,
          body,
          headingColor = '#247349',
          headingSize = 26,
          bodyColor = '#334155',
          bodySize = 15,
          textAlign = 'left',
          background,
          backgroundColor,
          backgroundImageUrl = '',
          overlayOpacity = 45,
          maxWidthPx = 1152,
          paddingY = 44,
        }) => {
          const bg = resolveLegacyBg(backgroundColor, background);
          const paragraphs = body.split(/\n\s*\n/).filter(Boolean);
          return (
            <section
              className="relative overflow-hidden"
              style={{ backgroundColor: bg, paddingTop: paddingY, paddingBottom: paddingY }}
            >
              {backgroundImageUrl && (
                <>
                  <img
                    src={backgroundImageUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                  />
                </>
              )}
              <div
                className="relative z-10 mx-auto px-4 sm:px-6"
                style={{ maxWidth: `${maxWidthPx}px`, textAlign }}
              >
                {heading && (
                  <h2
                    className="font-bold mb-4 leading-tight"
                    style={{ color: headingColor, fontSize: `${headingSize}px` }}
                  >
                    {heading}
                  </h2>
                )}
                <div className="space-y-4 leading-relaxed" style={{ color: bodyColor, fontSize: `${bodySize}px` }}>
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{renderFormattedText(p)}</p>
                  ))}
                </div>
              </div>
            </section>
          );
        },
      },

      ImageBlock: {
        label: 'Bloco de Imagem',
        fields: {
          imageUrl: createImageField('Imagem'),
          caption: { type: 'text', label: 'Legenda abaixo da imagem' },
          widthPct: createSliderField('Largura da Imagem', 20, 100, 2, '%', 75),
          heightPx: createSliderField('Altura da Imagem', 160, 800, 10, 'px', 420),
          align: createTextAlignField('Posição Horizontal da Imagem'),
          imageFit: {
            type: 'radio',
            label: 'Ajuste da Imagem',
            options: [
              { label: 'Cobrir', value: 'cover' },
              { label: 'Conter (inteira)', value: 'contain' },
            ],
          },
          borderRadius: createSliderField('Arredondamento das Bordas', 0, 32, 2, 'px', 12),
          overlayText: { type: 'textarea', label: 'Texto sobre a imagem (opcional)' },
          overlayTextColor: createColorField('Cor do Texto sobre a Imagem', '#FFFFFF'),
          overlayTextSize: createSliderField('Tamanho do Texto sobre a Imagem', 14, 52, 1, 'px', 26),
          overlayOpacity: createSliderField('Escurecer Imagem (para texto por cima)', 0, 80, 5, '%', 40),
          overlayVerticalAlign: createVerticalAlignField('Posição Vertical do Texto'),
          overlayTextAlign: createTextAlignField('Alinhamento do Texto'),
          backgroundColor: createColorField('Cor de Fundo da Seção', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 12, 100, 4, 'px', 32),
        },
        defaultProps: {
          imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
          caption: 'Legenda da imagem',
          widthPct: 75,
          heightPx: 420,
          align: 'center',
          imageFit: 'cover',
          borderRadius: 12,
          overlayText: '',
          overlayTextColor: '#FFFFFF',
          overlayTextSize: 26,
          overlayOpacity: 40,
          overlayVerticalAlign: 'center',
          overlayTextAlign: 'center',
          backgroundColor: '#FFFFFF',
          paddingY: 32,
        },
        render: ({
          imageUrl,
          caption,
          maxWidth,
          widthPct,
          heightPx = 420,
          align = 'center',
          imageFit = 'cover',
          borderRadius = 12,
          overlayText = '',
          overlayTextColor = '#FFFFFF',
          overlayTextSize = 26,
          overlayOpacity = 40,
          overlayVerticalAlign = 'center',
          overlayTextAlign = 'center',
          backgroundColor = '#FFFFFF',
          paddingY = 32,
        }) => {
          const resolvedWidthPct =
            widthPct ?? (maxWidth === 'sm' ? 50 : maxWidth === 'full' ? 100 : 75);
          const marginClass =
            align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto';

          return (
            <section
              className="px-4 sm:px-6"
              style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}
            >
              <div className="max-w-6xl mx-auto">
                <figure className={marginClass} style={{ width: `${resolvedWidthPct}%` }}>
                  <div
                    className="relative overflow-hidden border border-slate-200/80 shadow-sm bg-slate-100"
                    style={{ height: `${heightPx}px`, borderRadius: `${borderRadius}px` }}
                  >
                    {imageUrl && (
                      <img
                        src={imageUrl}
                        alt={caption || 'Imagem'}
                        className="w-full h-full"
                        style={{ objectFit: imageFit }}
                      />
                    )}
                    {overlayText && (
                      <>
                        <div
                          className="absolute inset-0"
                          style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                        />
                        <div
                          className={`absolute inset-0 p-6 sm:p-10 flex flex-col ${verticalAlignClass(overlayVerticalAlign)} ${horizontalItemsClass(overlayTextAlign)}`}
                        >
                          <p
                            className="font-bold leading-snug whitespace-pre-line drop-shadow"
                            style={{ color: overlayTextColor, fontSize: `${overlayTextSize}px` }}
                          >
                            {overlayText}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                  {caption && (
                    <figcaption className="mt-2.5 text-xs text-slate-500 text-center">
                      {caption}
                    </figcaption>
                  )}
                </figure>
              </div>
            </section>
          );
        },
      },

      TextWithImageBlock: {
        label: 'Texto + Imagem',
        fields: {
          heading: { type: 'text', label: 'Título' },
          headingColor: createColorField('Cor do Título', '#247349'),
          headingSize: createSliderField('Tamanho do Título', 18, 52, 1, 'px', 26),
          body: { type: 'textarea', label: 'Texto (suporta **negrito**)' },
          bodyColor: createColorField('Cor do Texto', '#334155'),
          bodySize: createSliderField('Tamanho do Texto', 12, 24, 1, 'px', 15),
          textAlign: createTextAlignField('Alinhamento do Texto', true),
          verticalAlign: createVerticalAlignField('Posição Vertical do Texto'),
          imageUrl: createImageField('Imagem'),
          imagePosition: createMediaLayoutField('Posição da Imagem'),
          imageWidthPct: createSliderField('Largura da Imagem (lado a lado)', 25, 75, 1, '%', 50),
          imageHeightPx: createSliderField('Altura da Imagem / Bloco', 200, 680, 10, 'px', 320),
          imageFit: {
            type: 'radio',
            label: 'Ajuste da Imagem',
            options: [
              { label: 'Cobrir', value: 'cover' },
              { label: 'Conter', value: 'contain' },
            ],
          },
          borderRadius: createSliderField('Arredondamento da Imagem', 0, 28, 2, 'px', 12),
          overlayOpacity: createSliderField('Escurecer Imagem (quando Fundo)', 0, 85, 5, '%', 50),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 16, 110, 4, 'px', 44),
        },
        defaultProps: {
          heading: 'Destaque Regional',
          headingColor: '#247349',
          headingSize: 26,
          body: 'Adicione informações complementares, análises ou fotos do campo ao lado do texto.',
          bodyColor: '#334155',
          bodySize: 15,
          textAlign: 'left',
          verticalAlign: 'center',
          imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80',
          imagePosition: 'right',
          imageWidthPct: 50,
          imageHeightPx: 320,
          imageFit: 'cover',
          borderRadius: 12,
          overlayOpacity: 50,
          backgroundColor: '#FFFFFF',
          paddingY: 44,
        },
        render: ({
          heading,
          body,
          headingColor = '#247349',
          headingSize = 26,
          bodyColor = '#334155',
          bodySize = 15,
          textAlign = 'left',
          verticalAlign = 'center',
          imageUrl,
          imagePosition = 'right',
          imageWidthPct = 50,
          imageHeightPx = 320,
          imageFit = 'cover',
          borderRadius = 12,
          overlayOpacity = 50,
          background,
          backgroundColor,
          paddingY = 44,
        }) => {
          const bg = resolveLegacyBg(backgroundColor, background);
          const safeImgPct = Math.min(75, Math.max(25, imageWidthPct));

          const textEl = (
            <div
              className={`flex flex-col ${verticalAlignClass(verticalAlign)} h-full`}
              style={{ textAlign }}
            >
              {heading && (
                <h2
                  className="font-bold mb-3 leading-tight"
                  style={{ color: headingColor, fontSize: `${headingSize}px` }}
                >
                  {heading}
                </h2>
              )}
              <p
                className="leading-relaxed whitespace-pre-line"
                style={{ color: bodyColor, fontSize: `${bodySize}px` }}
              >
                {renderFormattedText(body)}
              </p>
            </div>
          );

          if (imagePosition === 'background') {
            return (
              <section
                className="relative overflow-hidden flex"
                style={{
                  backgroundColor: bg,
                  minHeight: `${imageHeightPx}px`,
                  paddingTop: paddingY,
                  paddingBottom: paddingY,
                }}
              >
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt={heading}
                    className="absolute inset-0 w-full h-full"
                    style={{ objectFit: imageFit }}
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                />
                <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 flex">
                  {textEl}
                </div>
              </section>
            );
          }

          if (imagePosition === 'top' || imagePosition === 'bottom') {
            return (
              <section style={{ backgroundColor: bg, paddingTop: paddingY, paddingBottom: paddingY }}>
                <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-6">
                  <div className={imagePosition === 'top' ? 'order-2' : 'order-1'}>{textEl}</div>
                  {imageUrl && (
                    <div
                      className={`overflow-hidden border border-slate-200 shadow-sm ${
                        imagePosition === 'top' ? 'order-1' : 'order-2'
                      }`}
                      style={{ height: `${imageHeightPx}px`, borderRadius: `${borderRadius}px` }}
                    >
                      <img
                        src={imageUrl}
                        alt={heading}
                        className="w-full h-full"
                        style={{ objectFit: imageFit }}
                      />
                    </div>
                  )}
                </div>
              </section>
            );
          }

          const isLeft = imagePosition === 'left';
          return (
            <section style={{ backgroundColor: bg, paddingTop: paddingY, paddingBottom: paddingY }}>
              <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row gap-8 items-stretch">
                <div
                  className={isLeft ? 'md:order-2' : 'md:order-1'}
                  style={{ flexBasis: `${100 - safeImgPct}%` }}
                >
                  {textEl}
                </div>
                <div
                  className={`overflow-hidden border border-slate-200 shadow-sm ${
                    isLeft ? 'md:order-1' : 'md:order-2'
                  }`}
                  style={{
                    flexBasis: `${safeImgPct}%`,
                    height: `${imageHeightPx}px`,
                    borderRadius: `${borderRadius}px`,
                  }}
                >
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt={heading}
                      className="w-full h-full"
                      style={{ objectFit: imageFit }}
                    />
                  )}
                </div>
              </div>
            </section>
          );
        },
      },

      NortheastStateMapBlock: {
        label: 'Mapa Estadual do Nordeste (ArcGIS)',
        fields: {
          sectionTitle: { type: 'text', label: 'Título do Mapa' },
          titleColor: createColorField('Cor do Título', '#247349'),
          titleSize: createSliderField('Tamanho do Título', 18, 44, 1, 'px', 24),
          dropdownLabel: { type: 'text', label: 'Rótulo do Filtro de Estado' },
          defaultImageStyle: {
            type: 'radio',
            label: 'Estilo Padrão da Imagem no Estado',
            options: [
              { label: 'Foto preenchendo o estado', value: 'fill' },
              { label: 'Selo circular com foto', value: 'badge' },
            ],
          },
          mapPosition: {
            type: 'radio',
            label: 'Posição do Mapa',
            options: [
              { label: 'Mapa à Esquerda', value: 'left' },
              { label: 'Mapa à Direita', value: 'right' },
              { label: 'Mapa Acima (largura total)', value: 'top' },
            ],
          },
          mapWidthPct: createSliderField('Largura do Mapa (lado a lado)', 40, 70, 1, '%', 58),
          mapMinHeight: createSliderField('Altura Mínima do Mapa', 360, 760, 10, 'px', 520),
          allStatesIntro: { type: 'textarea', label: 'Texto quando "Todos" está selecionado' },
          backgroundColor: createColorField('Cor de Fundo da Seção', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 16, 100, 4, 'px', 44),
        },
        defaultProps: {
          sectionTitle: 'Destaques Estaduais do Nordeste',
          titleColor: '#247349',
          titleSize: 24,
          dropdownLabel: 'Selecione um estado',
          defaultImageStyle: 'fill',
          mapPosition: 'left',
          mapWidthPct: 58,
          mapMinHeight: 520,
          allStatesIntro:
            'Selecione um estado diretamente no mapa ou no filtro acima para explorar a cultura de maior destaque.',
          backgroundColor: '#FFFFFF',
          paddingY: 44,
        },
        render: (props) => <NortheastMapSection {...props} isEditorPreview={isEditor} />,
      },

      CropGridBlock: {
        label: 'Grade de Culturas (10 Cards)',
        fields: {
          category: {
            type: 'select',
            label: 'Categoria das Culturas',
            options: [
              { label: 'Culturas Permanentes', value: 'permanente' },
              { label: 'Culturas Temporárias', value: 'temporaria' },
            ],
          },
          heading: { type: 'text', label: 'Título da Seção' },
          headingColor: createColorField('Cor do Título', '#247349'),
          headingSize: createSliderField('Tamanho do Título', 18, 48, 1, 'px', 26),
          description: { type: 'textarea', label: 'Descrição (use **texto** para negrito)' },
          descriptionColor: createColorField('Cor da Descrição', '#475569'),
          descriptionSize: createSliderField('Tamanho da Descrição', 12, 22, 1, 'px', 14),
          textAlign: createTextAlignField('Alinhamento do Cabeçalho'),
          columns: {
            type: 'radio',
            label: 'Colunas no Desktop',
            options: [
              { label: '3 colunas', value: 3 },
              { label: '4 colunas', value: 4 },
              { label: '5 colunas', value: 5 },
            ],
          },
          hoverOverlayOpacity: createSliderField('Escurecimento da Foto no Hover', 40, 90, 5, '%', 75),
          backgroundColor: createColorField('Cor de Fundo', '#F8FAFC'),
          paddingY: createSliderField('Espaçamento Vertical', 16, 100, 4, 'px', 48),
        },
        defaultProps: {
          category: 'permanente',
          heading: 'As Culturas Permanentes',
          headingColor: '#247349',
          headingSize: 26,
          description: 'Explore o ranking das 10 culturas de maior destaque no Nordeste:',
          descriptionColor: '#475569',
          descriptionSize: 14,
          textAlign: 'left',
          columns: 5,
          hoverOverlayOpacity: 75,
          backgroundColor: '#F8FAFC',
          paddingY: 48,
        },
        render: (props) => <CropGridRenderer {...props} disableLinks={isEditor} />,
      },

      ColumnsBlock: {
        label: 'Colunas Livres (arraste blocos dentro)',
        fields: {
          columns: {
            type: 'radio',
            label: 'Quantidade de Colunas',
            options: [
              { label: '2 Colunas', value: 2 },
              { label: '3 Colunas', value: 3 },
            ],
          },
          gapPx: createSliderField('Espaço entre Colunas', 8, 64, 4, 'px', 24),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 12, 100, 4, 'px', 36),
        },
        defaultProps: {
          columns: 2,
          gapPx: 24,
          backgroundColor: '#FFFFFF',
          paddingY: 36,
        },
        render: ({ columns = 2, gapPx = 24, backgroundColor = '#FFFFFF', paddingY = 36 }) => (
          <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
            <div
              className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2"
              style={{
                gridTemplateColumns:
                  columns === 3 ? 'repeat(auto-fit, minmax(240px, 1fr))' : undefined,
                gap: `${gapPx}px`,
              }}
            >
              {Array.from({ length: columns }).map((_, idx) => (
                <div key={idx} className="min-h-[80px]">
                  <DropZone zone={`column-${idx}`} />
                </div>
              ))}
            </div>
          </section>
        ),
      },
    },
  };
}
