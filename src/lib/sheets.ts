import type {
  BasementQuadrantId,
  ColumnKey,
  ColumnMapping,
  EnrichedInventoryItem,
  ParsedSheetPayload,
  RawInventoryRow,
  SheetTabInfo,
  UbicacionRecord,
} from '../types/inventory';

export const DEFAULT_SPREADSHEET_ID =
  '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
export const DEFAULT_SHEET_TAB = 'existencias';
export const DEFAULT_QR_TAB = 'QR';
export const DEFAULT_UBICACIONES_TAB = 'ubicaciones';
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

const QUADRANT_IDS: BasementQuadrantId[] = [
  'sotano1',
  'sotano2',
  'sotano3',
  'sotano4',
  'sotano5',
  'sotano6',
];

const canonicalizeLocationKey = (raw: string): string =>
  normalizeText(raw)
    .replace(/\s+/g, '')
    .replace(/sontano|zontano|zotano|sotan(?!o)/g, 'sotano');

/**
 * Normalizes warehouse/basement location strings (including common typos like
 * "sontano 1", "Zontano 1", "sótano 2", "SR03", "SG04") into a canonical BasementQuadrantId.
 */
export const matchQuadrantFromText = (
  rawText: string,
): BasementQuadrantId | null => {
  const norm = normalizeText(rawText);
  if (!norm) return null;

  const compact = canonicalizeLocationKey(rawText);

  // Match explicit basement labels including spelling variants "sontano", "zontano", "zotano"
  const basementMatch = compact.match(/(?:sotano|sot)([1-6])/);
  if (basementMatch) {
    return `sotano${basementMatch[1]}` as BasementQuadrantId;
  }

  // Match rack/gaveta codes like SR01..SR06 or SG01..SG06
  const codeMatch =
    compact.match(/^(?:sr|sg)0?([1-6])$/) || compact.match(/(?:sr|sg)0?([1-6])/);
  if (codeMatch) {
    return `sotano${codeMatch[1]}` as BasementQuadrantId;
  }

  // Match standalone "s1".."s6"
  const shortMatch = norm.match(/\bs\s*([1-6])\b/);
  if (shortMatch) {
    return `sotano${shortMatch[1]}` as BasementQuadrantId;
  }

  return null;
};

/**
 * Reads the "ubicaciones" tab (ALMACEN, RACK, LOCACION) from Google Sheets.
 * "RACK" stores the location code and "ALMACEN" identifies which warehouse/zone it belongs to.
 */
export const fetchUbicaciones = async (
  tabName: string = DEFAULT_UBICACIONES_TAB,
): Promise<UbicacionRecord[] | null> => {
  try {
    const response = await fetch(
      `/api/existencias?tab=${encodeURIComponent(tabName)}&_t=${Date.now()}`,
      { cache: 'no-store' },
    );
    if (!response.ok) return null;

    const json = (await response.json()) as { values?: string[][] };
    const values = Array.isArray(json.values) ? json.values : [];
    if (values.length === 0) return [];

    // Locate the real header row (skips synthetic single-letter gviz column headers)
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

    const almacenIdx = headerRow.findIndex((h) =>
      ['almacen', 'ubicacion', 'zona', 'bodega'].some((kw) => h.includes(kw)),
    );
    const rackIdx = headerRow.findIndex((h) =>
      ['rack', 'estante', 'gaveta', 'gabeta', 'codigo'].some((kw) =>
        h.includes(kw),
      ),
    );
    const locacionIdx = headerRow.findIndex((h) =>
      ['locacion', 'posicion', 'nivel', 'detalle', 'lugar'].some((kw) =>
        h.includes(kw),
      ),
    );

    const aIdx = almacenIdx >= 0 ? almacenIdx : 0;
    const rIdx = rackIdx >= 0 ? rackIdx : 1;
    const lIdx = locacionIdx >= 0 ? locacionIdx : 2;

    const records: UbicacionRecord[] = [];
    for (const row of dataRows) {
      const almacen = String(row?.[aIdx] ?? '').trim();
      const rack = String(row?.[rIdx] ?? '').trim();
      const locacion = String(row?.[lIdx] ?? '').trim();
      if (!almacen && !rack && !locacion) continue;

      // ALMACEN column defines the warehouse/zone; only fall back to RACK/LOCACION if ALMACEN is blank
      const quadrantId =
        matchQuadrantFromText(almacen) ??
        (almacen ? null : matchQuadrantFromText(rack) ?? matchQuadrantFromText(locacion));

      records.push({
        almacen,
        rack,
        locacion,
        quadrantId,
      });
    }

    return records;
  } catch {
    return null;
  }
};

