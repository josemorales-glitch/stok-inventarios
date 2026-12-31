export type DriveImageResult =
  | { status: 'loaded'; url: string; fileId?: string; fileName: string }
  | { status: 'not_found'; message: string; fileName: string }
  | { status: 'unauthorized'; message: string; fileName: string }
  | { status: 'error'; message: string; fileName: string };

interface DriveFileEntry {
  id: string;
  name: string;
  mimeType?: string;
  parents?: string[];
}

const imageUrlCache = new Map<string, string>();
const folderIdCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<DriveImageResult>>();

const escapeDriveQueryValue = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

const parseImageRef = (
  rawRef: string,
): { folderName: string | null; fileName: string; directUrl: string | null } => {
  const trimmed = rawRef.trim();
  if (!trimmed) {
    return { folderName: null, fileName: '', directUrl: null };
  }

  // Handle full HTTP(S) URLs
  if (/^https?:\/\//i.test(trimmed)) {
    // Route Google Drive / Googleusercontent image links through our same-origin /api/image
    // endpoint so thumbnails and full previews render reliably without login or iframe blocks.
    if (
      trimmed.includes('drive.google.com') ||
      trimmed.includes('googleusercontent.com')
    ) {
      const driveMatch =
        trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{15,80})/) ||
        trimmed.match(/\/d\/([a-zA-Z0-9_-]{15,80})/) ||
        trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,80})/);
      if (driveMatch) {
        const fileId = driveMatch[1];
        return {
          folderName: null,
          fileName: fileId,
          directUrl: `/api/image?id=${encodeURIComponent(fileId)}&sz=1200`,
        };
      }
    }
    return { folderName: null, fileName: trimmed, directUrl: trimmed };
  }

  // AppSheet relative path, e.g. "ENTRADAS_Images/2.IMAGEN URL.181940.jpg"
  const normalizedPath = trimmed.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalizedPath.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return {
      folderName: parts[parts.length - 2],
      fileName: parts[parts.length - 1],
      directUrl: null,
    };
  }

  return {
    folderName: null,
    fileName: parts[0] ?? trimmed,
    directUrl: null,
  };
};

export const extractImageDisplayName = (rawRef: string): string => {
  const parsed = parseImageRef(rawRef);
  return parsed.fileName || rawRef.trim();
};

export const isDirectHttpImage = (rawRef: string): boolean => {
  return parseImageRef(rawRef).directUrl !== null;
};

export const getThumbnailUrlForImage = (url: string): string => {
  if (url.startsWith('/api/image?') && url.includes('sz=1200')) {
    return url.replace('sz=1200', 'sz=240');
  }
  return url;
};

