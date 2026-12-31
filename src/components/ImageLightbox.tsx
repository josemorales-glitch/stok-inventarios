import { useEffect } from 'react';
import { Download, X } from 'lucide-react';

interface ImageLightboxProps {
  image: {
    url: string;
    fileName: string;
    sku: string;
    productName: string;
  } | null;
  onClose: () => void;
}

export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!image) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Imagen de ${image.productName}`}
      onClick={onClose}
    >
      <div
        className="px-6 py-4 flex items-center justify-between gap-4 border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#C4B5FD]">
            <span className="font-mono-num">{image.sku}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate text-[#9899B0]">{image.fileName}</span>
          </div>
          <h2 className="font-display text-base font-semibold text-white truncate mt-0.5">
            {image.productName}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={image.url}
            download={image.fileName}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#1A152E] border border-[#3B2E66] hover:border-[#8B5CF6] text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar imagen"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 p-4 sm:p-8 flex items-center justify-center overflow-hidden"
        onClick={onClose}
      >
        <img
          src={image.url}
          alt={image.productName}
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full object-contain rounded-lg border border-white/10 shadow-2xl"
        />
      </div>
    </div>
  );
}
