import React, { useEffect, useState } from 'react';

interface ProtectedPhotoProps {
  filename: string | null;
  alt: string;
  token: string;
  className?: string;
}

export const ProtectedPhoto: React.FC<ProtectedPhotoProps> = ({
  filename,
  alt,
  token,
  className = 'w-10 h-10 rounded-lg object-cover',
}) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!filename || !token) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    fetch(`/api/photos/${encodeURIComponent(filename)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (active && blob) {
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        }
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filename, token]);

  if (!src) {
    const initials = alt
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');
    return (
      <div
        className={`${className} bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center text-xs font-semibold shrink-0`}
        title={alt}
      >
        {initials || 'PG'}
      </div>
    );
  }

  return <img src={src} alt={alt} referrerPolicy="no-referrer" className={`${className} shrink-0`} />;
};
