import React, { useRef, useState } from 'react';
import { FieldLabel, type CustomField } from '@measured/puck';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Trash2,
  Upload,
} from 'lucide-react';

export const BRAND_SWATCHES = [
  { label: 'Verde SUDENE', hex: '#247349' },
  { label: 'Verde Escuro', hex: '#1F4E37' },
  { label: 'Verde Suave', hex: '#E9F3EE' },
  { label: 'Oliva Data NE', hex: '#9A8C38' },
  { label: 'Oliva Suave', hex: '#F6F4E8' },
  { label: 'Texto Escuro', hex: '#0F172A' },
  { label: 'Cinza Texto', hex: '#475569' },
  { label: 'Cinza Fundo', hex: '#F8FAFC' },
  { label: 'Branco', hex: '#FFFFFF' },
];

export async function readAndCompressImageFile(file: File, maxDimension = 1600): Promise<string> {
  if (file.type === 'image/svg+xml') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const keepPng = file.type === 'image/png';
        const dataUrl = keepPng
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.85);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface ImageUploadControlProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

export const ImageUploadControl: React.FC<ImageUploadControlProps> = ({
  value,
  onChange,
  placeholder = 'https://... ou ./images/foto.jpg',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await readAndCompressImageFile(file);
      onChange(dataUrl);
    } catch {
      alert('Não foi possível ler a imagem selecionada.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 h-28 group">
          <img src={value} alt="Prévia" className="w-full h-full object-cover" />
          <button
            type="button"
            onClick={() => onChange('')}
            title="Remover imagem"
            className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-black/70 hover:bg-red-600 text-white transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          className="h-20 rounded-lg border-2 border-dashed border-slate-300 hover:border-[#247349] bg-slate-50 flex flex-col items-center justify-center text-xs text-slate-500 cursor-pointer transition-colors"
        >
          <Upload className="w-4 h-4 mb-1 text-slate-400" />
          <span>Clique para escolher uma foto</span>
        </div>
      )}

      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#247349] hover:bg-[#1F4E37] text-white text-xs font-semibold transition-colors disabled:opacity-60"
        >
          <Upload className="w-3.5 h-3.5" />
          {busy ? 'Carregando...' : 'Carregar do computador'}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <input
        type="text"
        value={value.startsWith('data:') ? '' : value}
        placeholder={value.startsWith('data:') ? 'Imagem carregada do computador (ou cole uma URL)' : placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:border-[#247349] focus:outline-none"
      />
    </div>
  );
};

export function createImageField<T extends string | undefined = string>(label: string): CustomField<T> {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => (
      <FieldLabel label={field.label ?? label} el="div">
        <ImageUploadControl value={value ?? ''} onChange={(next) => onChange(next as T)} />
      </FieldLabel>
    ),
  };
}

export function createColorField<T extends string | undefined = string | undefined>(
  label: string,
  fallback = '#247349'
): CustomField<T> {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const current = value || fallback;
      const hexForPicker = /^#[0-9a-fA-F]{6}$/.test(current) ? current : fallback;
      return (
        <FieldLabel label={field.label ?? label} el="div">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={hexForPicker}
                onChange={(e) => onChange(e.target.value as T)}
                className="w-9 h-8 rounded border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
              />
              <input
                type="text"
                value={current}
                onChange={(e) => onChange(e.target.value as T)}
                className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono text-slate-700 bg-white focus:border-[#247349] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BRAND_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={`${sw.label} (${sw.hex})`}
                  onClick={() => onChange(sw.hex as T)}
                  className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 ${
                    current.toLowerCase() === sw.hex.toLowerCase()
                      ? 'ring-2 ring-[#247349] ring-offset-1 border-slate-400'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          </div>
        </FieldLabel>
      );
    },
  };
}