const findFolderId = async (
  folderName: string,
  accessToken: string,
): Promise<string | null> => {
  const cacheKey = folderName.toLowerCase();
  if (folderIdCache.has(cacheKey)) {
    return folderIdCache.get(cacheKey) ?? null;
  }

  const q = `name = '${escapeDriveQueryValue(
    folderName,
  )}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q,
  )}&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as { files?: DriveFileEntry[] };
  const match = data.files?.[0]?.id ?? null;
  if (match) {
    folderIdCache.set(cacheKey, match);
  }
  return match;
};

const findDriveFile = async (
  folderName: string | null,
  fileName: string,
  accessToken: string,
): Promise<{ file: DriveFileEntry | null; unauthorized: boolean }> => {
  const escapedName = escapeDriveQueryValue(fileName);

  // If folder name is specified (AppSheet pattern like ENTRADAS_Images/2.IMAGEN URL.181940.jpg),
  // look for the folder first to avoid false matches in other AppSheet folders.
  if (folderName) {
    const folderId = await findFolderId(folderName, accessToken);
    if (folderId) {
      const qInFolder = `name = '${escapedName}' and '${folderId}' in parents and trashed = false`;
      const urlInFolder = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        qInFolder,
      )}&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,parents)`;

      const resInFolder = await fetch(urlInFolder, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (resInFolder.status === 401) {
        return { file: null, unauthorized: true };
      }
      if (resInFolder.ok) {
        const json = (await resInFolder.json()) as { files?: DriveFileEntry[] };
        if (json.files && json.files.length > 0) {
          return { file: json.files[0], unauthorized: false };
        }
      }
    }
  }

  // Fallback: exact file name anywhere in Drive / Shared Drives
  const qGlobal = `name = '${escapedName}' and trashed = false`;
  const urlGlobal = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qGlobal,
  )}&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,mimeType,parents)`;

  const resGlobal = await fetch(urlGlobal, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resGlobal.status === 401) {
    return { file: null, unauthorized: true };
  }
  if (resGlobal.ok) {
    const json = (await resGlobal.json()) as { files?: DriveFileEntry[] };
    if (json.files && json.files.length > 0) {
      return { file: json.files[0], unauthorized: false };
    }
  }

  return { file: null, unauthorized: false };
};

export const clearDriveImageCache = (): void => {
  imageUrlCache.forEach((blobUrl) => {
    if (blobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(blobUrl);
    }
  });
  imageUrlCache.clear();
  folderIdCache.clear();
  inflightRequests.clear();
};

export const resolveDriveImage = async (
  rawRef: string,
  accessToken: string | null,
): Promise<DriveImageResult> => {
  const parsed = parseImageRef(rawRef);

  if (!parsed.fileName) {
    return {
      status: 'not_found',
      message: 'Sin referencia de imagen.',
      fileName: '',
    };
  }

  if (parsed.directUrl) {
    return {
      status: 'loaded',
      url: parsed.directUrl,
      fileName: parsed.fileName,
    };
  }

  const cacheKey = rawRef.trim();
  const cachedUrl = imageUrlCache.get(cacheKey);
  if (cachedUrl) {
    return {
      status: 'loaded',
      url: cachedUrl,
      fileName: parsed.fileName,
    };
  }

  if (!accessToken) {
    return {
      status: 'unauthorized',
      message: 'Conecta Google Drive para ver esta imagen.',
      fileName: parsed.fileName,
    };
  }

  const existingPromise = inflightRequests.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<DriveImageResult> => {
    try {
      // Support raw Drive file ID extracted from a Drive link
      const looksLikeDirectId =
        /^[a-zA-Z0-9_-]{25,}$/.test(parsed.fileName) &&
        !parsed.fileName.includes('.');

      let fileId: string | null = looksLikeDirectId ? parsed.fileName : null;

      if (!fileId) {
        const lookup = await findDriveFile(
          parsed.folderName,
          parsed.fileName,
          accessToken,
        );
        if (lookup.unauthorized) {
          return {
            status: 'unauthorized',
            message: 'La sesión de Google Drive expiró.',
            fileName: parsed.fileName,
          };
        }
        fileId = lookup.file?.id ?? null;
      }

      if (!fileId) {
        return {
          status: 'not_found',
          message: `No se encontró "${parsed.fileName}" en tu Google Drive.`,
          fileName: parsed.fileName,
        };
      }

      const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        fileId,
      )}?alt=media&supportsAllDrives=true`;
      const mediaRes = await fetch(mediaUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (mediaRes.status === 401) {
        return {
          status: 'unauthorized',
          message: 'La sesión de Google Drive expiró.',
          fileName: parsed.fileName,
        };
      }

      if (!mediaRes.ok) {
        return {
          status: 'error',
          message: 'No se pudo descargar la imagen desde Google Drive.',
          fileName: parsed.fileName,
        };
      }

      const blob = await mediaRes.blob();
      const objectUrl = URL.createObjectURL(blob);
      imageUrlCache.set(cacheKey, objectUrl);

      return {
        status: 'loaded',
        url: objectUrl,
        fileId,
        fileName: parsed.fileName,
      };
    } catch {
      return {
        status: 'error',
        message: 'Error de red al cargar la imagen desde Drive.',
        fileName: parsed.fileName,
      };
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, task);
  return task;
};
