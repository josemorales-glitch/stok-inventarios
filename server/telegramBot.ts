import crypto from 'node:crypto';

export const SPREADSHEET_ID = '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
const SAFE_TAB_PATTERN = /^[a-zA-Z0-9_\- áéíóúÁÉÍÓÚñÑ.]{1,64}$/;

interface GvizCol {
  id?: string;
  label?: string;
}

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string | null;
}

interface GvizRow {
  c?: Array<GvizCell | null>;
}

interface GvizResponse {
  status?: string;
  table?: {
    cols?: GvizCol[];
    rows?: GvizRow[];
  };
}

export interface SheetTable {
  headers: string[];
  rows: string[][];
}

export interface ExistenciaMatch {
  sku: string;
  name: string;
  category: string;
  stock: number;
  rawLocation: string;
  resolvedLocation: string;
  rackCode: string | null;
  min: number | null;
  max: number | null;
  status: 'disponible' | 'bajo' | 'agotado';
}

export interface CatalogMatch {
  sku: string;
  name: string;
  category: string;
}

export interface BotQueryResult {
  kind: 'help' | 'stock_summary' | 'location' | 'search' | 'empty';
  query: string;
  normalizedTerms: string[];
  existenciasMatches: ExistenciaMatch[];
  catalogOnlyMatches: CatalogMatch[];
  totalSkus: number;
  totalUnits: number;
  replyText: string;
  replyHtml: string;
}

const parseGvizJsonText = (rawText: string): GvizResponse | null => {
  const startIdx = rawText.indexOf('{');
  const endIdx = rawText.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;
  try {
    return JSON.parse(rawText.slice(startIdx, endIdx + 1)) as GvizResponse;
  } catch {
    return null;
  }
};

