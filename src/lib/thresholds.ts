import type {
  CategoryBreakdown,
  ColumnMapping,
  EnrichedInventoryItem,
  RawInventoryRow,
  StockStatus,
  ThresholdConfig,
  WarehouseSummary,
} from '../types/inventory';
import { parseNumericValue } from './sheets';

const THRESHOLD_STORAGE_KEY = 'stok_summa_ignis_thresholds_v1';
const MAPPING_STORAGE_KEY = 'stok_summa_ignis_mapping_v2';

export const DEFAULT_THRESHOLD_CONFIG: ThresholdConfig = {
  globalMin: 10,
  globalMax: 100,
  warehouseCapacity: null,
  categoryRules: {},
  skuRules: {},
};

export const loadThresholdConfig = (): ThresholdConfig => {
  try {
    const raw = localStorage.getItem(THRESHOLD_STORAGE_KEY);
    if (!raw) return DEFAULT_THRESHOLD_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ThresholdConfig>;
    return {
      globalMin:
        typeof parsed.globalMin === 'number' && parsed.globalMin >= 0
          ? parsed.globalMin
          : DEFAULT_THRESHOLD_CONFIG.globalMin,
      globalMax:
        typeof parsed.globalMax === 'number' && parsed.globalMax > 0
          ? parsed.globalMax
          : DEFAULT_THRESHOLD_CONFIG.globalMax,
      warehouseCapacity:
        typeof parsed.warehouseCapacity === 'number' &&
        parsed.warehouseCapacity > 0
          ? parsed.warehouseCapacity
          : null,
      categoryRules: parsed.categoryRules ?? {},
      skuRules: parsed.skuRules ?? {},
    };
  } catch {
    return DEFAULT_THRESHOLD_CONFIG;
  }
};

