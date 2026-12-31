import { useEffect, useState } from 'react';
import { Image as ImageIcon, ImageOff, Loader2, Maximize2 } from 'lucide-react';
import {
  extractImageDisplayName,
  getThumbnailUrlForImage,
  isDirectHttpImage,
  resolveDriveImage,
  type DriveImageResult,
} from '../lib/driveImages';

interface DriveImageProps {
  imageRef: string;
  alt: string;
  driveToken: string | null;
  variant: 'thumbnail' | 'preview';
  onRequestConnectDrive: () => void;
  onDriveUnauthorized?: () => void;
  onOpenLightbox?: (url: string, fileName: string) => void;
}

export function DriveImage({
  imageRef,
  alt,
  driveToken,
  variant,
  onRequestConnectDrive,
  onDriveUnauthorized,
  onOpenLightbox,
}: DriveImageProps) {
  const [state, setState] = useState<
    | { phase: 'idle' }
    | { phase: 'loading' }
    | { phase: 'done'; result: DriveImageResult }
  >({ phase: 'idle' });

  const [imgError, setImgError] = useState(false);

  const trimmedRef = imageRef.trim();
  const displayName = extractImageDisplayName(trimmedRef);
  const needsDrive = trimmedRef !== '' && !isDirectHttpImage(trimmedRef);

  useEffect(() => {
    setImgError(false);
    if (!trimmedRef) {
      setState({ phase: 'idle' });
      return;
    }

    if (needsDrive && !driveToken) {
      setState({ phase: 'idle' });
      return;
    }

    let cancelled = false;
    setState({ phase: 'loading' });

    void resolveDriveImage(trimmedRef, driveToken).then((result) => {
      if (cancelled) return;
      if (result.status === 'unauthorized' && onDriveUnauthorized) {
        onDriveUnauthorized();
      }
      setState({ phase: 'done', result });
    });

    return () => {
      cancelled = true;
    };
  }, [trimmedRef, needsDrive, driveToken, onDriveUnauthorized]);

  if (!trimmedRef) {
    if (variant === 'thumbnail') {
      return (
        <div
          className="w-9 h-9 rounded-md bg-[#12121B] border border-[#1E1E2C] flex items-center justify-center text-[#45465E] shrink-0"
          title="Sin imagen"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </div>
      );
    }
    return (
      <div className="h-44 rounded-lg bg-[#0A0A10] border border-[#1E1E2C] flex flex-col items-center justify-center gap-2 text-[#666780]">
        <ImageIcon className="w-6 h-6" />
        <span className="text-xs">Sin imagen registrada en la hoja</span>
      </div>
    );
  }

  // Thumbnail variant inside table row
  if (variant === 'thumbnail') {
    if (needsDrive && !driveToken) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRequestConnectDrive();
          }}
          title={`Conectar Google Drive para ver ${displayName}`}
          className="w-9 h-9 rounded-md bg-[#161326] border border-[#2F274F] hover:border-[#8B5CF6] flex items-center justify-center text-[#A78BFA] transition-colors shrink-0 cursor-pointer"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
      );
    }

    if (state.phase === 'loading' || state.phase === 'idle') {
      return (
        <div className="w-9 h-9 rounded-md bg-[#14141F] border border-[#232333] flex items-center justify-center shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B5CF6]" />
        </div>
      );
    }

    if (state.result.status === 'loaded' && !imgError) {
      const loadedUrl = state.result.url;
      const loadedName = state.result.fileName;
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox?.(loadedUrl, loadedName);
          }}
          title={`Ampliar ${loadedName}`}
          className="w-9 h-9 rounded-md overflow-hidden border border-[#2A2A3E] hover:border-[#8B5CF6] bg-[#0A0A10] transition-colors shrink-0 cursor-pointer"
        >
          <img
            src={getThumbnailUrlForImage(loadedUrl)}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        </button>
      );
    }

    return (
      <div
        className="w-9 h-9 rounded-md bg-[#14141F] border border-[#262638] flex items-center justify-center text-[#6F718A] shrink-0"
        title={
          imgError
            ? 'No se pudo cargar la imagen. Verifica que el archivo sea público.'
            : state.result.status === 'loaded'
            ? ''
            : state.result.message
        }
      >
        <ImageOff className="w-3.5 h-3.5" />
      </div>
    );
  }

  // Preview variant inside ProductDetailDrawer
  if (needsDrive && !driveToken) {
    return (
      <div className="rounded-lg bg-[#0A0A10] border border-[#232036] p-6 flex flex-col items-center justify-center text-center gap-3">
        <div className="p-2.5 rounded-lg bg-[#1A152E] text-[#A78BFA]">
          <ImageIcon className="w-5 h-5" />
        </div>
        <div className="max-w-xs">
          <p className="text-sm font-medium text-white">
            Imagen vinculada en Drive
          </p>
          <p className="font-mono-num text-[11px] text-[#8D8FA8] mt-1 break-all">
            {trimmedRef}
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestConnectDrive}
          className="mt-1 px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Conectar Drive para ver imagen
        </button>
      </div>
    );
  }

  if (state.phase === 'loading' || state.phase === 'idle') {
    return (
      <div className="h-56 rounded-lg bg-[#0A0A10] border border-[#1E1E2C] flex flex-col items-center justify-center gap-2 text-[#9899B0]">
        <Loader2 className="w-5 h-5 animate-spin text-[#8B5CF6]" />
        <span className="text-xs">Cargando imagen desde Google Drive...</span>
        <span className="font-mono-num text-[11px] text-[#666780] max-w-[90%] truncate">
          {displayName}
        </span>
      </div>
    );
  }

  if (state.result.status === 'loaded' && !imgError) {
    const loadedUrl = state.result.url;
    const loadedName = state.result.fileName;
    return (
      <div className="space-y-2">
        <div className="relative group rounded-lg overflow-hidden border border-[#232333] bg-[#07070B]">
          <img
            src={loadedUrl}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            onClick={() => onOpenLightbox?.(loadedUrl, loadedName)}
            className="w-full max-h-72 object-contain mx-auto cursor-zoom-in"
          />
          {onOpenLightbox && (
            <button
              type="button"
              onClick={() => onOpenLightbox(loadedUrl, loadedName)}
              aria-label="Ver imagen en pantalla completa"
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-black/75 border border-white/15 text-xs font-medium text-white hover:bg-[#7C3AED] hover:border-[#8B5CF6] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Ampliar</span>
            </button>
          )}
        </div>
        <p className="font-mono-num text-[11px] text-[#7D7F98] truncate">
          {trimmedRef}
        </p>
      </div>
    );
  }

  return (
    <div className="h-44 rounded-lg bg-[#0A0A10] border border-[#262638] p-4 flex flex-col items-center justify-center text-center gap-2">
      <ImageOff className="w-5 h-5 text-[#7D7F98]" />
      <p className="text-xs text-[#C2C3D6]">
        {imgError
          ? 'No se pudo mostrar la imagen. Asegúrate de que el archivo esté compartido como público.'
          : state.result.status === 'loaded'
          ? ''
          : state.result.message}
      </p>
      <p className="font-mono-num text-[11px] text-[#666780] max-w-full truncate">
        {trimmedRef}
      </p>
      {state.result.status === 'unauthorized' && (
        <button
          type="button"
          onClick={onRequestConnectDrive}
          className="mt-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-md transition-colors cursor-pointer"
        >
          Reconectar Drive
        </button>
      )}
    </div>
  );
}
