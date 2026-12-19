import React, { useState } from 'react';
import { Monitor } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A1A1A] via-[#121212] to-[#0A0A0A] text-[#9CA3AF] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Monitor className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-xs font-medium px-3 text-center">{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
