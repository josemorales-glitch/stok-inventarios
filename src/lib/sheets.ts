import type {
  ColumnKey,
  ColumnMapping,
  ParsedSheetPayload,
  RawInventoryRow,
  SheetTabInfo,
} from '../types/inventory';

export const DEFAULT_SPREADSHEET_ID =
  '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
export const DEFAULT_SHEET_TAB = 'existencias';
export const DEFAULT_QR_TAB = 'QR';
export const SPREADSHEET_EDIT_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit`;

export type SheetsErrorCode =
  | 'SHEET_PRIVATE'
  | 'NOT_FOUND'
  | 'EMPTY'
  | 'NETWORK';

export class SheetsError extends Error {
  code: SheetsErrorCode;
  spreadsheetUrl?: string;

  constructor(
    code: SheetsErrorCode,
    message: string,
    spreadsheetUrl?: string,
  ) {
    super(message);
    this.name = 'SheetsError';
    this.code = code;
    this.spreadsheetUrl = spreadsheetUrl;
  }
}

export const normalizeText = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const parseNumericValue = (raw: string | undefined): number | null => {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const cleaned = trimmed
    .replace(/mxn|usd|eur|pzas?|uds?|kg|lts?|m2|m3/gi, '')
    .replace(/[$€£\s]/g, '');

  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length > 2) {
      normalized = cleaned.replace(/,/g, '');
    } else if (parts[1]?.length === 3 && parts[0].length >= 1) {
      normalized = cleaned.replace(',', '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
};

const COLUMN_KEYWORDS: Record<ColumnKey, string[]> = {
  sku: [
    'sku',
    'codigo',
    'clave',
    'cod',
    'id producto',
    'part',
    'parte',
    'referencia',
    'ref',
    'modelo',
    'cve',
    'item code',
    'barcode',
    'ean',
    'upc',
  ],
  name: [
    'producto',
    'descripcion',
    'nombre',
    'articulo',
    'material',
    'concepto',
    'item',
    'mercancia',
    'detalle',
    'title',
  ],
  category: [
    'categoria',
    'linea',
    'familia',
    'grupo',
    'tipo',
    'departamento',
    'depto',
    'marca',
    'clase',
    'segmento',
    'rubro',
    'subcategoria',
    'division',
  ],
  stock: [
    'existencia',
    'existencias',
    'stock actual',
    'stock',
    'cantidad',
    'disponible',
    'inventario',
    'qty',
    'unidades',
    'saldo',
    'fisico',
    'cant disp',
    'cant',
    'en almacen',
    'en stock',
  ],
  unit: [
    'unidad',
    'um',
    'u m',
    'medida',
    'presentacion',
    'empaque',
    'unit',
    'uom',
  ],
  price: [
    'precio unitario',
    'costo unitario',
    'precio',
    'costo',
    'valor unitario',
    'p u',
    'pu',
    'tarifa',
    'importe',
    'price',
    'cost',
  ],
  location: [
    'ubicacion',
    'almacen',
    'bodega',
    'pasillo',
    'rack',
    'zona',
    'estante',
    'sucursal',
    'cedis',
    'nave',
    'posicion',
    'location',
    'warehouse',
  ],
  image: [
    'imagen url',
    'url imagen',
    'imagen',
    'foto',
    'fotografia',
    'image url',
    'image',
    'photo',
    'img',
    'archivo imagen',
    'ruta imagen',
  ],
  sheetMin: [
    'stock minimo',
    'minimo',
    'min',
    'punto reorden',
    'reorden',
    'nivel minimo',
    'min stock',
    'seguridad',
  ],
  sheetMax: [
    'stock maximo',
    'maximo',
    'max',
    'capacidad',
    'nivel maximo',
    'max stock',
    'tope',
  ],
};

export const autoDetectColumns = (
  headers: string[],
  rows: RawInventoryRow[],
): ColumnMapping => {
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    norm: normalizeText(h),
  }));

  const used = new Set<string>();

  const pickBest = (key: ColumnKey, preferNumeric = false): string | null => {
    const keywords = COLUMN_KEYWORDS[key];
    let bestHeader: string | null = null;
    let bestScore = 0;

    for (const h of normalizedHeaders) {
      if (used.has(h.original) || !h.norm) continue;
      let score = 0;

      for (let i = 0; i < keywords.length; i++) {
        const kw = keywords[i];
        const weight = keywords.length - i;
        if (h.norm === kw) {
          score = Math.max(score, 100 + weight);
        } else if (
          h.norm.startsWith(`${kw} `) ||
          h.norm.endsWith(` ${kw}`) ||
          h.norm.includes(` ${kw} `)
        ) {
          score = Math.max(score, 70 + weight);
        } else if (h.norm.includes(kw)) {
          score = Math.max(score, 45 + weight);
        }
      }

      if (score > 0 && preferNumeric && rows.length > 0) {
        const sample = rows.slice(0, Math.min(20, rows.length));
        const numericHits = sample.filter(
          (r) => parseNumericValue(r.cells[h.original]) !== null,
        ).length;
        const ratio = numericHits / sample.length;
        if (ratio >= 0.5) score += 20;
        else if (ratio === 0) score -= 40;
      }

      if (score > bestScore) {
        bestScore = score;
        bestHeader = h.original;
      }
    }

    if (bestHeader && bestScore >= 35) {
      used.add(bestHeader);
      return bestHeader;
    }
    return null;
  };

  const stock = pickBest('stock', true);
  const sheetMin = pickBest('sheetMin', true);
  const sheetMax = pickBest('sheetMax', true);
  const sku = pickBest('sku', false);
  const image = pickBest('image', false);
  const name = pickBest('name', false);
  const category = pickBest('category', false);
  const location = pickBest('location', false);
  const unit = pickBest('unit', false);
  const price = pickBest('price', true);

  let finalStock = stock;
  if (!finalStock && rows.length > 0) {
    const numericCandidate = headers.find((h) => {
      if (used.has(h)) return false;
      const sample = rows.slice(0, Math.min(20, rows.length));
      const nonEmpty = sample.filter((r) => (r.cells[h] ?? '').trim() !== '');
      if (nonEmpty.length === 0) return false;
      const numeric = nonEmpty.filter(
        (r) => parseNumericValue(r.cells[h]) !== null,
      );
      return numeric.length / nonEmpty.length >= 0.8;
    });
    if (numericCandidate) {
      finalStock = numericCandidate;
      used.add(numericCandidate);
    }
  }

  let finalName = name;
  if (!finalName) {
    const textCandidate = headers.find(
      (h) => !used.has(h) && h !== sku && h !== finalStock,
    );
    if (textCandidate) {
      finalName = textCandidate;
    }
  }

  return {
    sku,
    name: finalName,
    category,
    stock: finalStock,
    unit,
    price,
    location,
    image,
    sheetMin,
    sheetMax,
  };
};

const detectHeaderRowIndex = (values: string[][]): number => {
  const limit = Math.min(values.length, 10);
  let bestIdx = 0;
  let bestScore = -1;

  const allKeywords = Object.values(COLUMN_KEYWORDS).flat();

  for (let i = 0; i < limit; i++) {
    const row = values[i] || [];
    const nonEmpty = row.map((c) => String(c ?? '').trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;

    let keywordMatches = 0;
    for (const cell of nonEmpty) {
      const norm = normalizeText(cell);
      if (allKeywords.some((kw) => norm === kw || norm.includes(kw))) {
        keywordMatches++;
      }
    }

    const numericCells = nonEmpty.filter(
      (cell) => parseNumericValue(cell) !== null,
    ).length;
    const textCells = nonEmpty.length - numericCells;

    const score = keywordMatches * 10 + textCells * 2 + nonEmpty.length;
    if (score > bestScore && textCells >= 1) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
};

const makeUniqueHeaders = (rawHeaders: string[]): string[] => {
  const counts = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = String(raw ?? '').trim() || `Columna ${idx + 1}`;
    const prev = counts.get(base) ?? 0;
    counts.set(base, prev + 1);
    return prev === 0 ? base : `${base} (${prev + 1})`;
  });
};

export const fetchInventoryDirect = async (
  tabName: string = DEFAULT_SHEET_TAB,
): Promise<ParsedSheetPayload> => {
  let response: Response;
  try {
    response = await fetch(
      `/api/existencias?tab=${encodeURIComponent(tabName)}&_t=${Date.now()}`,
      { cache: 'no-store' },
    );
  } catch {
    throw new SheetsError(
      'NETWORK',
      'No se pudo conectar con el servidor de consulta. Intenta nuevamente.',
      SPREADSHEET_EDIT_URL,
    );
  }

  let json: {
    code?: SheetsErrorCode;
    message?: string;
    spreadsheetUrl?: string;
    spreadsheetId?: string;
    spreadsheetTitle?: string;
    activeTab?: string;
    values?: string[][];
    fetchedAt?: string;
  };

  try {
    json = await response.json();
  } catch {
    throw new SheetsError(
      'NETWORK',
      'La respuesta de Google Sheets no tuvo el formato esperado.',
      SPREADSHEET_EDIT_URL,
    );
  }

  if (!response.ok) {
    throw new SheetsError(
      json.code ?? (response.status === 403 ? 'SHEET_PRIVATE' : 'NETWORK'),
      json.message ?? 'No fue posible consultar la hoja existencias.',
      json.spreadsheetUrl ?? SPREADSHEET_EDIT_URL,
    );
  }

  const rawValues: string[][] = Array.isArray(json.values) ? json.values : [];
  const activeTab = json.activeTab ?? tabName;
  const tabs: SheetTabInfo[] = [
    {
      sheetId: 0,
      title: activeTab,
      rowCount: rawValues.length,
      columnCount: rawValues[0]?.length ?? 0,
    },
  ];

  if (rawValues.length === 0) {
    return {
      spreadsheetId: json.spreadsheetId ?? DEFAULT_SPREADSHEET_ID,
      spreadsheetTitle: json.spreadsheetTitle ?? 'STOK SUMMA IGNIS',
      activeTab,
      tabs,
      headers: [],
      rows: [],
      detectedMapping: {
        sku: null,
        name: null,
        category: null,
        stock: null,
        unit: null,
        price: null,
        location: null,
        image: null,
        sheetMin: null,
        sheetMax: null,
      },
      fetchedAt: json.fetchedAt ? new Date(json.fetchedAt) : new Date(),
    };
  }

  const headerIdx = detectHeaderRowIndex(rawValues);
  const rawHeaderRow = rawValues[headerIdx] || [];
  const dataRowsRaw = rawValues.slice(headerIdx + 1);

  let colCount = rawHeaderRow.length;
  for (const r of dataRowsRaw) {
    if (r.length > colCount) colCount = r.length;
  }

  const paddedHeaders = Array.from({ length: colCount }, (_, i) =>
    rawHeaderRow[i] !== undefined ? String(rawHeaderRow[i]) : '',
  );
  const uniqueHeaders = makeUniqueHeaders(paddedHeaders);

  const activeColIndices = uniqueHeaders
    .map((h, i) => ({ h, i, rawH: paddedHeaders[i].trim() }))
    .filter(({ i, rawH }) => {
      if (rawH !== '') return true;
      return dataRowsRaw.some((r) => String(r[i] ?? '').trim() !== '');
    });

  const headers = activeColIndices.map((c) => c.h);

  const rows: RawInventoryRow[] = [];
  dataRowsRaw.forEach((rawRow, offset) => {
    const hasAnyValue = activeColIndices.some(
      ({ i }) => String(rawRow[i] ?? '').trim() !== '',
    );
    if (!hasAnyValue) return;

    const cells: Record<string, string> = {};
    activeColIndices.forEach(({ h, i }) => {
      cells[h] = rawRow[i] !== undefined ? String(rawRow[i]).trim() : '';
    });

    const rowIndex = headerIdx + 2 + offset;
    rows.push({
      rowIndex,
      id: `row-${rowIndex}`,
      cells,
    });
  });

  const detectedMapping = autoDetectColumns(headers, rows);

  return {
    spreadsheetId: json.spreadsheetId ?? DEFAULT_SPREADSHEET_ID,
    spreadsheetTitle: json.spreadsheetTitle ?? 'STOK SUMMA IGNIS',
    activeTab,
    tabs,
    headers,
    rows,
    detectedMapping,
    fetchedAt: json.fetchedAt ? new Date(json.fetchedAt) : new Date(),
  };
};

export interface QrCatalogInfo {
  totalSkus: number;
  maxBySku: Record<string, number>;
  minBySku: Record<string, number>;
}

/**
 * Reads the "QR" catalog tab to obtain:
 * - totalSkus: unique catalog product count
 * - maxBySku: per-SKU maximum stock taken from the "cantidad" column
 * - minBySku: per-SKU minimum stock taken from the "empresa" column
 */
export const fetchQrCatalogInfo = async (
  tabName: string = DEFAULT_QR_TAB,
): Promise<QrCatalogInfo | null> => {
  try {
    const response = await fetch(
      `/api/existencias?tab=${encodeURIComponent(tabName)}&_t=${Date.now()}`,
      { cache: 'no-store' },
    );
    if (!response.ok) return null;

    const json = (await response.json()) as { values?: string[][] };
    const values = Array.isArray(json.values) ? json.values : [];
    if (values.length === 0) return { totalSkus: 0, maxBySku: {}, minBySku: {} };

    // Locate the real header row (skips synthetic single-letter gviz column headers like A, B, C...)
    let headerIdx = 0;
    for (let i = 0; i < Math.min(values.length, 5); i++) {
      const row = values[i] || [];
      const nonEmpty = row.map((c) => String(c ?? '').trim()).filter(Boolean);
      const isSyntheticLetters =
        nonEmpty.length > 0 && nonEmpty.every((c) => /^[A-Z]{1,2}$/.test(c));
      if (!isSyntheticLetters && nonEmpty.length > 0) {
        headerIdx = i;
        break;
      }
    }

    const headerRow = (values[headerIdx] || []).map((h) =>
      normalizeText(String(h ?? '')),
    );
    const dataRows = values.slice(headerIdx + 1);

    const skuIdx = headerRow.findIndex(
      (h) => h === 'sku' || h === 'codigo' || h === 'clave',
    );
    const maxIdx = headerRow.findIndex(
      (h) => h === 'cantidad' || h === 'maximo' || h === 'max',
    );
    const minIdx = headerRow.findIndex(
      (h) => h === 'empresa' || h === 'minimo' || h === 'min',
    );

    const maxBySku: Record<string, number> = {};
    const minBySku: Record<string, number> = {};

    if (skuIdx >= 0) {
      const uniqueSkus = new Set<string>();
      for (const row of dataRows) {
        const rawSku = String(row?.[skuIdx] ?? '').trim();
        if (!rawSku) continue;
        const skuKey = rawSku.toLowerCase();
        uniqueSkus.add(skuKey);

        if (maxIdx >= 0) {
          const parsedMax = parseNumericValue(String(row?.[maxIdx] ?? ''));
          if (parsedMax !== null && parsedMax > 0) {
            maxBySku[skuKey] = parsedMax;
          }
        }
        if (minIdx >= 0) {
          const parsedMin = parseNumericValue(String(row?.[minIdx] ?? ''));
          if (parsedMin !== null && parsedMin >= 0) {
            minBySku[skuKey] = parsedMin;
          }
        }
      }
      return { totalSkus: uniqueSkus.size, maxBySku, minBySku };
    }

    const totalSkus = dataRows.filter((row) =>
      (row || []).some((c) => String(c ?? '').trim() !== ''),
    ).length;
    return { totalSkus, maxBySku, minBySku };
  } catch {
    return null;
  }
};

