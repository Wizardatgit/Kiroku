'use client';

import React, { useEffect, useState } from 'react';
import { getPaletteForMedia } from '@/lib/demoData';

interface PosterArtworkProps {
  mediaId: string;
  title: string;
  imageUrl?: string | null;
  landscape?: boolean;
  episodeBadge?: number;
  className?: string;
}

export function PosterArtwork({
  mediaId,
  title,
  imageUrl,
  landscape = false,
  episodeBadge,
  className = '',
}: PosterArtworkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const [c0, c1, c2, c3] = getPaletteForMedia(mediaId);
  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (imageUrl && !failed) {
    return (
      <img
        src={imageUrl}
        alt={title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover block ${className}`}
      />
    );
  }

  const w = landscape ? 320 : 200;
  const h = landscape ? 180 : 300;
  const seed = episodeBadge ?? mediaId.length;
  const cx = Math.round(w * (0.28 + ((seed * 19) % 50) / 100));
  const cy = Math.round(h * (0.25 + ((seed * 13) % 45) / 100));

  return (
    <div
      aria-label={title}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{
        background: `radial-gradient(circle at ${Math.round((cx / w) * 100)}% ${Math.round((cy / h) * 100)}%, ${c3}66 0%, transparent 62%), linear-gradient(135deg, ${c0} 0%, ${c1} 55%, ${c2} 100%)`,
      }}
    >
      <div
        className="absolute inset-x-0 bottom-0 h-1/3"
        style={{ background: 'linear-gradient(to top, rgba(6,7,10,0.6), transparent)' }}
      />
      {!episodeBadge && (
        <span className="absolute inset-0 flex items-center justify-center font-bold text-3xl sm:text-4xl text-white/15 tracking-tighter pointer-events-none">
          {initials}
        </span>
      )}
    </div>
  );
}
