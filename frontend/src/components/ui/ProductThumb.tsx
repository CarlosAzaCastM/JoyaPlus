import { useState } from "react";
import isotipoUrl from "../../assets/joyaplus-isotipo.svg";

interface ProductThumbProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function ProductThumb({ src, alt, className = "h-14 w-14" }: ProductThumbProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-blush/70 ${className}`}
        aria-label={alt}
      >
        <img
          src={isotipoUrl}
          alt=""
          className="h-1/2 w-1/2 max-h-14 max-w-14 opacity-75"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-xl border border-border bg-surface-blush/40 object-cover ${className}`}
    />
  );
}