export const saveThresholdConfig = (config: ThresholdConfig): void => {
  try {
    localStorage.setItem(THRESHOLD_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota issues
  }
};

export const loadSavedColumnMapping = (
  spreadsheetId: string,
  tabName: string,
): Partial<ColumnMapping> | null => {
  try {
    const raw = localStorage.getItem(
      `${MAPPING_STORAGE_KEY}_${spreadsheetId}_${tabName}`,
    );
    if (!raw) return null;
    return JSON.parse(raw) as Partial<ColumnMapping>;
  } catch {
    return null;
  }
};

export const saveColumnMapping = (
  spreadsheetId: string,
  tabName: string,
  mapping: ColumnMapping,
): void => {
  try {
    localStorage.setItem(
      `${MAPPING_STORAGE_KEY}_${spreadsheetId}_${tabName}`,
      JSON.stringify(mapping),
    );
  } catch {
    // Ignore storage quota issues
  }
};

export const enrichInventoryRows = (
  rows: RawInventoryRow[],
  mapping: ColumnMapping,
  thresholds: ThresholdConfig,
  qrMaxBySku: Record<string, number> = {},
  qrMinBySku: Record<string, number> = {},
): EnrichedInventoryItem[] => {
  return rows.map((row) => {
    const getCell = (col: string | null) =>
      col ? (row.cells[col] ?? '').trim() : '';

    const sku =
      getCell(mapping.sku) ||
      getCell('SKU') ||
      getCell('QR ID') ||
      `FILA-${row.rowIndex}`;
    const name =
      getCell(mapping.name) ||
      getCell('PRODUCTO') ||
      getCell(mapping.sku) ||
      `Registro #${row.rowIndex}`;
    const category = getCell(mapping.category) || 'Sin categoría';
    const location = getCell(mapping.location) || 'General';
    const unit = getCell(mapping.unit) || 'pz';

    // Prefer any cell that already contains a direct public http(s) image URL (no sign-in needed),
    // otherwise fall back to the mapped AppSheet relative path (e.g. ENTRADAS_Images/...).
    let directHttpUrl = '';
    let relativeImageRef = '';
    for (const [colName, colVal] of Object.entries(row.cells)) {
      const val = colVal.trim();
      if (!val) continue;
      const lowerCol = colName.toLowerCase();
      const isImageCol =
        colName === mapping.image ||
        lowerCol.includes('imagen') ||
        lowerCol.includes('image') ||
        lowerCol.includes('foto') ||
        lowerCol.includes('photo');

      const looksLikeDriveImageUrl =
        /^https?:\/\/(drive\.google\.com|lh3\.googleusercontent\.com)\//i.test(val);

      if (isImageCol && /^https?:\/\//i.test(val)) {
        directHttpUrl = val;
        break;
      }
      if (!directHttpUrl && looksLikeDriveImageUrl) {
        directHttpUrl = val;
      }
      if (
        isImageCol &&
        !relativeImageRef &&
        (/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(val) ||
          val.includes('_Images/'))
      ) {
        relativeImageRef = val;
      }
    }

    const imageRef =
      directHttpUrl || getCell(mapping.image) || relativeImageRef;

    const stockParsed = mapping.stock
      ? parseNumericValue(row.cells[mapping.stock])
      : null;
    const stock = stockParsed !== null ? Math.max(0, stockParsed) : 0;

    const price = mapping.price
      ? parseNumericValue(row.cells[mapping.price])
      : null;
    const totalValue =
      price !== null && Number.isFinite(price) ? stock * price : null;

    const sheetMin = mapping.sheetMin
      ? parseNumericValue(row.cells[mapping.sheetMin])
      : null;
    const sheetMax = mapping.sheetMax
      ? parseNumericValue(row.cells[mapping.sheetMax])
      : null;

    let effectiveMin = thresholds.globalMin;
    let effectiveMax = Math.max(thresholds.globalMax, 1);
    let ruleSource: EnrichedInventoryItem['ruleSource'] = 'global';

    if (
      sheetMin !== null &&
      sheetMax !== null &&
      sheetMax > 0
    ) {
      effectiveMin = Math.max(0, sheetMin);
      effectiveMax = Math.max(sheetMax, effectiveMin || 1);
      ruleSource = 'sheet';
    } else if (sheetMin !== null && sheetMin >= 0) {
      effectiveMin = sheetMin;
      effectiveMax = Math.max(effectiveMax, effectiveMin + 1);
      ruleSource = 'sheet';
    } else if (sheetMax !== null && sheetMax > 0) {
      effectiveMax = sheetMax;
      ruleSource = 'sheet';
    }

    const skuLookupKey = sku.trim().toLowerCase();
    const qrMin = qrMinBySku[skuLookupKey];
    const qrMax = qrMaxBySku[skuLookupKey];
    if (qrMin !== undefined && qrMin >= 0) {
      effectiveMin = qrMin;
      ruleSource = 'qr';
    }
    if (qrMax !== undefined && qrMax > 0) {
      effectiveMax = qrMax;
      ruleSource = 'qr';
    }

    const catRule = thresholds.categoryRules[category];
    if (catRule && catRule.max > 0) {
      effectiveMin = Math.max(0, catRule.min);
      effectiveMax = Math.max(catRule.max, 1);
      ruleSource = 'categoria';
    }

    const skuRule = thresholds.skuRules[sku] || thresholds.skuRules[row.id];
    if (skuRule && skuRule.max > 0) {
      effectiveMin = Math.max(0, skuRule.min);
      effectiveMax = Math.max(skuRule.max, 1);
      ruleSource = 'sku';
    }

    const fillPct = effectiveMax > 0 ? (stock / effectiveMax) * 100 : 0;
    const fillPctCapped = Math.min(Math.max(fillPct, 0), 100);

    let status: StockStatus = 'optimo';
    if (stock <= 0) {
      status = 'agotado';
    } else if (stock <= effectiveMin) {
      status = 'bajo';
    } else if (stock > effectiveMax) {
      status = 'exceso';
    }

    const deficitToMin = Math.max(0, effectiveMin - stock);
    const reorderToMax =
      status === 'agotado' || status === 'bajo'
        ? Math.max(0, effectiveMax - stock)
        : 0;
    const excessQty = Math.max(0, stock - effectiveMax);

    return {
      id: row.id,
      rowIndex: row.rowIndex,
      sku,
      name,
      category,
      location,
      unit,
      imageRef,
      stock,
      price,
      totalValue,
      sheetMin,
      sheetMax,
      effectiveMin,
      effectiveMax,
      ruleSource,
      fillPct,
      fillPctCapped,
      status,
      deficitToMin,
      reorderToMax,
      excessQty,
      cells: row.cells,
    };
  });
};

export const computeWarehouseSummary = (
  items: EnrichedInventoryItem[],
  warehouseCapacity: number | null,
): WarehouseSummary => {
  const totalSkus = items.length;
  let totalUnits = 0;
  let totalCapacityFromMax = 0;
  let fillPctSum = 0;
  let valueAccumulator = 0;
  let hasAnyValue = false;
  let lowStockUnitsDeficit = 0;
  let reorderUnitsTotal = 0;

  const counts = {
    agotado: 0,
    bajo: 0,
    optimo: 0,
    exceso: 0,
  };

  for (const item of items) {
    totalUnits += item.stock;
    totalCapacityFromMax += item.effectiveMax;
    fillPctSum += item.fillPctCapped;
    counts[item.status] += 1;
    lowStockUnitsDeficit += item.deficitToMin;
    reorderUnitsTotal += item.reorderToMax;

    if (item.totalValue !== null) {
      valueAccumulator += item.totalValue;
      hasAnyValue = true;
    }
  }

  const useManualCapacity =
    warehouseCapacity !== null && warehouseCapacity > 0;
  const effectiveWarehouseCapacity = useManualCapacity
    ? warehouseCapacity
    : totalCapacityFromMax;

  const occupancyPct =
    effectiveWarehouseCapacity > 0
      ? (totalUnits / effectiveWarehouseCapacity) * 100
      : 0;

  const avgSkuFillPct = totalSkus > 0 ? fillPctSum / totalSkus : 0;

  return {
    totalSkus,
    totalUnits,
    totalCapacityFromMax,
    effectiveWarehouseCapacity,
    capacitySource: useManualCapacity ? 'manual' : 'maximos',
    occupancyPct,
    avgSkuFillPct,
    totalInventoryValue: hasAnyValue ? valueAccumulator : null,
    counts,
    lowStockUnitsDeficit,
    reorderUnitsTotal,
  };
};

export const computeCategoryBreakdowns = (
  items: EnrichedInventoryItem[],
): CategoryBreakdown[] => {
  const map = new Map<string, CategoryBreakdown>();

  for (const item of items) {
    const existing = map.get(item.category) ?? {
      category: item.category,
      skuCount: 0,
      totalUnits: 0,
      totalMax: 0,
      totalMin: 0,
      occupancyPct: 0,
      lowCount: 0,
      outCount: 0,
      optimalCount: 0,
      excessCount: 0,
      avgStock: 0,
    };

    existing.skuCount += 1;
    existing.totalUnits += item.stock;
    existing.totalMax += item.effectiveMax;
    existing.totalMin += item.effectiveMin;

    if (item.status === 'agotado') existing.outCount += 1;
    else if (item.status === 'bajo') existing.lowCount += 1;
    else if (item.status === 'exceso') existing.excessCount += 1;
    else existing.optimalCount += 1;

    map.set(item.category, existing);
  }

  return Array.from(map.values())
    .map((c) => ({
      ...c,
      occupancyPct: c.totalMax > 0 ? (c.totalUnits / c.totalMax) * 100 : 0,
      avgStock: c.skuCount > 0 ? c.totalUnits / c.skuCount : 0,
    }))
    .sort((a, b) => b.totalUnits - a.totalUnits);
};

export const formatNumber = (value: number, maxDecimals = 0): string =>
  new Intl.NumberFormat('es-MX', {
    maximumFractionDigits: maxDecimals,
  }).format(value);

export const formatPercent = (value: number, decimals = 1): string =>
  `${new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)}%`;

export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
  }).format(value);
