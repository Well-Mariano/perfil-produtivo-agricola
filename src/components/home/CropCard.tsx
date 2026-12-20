import React from 'react';
import { Link } from 'react-router-dom';
import type { CropItem } from '../../types/pam';
import { parseSimpleBold } from '../../utils/formatters';

interface CropCardProps {
  crop: CropItem;
  disableLink?: boolean;
  hoverOverlayOpacity?: number;
}

export const CropCard: React.FC<CropCardProps> = ({
  crop,
  disableLink = false,
  hoverOverlayOpacity = 75,
}) => {
  const hoverSegments = parseSimpleBold(crop.hoverText);

  const inner = (
    <div className="group relative aspect-[3/4] rounded-xl overflow-hidden shadow-sm border border-slate-200/80 bg-slate-900 cursor-pointer transition-transform duration-300 hover:-translate-y-1 hover:shadow-lg">
      <img
        src={crop.imageUrl}
        alt={crop.name}
        loading="lazy"
        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      />

      {/* Default bottom gradient + rank/title */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 pt-12 transition-opacity duration-300 group-hover:opacity-0">
        <p className="text-white text-center font-bold text-sm sm:text-base leading-tight drop-shadow">
          {crop.rank}° {crop.name}
        </p>
      </div>

      {/* Hover overlay with formatted mini text (exact mockup style) */}
      <div
        style={{ backgroundColor: `rgba(0, 0, 0, ${Math.min(0.95, Math.max(0.2, hoverOverlayOpacity / 100))})` }}
        className="absolute inset-0 backdrop-blur-[1.5px] p-4 flex flex-col justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300"
      >
        <p className="text-white text-xs sm:text-sm leading-relaxed drop-shadow-sm">
          {hoverSegments.map((seg, idx) =>
            seg.bold ? (
              <strong key={idx} className="font-extrabold text-white">
                {seg.text}
              </strong>
            ) : (
              <span key={idx} className="text-white/90">
                {seg.text}
              </span>
            )
          )}
        </p>
        <span className="mt-3 inline-flex items-center text-[11px] font-semibold text-emerald-300">
          Ver painel completo →
        </span>
      </div>
    </div>
  );

  if (disableLink) return inner;

  return (
    <Link to={`/cultura/${crop.id}`} className="block focus:outline-none focus:ring-2 focus:ring-sudene-green rounded-xl">
      {inner}
    </Link>
  );
};