/**
 * Resolves all basement quadrants where an inventory item is located.
 * Priority:
 * 1) Match item's location code against "RACK" (or "LOCACION") in the "ubicaciones" sheet → use its "ALMACEN".
 * 2) Match item's location text against "ALMACEN" values in "ubicaciones" (handling accents/typos like "sontano 1").
 * 3) Fallback direct match against basement quadrant patterns.
 */
export const resolveItemQuadrants = (
  item: Pick<EnrichedInventoryItem, 'location'>,
  ubicaciones: UbicacionRecord[],
): BasementQuadrantId[] => {
  const raw = (item.location || '').trim();
  if (!raw) return [];

  const parts = raw
    .split(/[,;/|]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const matched = new Set<BasementQuadrantId>();

  for (const part of parts) {
    const partKey = canonicalizeLocationKey(part);
    if (!partKey) continue;

    let hitFromSheet = false;

    // 1) Look up by RACK code or LOCACION inside the "ubicaciones" sheet first
    for (const u of ubicaciones) {
      if (!u.quadrantId) continue;
      const rackKey = canonicalizeLocationKey(u.rack);
      const locKey = canonicalizeLocationKey(u.locacion);
      if (
        (rackKey && (partKey === rackKey || partKey.includes(rackKey))) ||
        (locKey && (partKey === locKey || partKey.includes(locKey)))
      ) {
        matched.add(u.quadrantId);
        hitFromSheet = true;
      }
    }

    // 2) Match directly against ALMACEN names declared in "ubicaciones"
    if (!hitFromSheet) {
      for (const u of ubicaciones) {
        if (!u.quadrantId) continue;
        const almacenKey = canonicalizeLocationKey(u.almacen);
        if (
          almacenKey &&
          (partKey === almacenKey ||
            partKey.includes(almacenKey) ||
            almacenKey.includes(partKey))
        ) {
          matched.add(u.quadrantId);
          hitFromSheet = true;
        }
      }
    }

    // 3) Fallback regex (covers typos like "sontano 1" even if ubicaciones is still loading)
    if (!hitFromSheet) {
      const direct = matchQuadrantFromText(part);
      if (direct) {
        matched.add(direct);
      }
    }
  }

  return QUADRANT_IDS.filter((id) => matched.has(id));
};

export interface GroupedUbicacion {
  key: string;
  label: string;
  quadrantId: BasementQuadrantId | null;
  racks: Array<{ rack: string; locacion: string }>;
}

export interface GroupedWarehouse {
  key: string;
  label: string;
  isPrincipal3D: boolean;
  locations: GroupedUbicacion[];
}

/**
 * Extracts a shared warehouse prefix from an ALMACEN name so entries that start
 * with the same base name (e.g. "sotano1", "sotano2", "bodega 1", "bodega 2")
 * are automatically grouped into the same warehouse.
 */
export const getWarehousePrefixKey = (rawName: string): string => {
  const norm = normalizeText(rawName).replace(/sontano|zontano|zotano|sotan(?!o)/g, 'sotano');
  if (!norm) return '';

  // Remove trailing numeric identifiers (e.g. "sotano 1" -> "sotano", "nave2" -> "nave")
  const stripped = norm
    .replace(/\b\d+\b/g, ' ')
    .replace(/(\D)\d+$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped) {
    // Use the first significant word/prefix when names share the same starting token
    return stripped.split(' ')[0];
  }
  return norm.replace(/\s+/g, '');
};

export const formatUbicacionDisplayName = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return 'Sin nombre';
  const key = canonicalizeLocationKey(trimmed);
  const sotMatch = key.match(/^sotano([1-6])$/);
  if (sotMatch) return `Sótano ${sotMatch[1]}`;

  // Capitalize neatly while inserting a space before trailing numbers
  const spaced = trimmed
    .replace(/[_-]+/g, ' ')
    .replace(/([a-zA-ZáéíóúÁÉÍÓÚñÑ])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  return spaced.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
};

const formatWarehousePrefixLabel = (prefixKey: string, isPrincipal3D: boolean): string => {
  if (isPrincipal3D && prefixKey === 'sotano') return 'Bodega Principal (Sótano)';
  return prefixKey.charAt(0).toUpperCase() + prefixKey.slice(1);
};

/**
 * Deduplicates rows from "ubicaciones" that share the same ALMACEN name and
 * groups unique locations sharing the same starting prefix into one warehouse.
 * Example: 8 rows (sotano1..sotano4 x SR/SG) -> 1 warehouse ("Sótano") with 4 unique locations.
 */
export const groupUbicacionesByWarehouse = (
  ubicaciones: UbicacionRecord[],
): GroupedWarehouse[] => {
  const warehouseMap = new Map<
    string,
    {
      key: string;
      isPrincipal3D: boolean;
      locMap: Map<string, GroupedUbicacion>;
    }
  >();

  for (const rec of ubicaciones) {
    const rawAlmacen = rec.almacen.trim();
    if (!rawAlmacen && !rec.quadrantId) continue;

    const locKey = rec.quadrantId ?? canonicalizeLocationKey(rawAlmacen);
    if (!locKey) continue;

    const isPrincipalLoc = rec.quadrantId !== null;
    const prefixKey = isPrincipalLoc
      ? 'sotano'
      : getWarehousePrefixKey(rawAlmacen) || locKey;

    if (!warehouseMap.has(prefixKey)) {
      warehouseMap.set(prefixKey, {
        key: prefixKey,
        isPrincipal3D: isPrincipalLoc,
        locMap: new Map(),
      });
    }

    const wh = warehouseMap.get(prefixKey)!;
    if (isPrincipalLoc) wh.isPrincipal3D = true;

    if (!wh.locMap.has(locKey)) {
      wh.locMap.set(locKey, {
        key: locKey,
        label: formatUbicacionDisplayName(rec.quadrantId ?? rawAlmacen),
        quadrantId: rec.quadrantId,
        racks: [],
      });
    }

    const loc = wh.locMap.get(locKey)!;
    const rackClean = rec.rack.trim();
    const locClean = rec.locacion.trim();
    if (rackClean || locClean) {
      const rackSig = `${canonicalizeLocationKey(rackClean)}|${canonicalizeLocationKey(locClean)}`;
      const exists = loc.racks.some(
        (r) => `${canonicalizeLocationKey(r.rack)}|${canonicalizeLocationKey(r.locacion)}` === rackSig,
      );
      if (!exists) {
        loc.racks.push({ rack: rackClean, locacion: locClean });
      }
    }
  }

  // Ensure the 4 basement quadrants always exist under the principal 3D warehouse
  if (!warehouseMap.has('sotano')) {
    warehouseMap.set('sotano', {
      key: 'sotano',
      isPrincipal3D: true,
      locMap: new Map(),
    });
  }
  const principalWh = warehouseMap.get('sotano')!;
  for (const qId of QUADRANT_IDS) {
    if (!principalWh.locMap.has(qId)) {
      principalWh.locMap.set(qId, {
        key: qId,
        label: formatUbicacionDisplayName(qId),
        quadrantId: qId,
        racks: [],
      });
    }
  }

  const warehouses: GroupedWarehouse[] = Array.from(warehouseMap.values()).map((wh) => {
    const locations = Array.from(wh.locMap.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'es', { numeric: true }),
    );
    return {
      key: wh.key,
      label: formatWarehousePrefixLabel(wh.key, wh.isPrincipal3D),
      isPrincipal3D: wh.isPrincipal3D,
      locations,
    };
  });

  // Always keep principal 3D warehouse first
  return warehouses.sort((a, b) => {
    if (a.isPrincipal3D !== b.isPrincipal3D) return a.isPrincipal3D ? -1 : 1;
    return a.label.localeCompare(b.label, 'es');
  });
};