export function createSliderField<T extends number | undefined = number | undefined>(
  label: string,
  min: number,
  max: number,
  step = 1,
  unit = 'px',
  fallback?: number
): CustomField<T> {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const numeric = typeof value === 'number' && !Number.isNaN(value) ? value : (fallback ?? min);
      return (
        <FieldLabel label={field.label ?? label} el="div">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={numeric}
              onChange={(e) => onChange(Number(e.target.value) as T)}
              className="flex-1 accent-[#247349] cursor-pointer"
            />
            <div className="flex items-center border border-slate-300 rounded-md bg-white px-1.5 py-1">
              <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={numeric}
                onChange={(e) => onChange(Number(e.target.value) as T)}
                className="w-12 text-xs text-right font-semibold text-slate-700 focus:outline-none"
              />
              <span className="text-[11px] text-slate-400 ml-0.5">{unit}</span>
            </div>
          </div>
        </FieldLabel>
      );
    },
  };
}

export type TextAlignValue = 'left' | 'center' | 'right' | 'justify';

export function createTextAlignField<T extends TextAlignValue | undefined = TextAlignValue | undefined>(
  label: string,
  includeJustify = false
): CustomField<T> {
  const options: Array<{ value: TextAlignValue; title: string; icon: React.ReactNode }> = [
    { value: 'left', title: 'Esquerda', icon: <AlignLeft className="w-3.5 h-3.5" /> },
    { value: 'center', title: 'Centro', icon: <AlignCenter className="w-3.5 h-3.5" /> },
    { value: 'right', title: 'Direita', icon: <AlignRight className="w-3.5 h-3.5" /> },
  ];
  if (includeJustify) {
    options.push({ value: 'justify', title: 'Justificado', icon: <AlignJustify className="w-3.5 h-3.5" /> });
  }

  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const current = value ?? 'left';
      return (
        <FieldLabel label={field.label ?? label} el="div">
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.title}
                onClick={() => onChange(opt.value as T)}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                  current === opt.value
                    ? 'bg-[#247349] text-white border-[#247349]'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.icon}
              </button>
            ))}
          </div>
        </FieldLabel>
      );
    },
  };
}

export type VerticalAlignValue = 'top' | 'center' | 'bottom';

export function createVerticalAlignField<
  T extends VerticalAlignValue | undefined = VerticalAlignValue | undefined
>(label: string): CustomField<T> {
  const options: Array<{ value: VerticalAlignValue; label: string }> = [
    { value: 'top', label: 'Topo' },
    { value: 'center', label: 'Centro' },
    { value: 'bottom', label: 'Base' },
  ];
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const current = value ?? 'center';
      return (
        <FieldLabel label={field.label ?? label} el="div">
          <div className="grid grid-cols-3 gap-1">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange(opt.value as T)}
                className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                  current === opt.value
                    ? 'bg-[#247349] text-white border-[#247349]'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FieldLabel>
      );
    },
  };
}

export type MediaLayoutMode = 'right' | 'left' | 'background' | 'top' | 'bottom';

export function createMediaLayoutField<
  T extends MediaLayoutMode | undefined = MediaLayoutMode | undefined
>(label: string): CustomField<T> {
  const options: Array<{ value: MediaLayoutMode; label: string }> = [
    { value: 'right', label: 'Direita' },
    { value: 'left', label: 'Esquerda' },
    { value: 'background', label: 'Fundo (texto por cima)' },
    { value: 'top', label: 'Acima' },
    { value: 'bottom', label: 'Abaixo' },
  ];
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const current = value ?? 'right';
      return (
        <FieldLabel label={field.label ?? label} el="div">
          <div className="grid grid-cols-2 gap-1.5">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange(opt.value as T)}
                className={`py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                  opt.value === 'background' ? 'col-span-2' : ''
                } ${
                  current === opt.value
                    ? 'bg-[#247349] text-white border-[#247349]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FieldLabel>
      );
    },
  };
}

export function createToggleField<T extends boolean | undefined = boolean | undefined>(
  label: string,
  fallback = true
): CustomField<T> {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, field }) => {
      const checked = typeof value === 'boolean' ? value : fallback;
      return (
        <div className="flex items-center justify-between gap-2 py-1">
          <span className="text-xs font-medium text-slate-700">{field.label ?? label}</span>
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked as T)}
            className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0"
            style={{ backgroundColor: checked ? '#247349' : '#CBD5E1' }}
          >
            <span
              className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
              style={{ transform: checked ? 'translateX(18px)' : 'translateX(3px)' }}
            />
          </button>
        </div>
      );
    },
  };
}