const formatGvizCell = (cell: GvizCell | null | undefined): string => {
  if (!cell) return '';
  if (typeof cell.f === 'string' && cell.f.trim() !== '') return cell.f.trim();
  if (cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? String(cell.v) : '';
  if (typeof cell.v === 'boolean') return cell.v ? 'TRUE' : 'FALSE';
  return '';
};

const stripAccents = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const normalizeHeaderKey = (value: string): string =>
  stripAccents(value).replace(/[^a-z0-9]/g, '');

const parseNumeric = (raw: string): number | null => {
  const cleaned = raw.replace(/[^0-9,.-]/g, '').trim();
  if (!cleaned) return null;
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.replace(/,/g, '')
      : cleaned.includes(',')
      ? cleaned.replace(',', '.')
      : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
};

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const isSyntheticHeaderRow = (headers: string[]): boolean =>
  headers.length > 0 && headers.every((h) => /^[A-Z]{1,3}$/.test(h.trim()));

export async function fetchSheetTab(tabName: string): Promise<SheetTable> {
  const tab = SAFE_TAB_PATTERN.test(tabName) ? tabName : 'existencias';
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
    tab,
  )}`;

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
      Accept: 'application/json,text/plain;q=0.9,*/*;q=0.1',
    },
  });

  if (!response.ok) {
    throw new Error(`No se pudo consultar la pestaña ${tab}.`);
  }

  const text = await response.text();
  const gviz = parseGvizJsonText(text);
  if (!gviz || gviz.status === 'error' || !gviz.table) {
    throw new Error(`Respuesta inválida de la pestaña ${tab}.`);
  }

  const cols = Array.isArray(gviz.table.cols) ? gviz.table.cols : [];
  const rowsRaw = Array.isArray(gviz.table.rows) ? gviz.table.rows : [];

  const gvizHeaders = cols.map((col, idx) =>
    typeof col.label === 'string' && col.label.trim() !== ''
      ? col.label.trim()
      : col.id || `Columna ${idx + 1}`,
  );
  const dataRows = rowsRaw.map((row) => {
    const cells = Array.isArray(row.c) ? row.c : [];
    return cols.map((_col, idx) => formatGvizCell(cells[idx]));
  });

  // Tabs like "ubicaciones" and "QR" put their real headers in dataRows[0] when gviz returns A, B, C...
  if (isSyntheticHeaderRow(gvizHeaders) && dataRows.length > 0) {
    return {
      headers: dataRows[0].map((h, i) => h || gvizHeaders[i] || `Columna ${i + 1}`),
      rows: dataRows.slice(1),
    };
  }

  return { headers: gvizHeaders, rows: dataRows };
}

const findColIndex = (headers: string[], candidates: string[]): number => {
  const normHeaders = headers.map(normalizeHeaderKey);
  for (const cand of candidates) {
    const normCand = normalizeHeaderKey(cand);
    const exact = normHeaders.indexOf(normCand);
    if (exact !== -1) return exact;
  }
  for (const cand of candidates) {
    const normCand = normalizeHeaderKey(cand);
    const partial = normHeaders.findIndex((h) => h.includes(normCand));
    if (partial !== -1) return partial;
  }
  return -1;
};

const canonicalizeLocationKey = (raw: string): string =>
  stripAccents(raw)
    .replace(/sontano|zontano|zotano|sotan(?!o)/g, 'sotano')
    .replace(/[^a-z0-9]/g, '');

const formatLocationDisplay = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return 'Sin ubicación asignada';
  const key = canonicalizeLocationKey(trimmed);
  const sotanoMatch = key.match(/^sotano(\d+)$/);
  if (sotanoMatch) {
    return `Sótano ${sotanoMatch[1]}`;
  }
  return trimmed.replace(/\s+/g, ' ');
};

interface UbicacionEntry {
  almacen: string;
  rack: string;
  locacion: string;
}

const buildUbicacionLookups = (table: SheetTable) => {
  const almacenIdx = findColIndex(table.headers, ['almacen', 'bodega']);
  const rackIdx = findColIndex(table.headers, ['rack', 'codigo', 'gaveta']);
  const locacionIdx = findColIndex(table.headers, ['locacion', 'ubicacion', 'zona']);

  const entries: UbicacionEntry[] = [];
  const byRack = new Map<string, UbicacionEntry>();
  const byAlmacen = new Map<string, UbicacionEntry[]>();

  for (const row of table.rows) {
    const almacen = almacenIdx >= 0 ? (row[almacenIdx] ?? '').trim() : '';
    const rack = rackIdx >= 0 ? (row[rackIdx] ?? '').trim() : '';
    const locacion = locacionIdx >= 0 ? (row[locacionIdx] ?? '').trim() : '';
    if (!almacen && !rack && !locacion) continue;

    const entry: UbicacionEntry = { almacen, rack, locacion };
    entries.push(entry);

    if (rack) byRack.set(canonicalizeLocationKey(rack), entry);
    if (locacion) byRack.set(canonicalizeLocationKey(locacion), entry);
    if (almacen) {
      const aKey = canonicalizeLocationKey(almacen);
      const list = byAlmacen.get(aKey) ?? [];
      list.push(entry);
      byAlmacen.set(aKey, list);
    }
  }

  return { entries, byRack, byAlmacen };
};

const SPANISH_STOPWORDS = new Set([
  'hay',
  'tienes',
  'tiene',
  'tienen',
  'tenemos',
  'contamos',
  'existencia',
  'existencias',
  'stock',
  'disponible',
  'disponibles',
  'disponibilidad',
  'donde',
  'esta',
  'estan',
  'encuentra',
  'encuentran',
  'ubicacion',
  'ubicado',
  'queda',
  'quedan',
  'buscar',
  'busca',
  'dime',
  'dices',
  'podrias',
  'puedes',
  'decir',
  'saber',
  'quiero',
  'necesito',
  'material',
  'producto',
  'pieza',
  'articulo',
  'almacen',
  'bodega',
  'del',
  'de',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'en',
  'con',
  'por',
  'para',
  'porfa',
  'favor',
  'hola',
  'buenas',
  'buenos',
  'dias',
  'tardes',
  'noches',
  'me',
  'si',
  'nos',
  'algo',
  'algun',
  'alguna',
  'cuanto',
  'cuantos',
  'cuanta',
  'cuantas',
  'que',
  'es',
  'son',
]);

export const extractSearchTerms = (rawQuery: string): string[] => {
  const cleaned = stripAccents(rawQuery)
    .replace(/[¿?¡!,.;:()[\]{}"'`]+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 1);

  const meaningful = tokens.filter((t) => !SPANISH_STOPWORDS.has(t));
  // Preserve short numbers / codes if everything was stripped
  return meaningful.length > 0 ? meaningful : tokens;
};