/**
 * Matches inventory items belonging to a specific grouped location (by ALMACEN key,
 * RACK code, or LOCACION value).
 */
export const itemMatchesGroupedLocation = (
  item: Pick<EnrichedInventoryItem, 'location'>,
  loc: GroupedUbicacion,
): boolean => {
  const raw = (item.location || '').trim();
  if (!raw) return false;
  const parts = raw
    .split(/[,;/|]+/)
    .map((p) => canonicalizeLocationKey(p))
    .filter(Boolean);

  for (const partKey of parts) {
    if (partKey === loc.key || partKey.includes(loc.key)) {
      return true;
    }
    for (const r of loc.racks) {
      const rackKey = canonicalizeLocationKey(r.rack);
      const lKey = canonicalizeLocationKey(r.locacion);
      if (
        (rackKey && (partKey === rackKey || partKey.includes(rackKey))) ||
        (lKey && (partKey === lKey || partKey.includes(lKey)))
      ) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Returns unique warehouse names (ALMACEN column) added in the "ubicaciones" sheet
 * beyond the 4 basement quadrants (sotano1..sotano4) of Bodega Principal.
 */
export const getExtraAlmacenesFromUbicaciones = (
  ubicaciones: UbicacionRecord[],
): Array<{ key: string; label: string; records: UbicacionRecord[] }> => {
  const map = new Map<string, { key: string; label: string; records: UbicacionRecord[] }>();
  for (const u of ubicaciones) {
    if (u.quadrantId !== null) continue;
    const rawAlmacen = u.almacen.trim();
    if (!rawAlmacen) continue;
    const key = canonicalizeLocationKey(rawAlmacen);
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, { key, label: rawAlmacen, records: [] });
    }
    map.get(key)!.records.push(u);
  }
  return Array.from(map.values());
};

/**
 * Matches inventory items belonging to a specific extra ALMACEN (from "ubicaciones" sheet)
 * via its RACK codes, LOCACION codes, or ALMACEN name.
 */
export const itemMatchesExtraAlmacen = (
  item: Pick<EnrichedInventoryItem, 'location'>,
  almacenKey: string,
  records: UbicacionRecord[],
): boolean => {
  const raw = (item.location || '').trim();
  if (!raw) return false;
  const parts = raw
    .split(/[,;/|]+/)
    .map((p) => canonicalizeLocationKey(p))
    .filter(Boolean);

  for (const partKey of parts) {
    if (partKey === almacenKey || partKey.includes(almacenKey)) {
      return true;
    }
    for (const u of records) {
      const rackKey = canonicalizeLocationKey(u.rack);
      const locKey = canonicalizeLocationKey(u.locacion);
      if (
        (rackKey && (partKey === rackKey || partKey.includes(rackKey))) ||
        (locKey && (partKey === locKey || partKey.includes(locKey)))
      ) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Matches rack/gaveta entries from the "ubicaciones" table referenced by an item's location text.
 */
export const resolveItemRackMatches = (
  item: Pick<EnrichedInventoryItem, 'location'>,
  ubicaciones: UbicacionRecord[],
): string[] => {
  const rawNorm = canonicalizeLocationKey(item.location || '');
  if (!rawNorm) return [];

  const matches: string[] = [];
  for (const u of ubicaciones) {
    const rackNorm = canonicalizeLocationKey(u.rack);
    const locNorm = canonicalizeLocationKey(u.locacion);
    if (rackNorm && rawNorm.includes(rackNorm)) {
      matches.push(u.rack);
    } else if (locNorm && rawNorm.includes(locNorm)) {
      matches.push(u.locacion);
    }
  }
  return Array.from(new Set(matches));
};