const scoreTextMatch = (haystack: string, rawSku: string, terms: string[], fullQuery: string): number => {
  const normHay = stripAccents(haystack);
  const normSku = stripAccents(rawSku).trim();
  const normFull = stripAccents(fullQuery).trim();

  if (!normFull && terms.length === 0) return 0;

  let score = 0;
  if (normSku && normFull && normSku === normFull) score += 200;
  if (normSku && terms.some((t) => normSku === t)) score += 140;
  if (normSku && terms.some((t) => t.length >= 2 && normSku.includes(t))) score += 60;
  if (normFull.length >= 2 && normHay.includes(normFull)) score += 50;

  let matchedCount = 0;
  for (const term of terms) {
    if (normHay.includes(term)) {
      matchedCount += 1;
      score += term.length >= 4 ? 20 : 12;
    }
  }

  if (terms.length > 1 && matchedCount === terms.length) {
    score += 45;
  }

  return matchedCount > 0 || score > 0 ? score : 0;
};

export async function queryInventory(rawInput: string): Promise<BotQueryResult> {
  const rawQuery = rawInput.trim().slice(0, 160);
  const lower = stripAccents(rawQuery);

  // Help / Start command
  if (
    !rawQuery ||
    /^\/(start|ayuda|help)(@\w+)?\b/.test(lower) ||
    /^(hola|buenas|buenos dias|buenas tardes|buenas noches)[!.\s]*$/.test(lower)
  ) {
    const replyText = [
      'Bot de Almacén STOK SUMMA IGNIS',
      '',
      'Pregúntame por cualquier material, SKU o ubicación y te digo si hay existencia y dónde está:',
      '• ¿Hay nozzle?',
      '• ¿Tienes 436361?',
      '• Dónde está relay',
      '• /stock — Resumen de productos en almacén',
      '• /ubicacion sotano 1 — Ver lo que hay en una zona',
    ].join('\n');

    const replyHtml = [
      '<b>Bot de Almacén STOK SUMMA IGNIS</b>',
      '',
      'Pregúntame por cualquier material, SKU o ubicación y te digo si hay existencia y dónde está:',
      '• <code>¿Hay nozzle?</code>',
      '• <code>¿Tienes 436361?</code>',
      '• <code>Dónde está relay</code>',
      '• <code>/stock</code> — Resumen de productos en almacén',
      '• <code>/ubicacion sotano 1</code> — Ver lo que hay en una zona',
    ].join('\n');

    return {
      kind: 'help',
      query: rawQuery,
      normalizedTerms: [],
      existenciasMatches: [],
      catalogOnlyMatches: [],
      totalSkus: 0,
      totalUnits: 0,
      replyText,
      replyHtml,
    };
  }

  const [existenciasTable, ubicacionesTable, qrTable] = await Promise.all([
    fetchSheetTab('existencias'),
    fetchSheetTab('ubicaciones').catch(() => ({ headers: [], rows: [] })),
    fetchSheetTab('QR').catch(() => ({ headers: [], rows: [] })),
  ]);

  const { byRack } = buildUbicacionLookups(ubicacionesTable);

  // Parse QR catalog for min/max and catalog-only lookups
  const qrSkuIdx = findColIndex(qrTable.headers, ['sku', 'codigo', 'id']);
  const qrBarcodeIdx = findColIndex(qrTable.headers, ['qr', 'barcode']);
  const qrNameIdx = findColIndex(qrTable.headers, ['descripcion', 'producto', 'nombre']);
  const qrCatIdx = findColIndex(qrTable.headers, ['categoria', 'grupo']);
  const qrMaxIdx = findColIndex(qrTable.headers, ['cantidad', 'maximo', 'max']);
  const qrMinIdx = findColIndex(qrTable.headers, ['empresa', 'minimo', 'min']);

  const qrMaxBySku = new Map<string, number>();
  const qrMinBySku = new Map<string, number>();
  const qrCatalogRows: Array<{ sku: string; barcode: string; name: string; category: string }> = [];

  for (const row of qrTable.rows) {
    const sku = qrSkuIdx >= 0 ? (row[qrSkuIdx] ?? '').trim() : '';
    const barcode = qrBarcodeIdx >= 0 ? (row[qrBarcodeIdx] ?? '').trim() : '';
    const name = qrNameIdx >= 0 ? (row[qrNameIdx] ?? '').trim() : '';
    const category = qrCatIdx >= 0 ? (row[qrCatIdx] ?? '').trim() : '';
    if (!sku && !name) continue;
    qrCatalogRows.push({ sku: sku || barcode, barcode, name, category });

    const normSku = sku.toLowerCase();
    if (normSku) {
      if (qrMaxIdx >= 0) {
        const m = parseNumeric(row[qrMaxIdx] ?? '');
        if (m !== null && m > 0) qrMaxBySku.set(normSku, m);
      }
      if (qrMinIdx >= 0) {
        const m = parseNumeric(row[qrMinIdx] ?? '');
        if (m !== null && m >= 0) qrMinBySku.set(normSku, m);
      }
    }
  }

  // Parse live existencias
  const skuIdx = findColIndex(existenciasTable.headers, ['sku', 'qrid', 'codigo']);
  const nameIdx = findColIndex(existenciasTable.headers, ['producto', 'descripcion', 'nombre']);
  const descIdx = findColIndex(existenciasTable.headers, ['descripcion']);
  const catIdx = findColIndex(existenciasTable.headers, ['categoria', 'grupo']);
  const qtyIdx = findColIndex(existenciasTable.headers, ['cantidad', 'existencia', 'stock']);
  const locIdx = findColIndex(existenciasTable.headers, ['ubicacion', 'almacen', 'rack', 'locacion']);

  const items: ExistenciaMatch[] = [];
  const existenciasSkuSet = new Set<string>();

  for (const row of existenciasTable.rows) {
    const sku = skuIdx >= 0 ? (row[skuIdx] ?? '').trim() : '';
    const prod = nameIdx >= 0 ? (row[nameIdx] ?? '').trim() : '';
    const desc = descIdx >= 0 ? (row[descIdx] ?? '').trim() : '';
    const name = prod || desc || sku;
    const category = catIdx >= 0 ? (row[catIdx] ?? '').trim() : '';
    const stockRaw = qtyIdx >= 0 ? parseNumeric(row[qtyIdx] ?? '') : null;
    const stock = stockRaw !== null ? Math.max(0, stockRaw) : 0;
    const rawLocation = locIdx >= 0 ? (row[locIdx] ?? '').trim() : '';

    if (!sku && !name) continue;
    if (sku) existenciasSkuSet.add(sku.toLowerCase());

    const locKey = canonicalizeLocationKey(rawLocation);
    const rackEntry = locKey ? byRack.get(locKey) : undefined;
    const resolvedLocation = rackEntry
      ? formatLocationDisplay(rackEntry.almacen)
      : formatLocationDisplay(rawLocation);
    const rackCode = rackEntry?.rack || null;

    const min = sku ? qrMinBySku.get(sku.toLowerCase()) ?? null : null;
    const max = sku ? qrMaxBySku.get(sku.toLowerCase()) ?? null : null;
    const status: ExistenciaMatch['status'] =
      stock <= 0 ? 'agotado' : min !== null && stock <= min ? 'bajo' : 'disponible';

    items.push({
      sku: sku || 'S/SKU',
      name,
      category,
      stock,
      rawLocation,
      resolvedLocation,
      rackCode,
      min,
      max,
      status,
    });
  }

  const totalSkus = items.length;
  const totalUnits = items.reduce((acc, it) => acc + it.stock, 0);

  // /stock or /resumen command
  if (/^\/(stock|resumen|existencias|inventario)(@\w+)?\b/.test(lower)) {
    const preview = items.slice(0, 12);
    const linesText = [
      `Resumen de existencias: ${totalSkus} SKUs · ${totalUnits} unidades`,
      '',
      ...preview.map((it) => {
        const loc = it.rackCode
          ? `${it.resolvedLocation} (${it.rackCode})`
          : it.resolvedLocation;
        return `• ${it.name}\n  SKU: ${it.sku} | Cant: ${it.stock} | Ubic: ${loc}`;
      }),
    ];
    const linesHtml = [
      `<b>Resumen de existencias</b>`,
      `${totalSkus} SKUs · <b>${totalUnits}</b> unidades en almacén`,
      '',
      ...preview.map((it) => {
        const loc = it.rackCode
          ? `${it.resolvedLocation} (${it.rackCode})`
          : it.resolvedLocation;
        const badge = it.stock <= 0 ? '🔴' : '🟢';
        return `${badge} <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(
          it.sku,
        )}</code> · Cant: <b>${it.stock}</b> · 📍 ${escapeHtml(loc)}`;
      }),
    ];
    if (items.length > preview.length) {
      linesText.push('', `... y ${items.length - preview.length} productos más.`);
      linesHtml.push('', `<i>... y ${items.length - preview.length} productos más.</i>`);
    }

    return {
      kind: 'stock_summary',
      query: rawQuery,
      normalizedTerms: [],
      existenciasMatches: preview,
      catalogOnlyMatches: [],
      totalSkus,
      totalUnits,
      replyText: linesText.join('\n'),
      replyHtml: linesHtml.join('\n'),
    };
  }

  // /ubicacion <zone> command
  const locCmdMatch = lower.match(/^\/(?:ubicacion|bodega|zona|sotano)(?:@\w+)?\s+(.+)$/);
  if (locCmdMatch) {
    const targetRaw = locCmdMatch[1].trim();
    const targetKey = canonicalizeLocationKey(targetRaw);
    const matches = items.filter((it) => {
      const k1 = canonicalizeLocationKey(it.resolvedLocation);
      const k2 = canonicalizeLocationKey(it.rawLocation);
      const k3 = canonicalizeLocationKey(it.rackCode ?? '');
      return (
        (targetKey && k1.includes(targetKey)) ||
        (targetKey && k2.includes(targetKey)) ||
        (targetKey && k3.includes(targetKey))
      );
    });

    if (matches.length === 0) {
      const msg = `No hay productos registrados en "${formatLocationDisplay(targetRaw)}".`;
      return {
        kind: 'location',
        query: rawQuery,
        normalizedTerms: [targetKey],
        existenciasMatches: [],
        catalogOnlyMatches: [],
        totalSkus,
        totalUnits,
        replyText: msg,
        replyHtml: `No hay productos registrados en <b>${escapeHtml(
          formatLocationDisplay(targetRaw),
        )}</b>.`,
      };
    }

    const linesText = [
      `Ubicación: ${formatLocationDisplay(targetRaw)} (${matches.length} SKUs)`,
      '',
      ...matches.slice(0, 12).map(
        (it) => `• ${it.name} (SKU ${it.sku}) — ${it.stock} pzas`,
      ),
    ];
    const linesHtml = [
      `<b>📍 ${escapeHtml(formatLocationDisplay(targetRaw))}</b> (${matches.length} SKUs)`,
      '',
      ...matches
        .slice(0, 12)
        .map(
          (it) =>
            `• <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(
              it.sku,
            )}</code> · Cant: <b>${it.stock}</b>`,
        ),
    ];

    return {
      kind: 'location',
      query: rawQuery,
      normalizedTerms: [targetKey],
      existenciasMatches: matches.slice(0, 12),
      catalogOnlyMatches: [],
      totalSkus,
      totalUnits,
      replyText: linesText.join('\n'),
      replyHtml: linesHtml.join('\n'),
    };
  }

  // Standard material / SKU natural-language search
  const cleanedForTerms = rawQuery.replace(/^\/(buscar|sku)(@\w+)?\s+/i, '').trim();
  const terms = extractSearchTerms(cleanedForTerms);

  const scoredExistencias = items
    .map((it) => ({
      item: it,
      score: scoreTextMatch(
        `${it.sku} ${it.name} ${it.category} ${it.resolvedLocation} ${it.rackCode ?? ''}`,
        it.sku,
        terms,
        terms.join(' '),
      ),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.item);

  const scoredCatalogOnly = qrCatalogRows
    .filter((row) => !row.sku || !existenciasSkuSet.has(row.sku.toLowerCase()))
    .map((row) => ({
      row,
      score: scoreTextMatch(
        `${row.sku} ${row.barcode} ${row.name} ${row.category}`,
        row.sku,
        terms,
        terms.join(' '),
      ),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => ({
      sku: x.row.sku || 'S/SKU',
      name: x.row.name || x.row.sku,
      category: x.row.category,
    }));

  if (scoredExistencias.length === 0 && scoredCatalogOnly.length === 0) {
    const replyText = [
      `No encontré "${cleanedForTerms}" en existencias ni en el catálogo.`,
      'Intenta con el número de SKU o una palabra clave más corta (ej. nozzle, relay, pull station).',
    ].join('\n');
    const replyHtml = [
      `No encontré <b>${escapeHtml(cleanedForTerms)}</b> en existencias ni en el catálogo.`,
      'Intenta con el número de SKU o una palabra clave más corta (ej. <code>nozzle</code>, <code>relay</code>, <code>pull station</code>).',
    ].join('\n');

    return {
      kind: 'empty',
      query: rawQuery,
      normalizedTerms: terms,
      existenciasMatches: [],
      catalogOnlyMatches: [],
      totalSkus,
      totalUnits,
      replyText,
      replyHtml,
    };
  }

  const textParts: string[] = [];
  const htmlParts: string[] = [];

  if (scoredExistencias.length > 0) {
    const availableCount = scoredExistencias.filter((it) => it.stock > 0).length;
    textParts.push(
      availableCount > 0
        ? `Sí hay existencia (${scoredExistencias.length} coincidencia${
            scoredExistencias.length === 1 ? '' : 's'
          }):`
        : `Sin stock disponible (${scoredExistencias.length} coincidencia${
            scoredExistencias.length === 1 ? '' : 's'
          }):`,
    );
    htmlParts.push(
      availableCount > 0
        ? `<b>Sí hay existencia</b> (${scoredExistencias.length} coincidencia${
            scoredExistencias.length === 1 ? '' : 's'
          }):`
        : `<b>Sin stock disponible</b> (${scoredExistencias.length} coincidencia${
            scoredExistencias.length === 1 ? '' : 's'
          }):`,
    );

    for (const it of scoredExistencias) {
      const locLabel = it.rackCode
        ? `${it.resolvedLocation} (${it.rackCode})`
        : it.resolvedLocation;
      const statusText =
        it.status === 'agotado'
          ? 'Agotado'
          : it.status === 'bajo'
          ? 'Stock bajo'
          : 'Disponible';
      const icon = it.status === 'agotado' ? '🔴' : it.status === 'bajo' ? '🟡' : '🟢';

      textParts.push(
        `\n• ${it.name}\n  SKU: ${it.sku}\n  Existencia: ${it.stock} (${statusText})\n  Ubicación: ${locLabel}`,
      );
      htmlParts.push(
        `\n${icon} <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(
          it.sku,
        )}</code>\n   Existencia: <b>${it.stock}</b> (${statusText})\n   Ubicación: <b>${escapeHtml(
          locLabel,
        )}</b>`,
      );
    }
  }

  if (scoredCatalogOnly.length > 0) {
    if (textParts.length > 0) {
      textParts.push('\nEn catálogo QR pero sin existencia registrada:');
      htmlParts.push('\n<i>En catálogo QR sin existencia registrada:</i>');
    } else {
      textParts.push(
        'No tenemos existencia registrada en almacén, pero sí está en el catálogo QR:',
      );
      htmlParts.push(
        '<b>Sin existencia registrada en almacén</b>, pero sí existe en el catálogo QR:',
      );
    }

    for (const c of scoredCatalogOnly) {
      textParts.push(`• ${c.name} — SKU: ${c.sku} (0 en existencias)`);
      htmlParts.push(
        `⚪ ${escapeHtml(c.name)} — SKU: <code>${escapeHtml(c.sku)}</code> (0 en existencias)`,
      );
    }
  }

  return {
    kind: 'search',
    query: rawQuery,
    normalizedTerms: terms,
    existenciasMatches: scoredExistencias,
    catalogOnlyMatches: scoredCatalogOnly,
    totalSkus,
    totalUnits,
    replyText: textParts.join('\n'),
    replyHtml: htmlParts.join('\n'),
  };
}

export function deriveWebhookSecret(botToken: string): string {
  return crypto
    .createHmac('sha256', botToken)
    .update('stok-summa-ignis-telegram-webhook')
    .digest('hex')
    .slice(0, 64);
}

export function verifyWebhookSecret(
  receivedHeader: string | undefined,
  expectedSecret: string,
): boolean {
  if (!receivedHeader || !expectedSecret) return false;
  const hReceived = crypto.createHash('sha256').update(receivedHeader).digest();
  const hExpected = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(hReceived, hExpected);
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: number | string,
  htmlText: string,
): Promise<boolean> {
  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: htmlText.slice(0, 4096),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  return res.ok;
}

export async function setTelegramWebhook(
  botToken: string,
  webhookUrl: string,
  secretToken?: string,
): Promise<{ ok: boolean; description?: string }> {
  const endpoint = `https://api.telegram.org/bot${botToken}/setWebhook`;
  const payload: Record<string, unknown> = {
    url: webhookUrl,
    allowed_updates: ['message', 'edited_message'],
  };
  if (secretToken) {
    payload.secret_token = secretToken;
  }
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
  };
  return {
    ok: Boolean(data.ok),
    description: typeof data.description === 'string' ? data.description : undefined,
  };
}

export async function getTelegramWebhookInfo(
  botToken: string,
): Promise<{
  ok: boolean;
  url?: string;
  pendingUpdateCount?: number;
  lastErrorMessage?: string;
}> {
  const endpoint = `https://api.telegram.org/bot${botToken}/getWebhookInfo`;
  const res = await fetch(endpoint, { method: 'GET' });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    result?: {
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
    };
  };
  if (!res.ok || !data.ok) return { ok: false };
  return {
    ok: true,
    url: typeof data.result?.url === 'string' ? data.result.url : '',
    pendingUpdateCount:
      typeof data.result?.pending_update_count === 'number'
        ? data.result.pending_update_count
        : 0,
    lastErrorMessage:
      typeof data.result?.last_error_message === 'string'
        ? data.result.last_error_message
        : undefined,
  };
}

export async function deleteTelegramWebhook(
  botToken: string,
  dropPendingUpdates = false,
): Promise<boolean> {
  const endpoint = `https://api.telegram.org/bot${botToken}/deleteWebhook`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ drop_pending_updates: dropPendingUpdates }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
  return Boolean(res.ok && data.ok);
}

export interface TelegramUpdate {
  update_id: number;
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
  edited_message?: {
    chat?: { id?: number | string };
    text?: string;
  };
}

export async function fetchTelegramUpdates(
  botToken: string,
  offset: number,
  timeoutSec = 25,
): Promise<{ ok: boolean; status: number; updates: TelegramUpdate[] }> {
  const endpoint = `https://api.telegram.org/bot${botToken}/getUpdates?timeout=${timeoutSec}&offset=${offset}&allowed_updates=${encodeURIComponent(
    JSON.stringify(['message', 'edited_message']),
  )}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    signal: AbortSignal.timeout((timeoutSec + 10) * 1000),
  });
  if (!res.ok) {
    return { ok: false, status: res.status, updates: [] };
  }
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    result?: TelegramUpdate[];
  };
  return {
    ok: Boolean(data.ok),
    status: res.status,
    updates: Array.isArray(data.result) ? data.result : [],
  };
}
