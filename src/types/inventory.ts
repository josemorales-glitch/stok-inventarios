export type StockStatus = 'agotado' | 'bajo' | 'optimo' | 'exceso';

export type ColumnKey =
  | 'sku'
  | 'name'
  | 'category'
  | 'stock'
  | 'unit'
  | 'price'
  | 'location'
  | 'image'
  | 'sheetMin'
  | 'sheetMax';

export interface ColumnMapping {
  sku: string | null;
  name: string | null;
  category: string | null;
  stock: string | null;
  unit: string | null;
  price: string | null;
  location: string | null;
  image: string | null;
  sheetMin: string | null;
  sheetMax: string | null;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface RawInventoryRow {
  rowIndex: number;
  id: string;
  cells: Record<string, string>;
}

export interface ParsedSheetPayload {
  spreadsheetId: string;
  spreadsheetTitle: string;
  activeTab: string;
  tabs: SheetTabInfo[];
  headers: string[];
  rows: RawInventoryRow[];
  detectedMapping: ColumnMapping;
  fetchedAt: Date;
}

export interface ThresholdRule {
  min: number;
  max: number;
}

export interface ThresholdConfig {
  globalMin: number;
  globalMax: number;
  warehouseCapacity: number | null;
  categoryRules: Record<string, ThresholdRule>;
  skuRules: Record<string, ThresholdRule>;
}

export interface EnrichedInventoryItem {
  id: string;
  rowIndex: number;
  sku: string;
  name: string;
  category: string;
  location: string;
  unit: string;
  imageRef: string;
  stock: number;
  price: number | null;
  totalValue: number | null;
  sheetMin: number | null;
  sheetMax: number | null;
  effectiveMin: number;
  effectiveMax: number;
  ruleSource: 'sku' | 'categoria' | 'qr' | 'sheet' | 'global';
  fillPct: number;
  fillPctCapped: number;
  status: StockStatus;
  deficitToMin: number;
  reorderToMax: number;
  excessQty: number;
  cells: Record<string, string>;
}

export interface WarehouseSummary {
  totalSkus: number;
  totalUnits: number;
  totalCapacityFromMax: number;
  effectiveWarehouseCapacity: number;
  capacitySource: 'manual' | 'maximos';
  occupancyPct: number;
  avgSkuFillPct: number;
  totalInventoryValue: number | null;
  counts: {
    agotado: number;
    bajo: number;
    optimo: number;
    exceso: number;
  };
  lowStockUnitsDeficit: number;
  reorderUnitsTotal: number;
}

export interface CategoryBreakdown {
  category: string;
  skuCount: number;
  totalUnits: number;
  totalMax: number;
  totalMin: number;
  occupancyPct: number;
  lowCount: number;
  outCount: number;
  optimalCount: number;
  excessCount: number;
  avgStock: number;
}

export type BasementQuadrantId =
  | 'sotano1'
  | 'sotano2'
  | 'sotano3'
  | 'sotano4'
  | 'sotano5'
  | 'sotano6';

export type BuildingVisibilityMode = 'solid' | 'transparent' | 'hidden';

export interface UbicacionRecord {
  almacen: string;
  rack: string;
  locacion: string;
  quadrantId: BasementQuadrantId | null;
}

export type AppView = 'existencias' | 'ocupacion' | 'alertas' | 'mapa3d';

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  agotado: 'Agotado',
  bajo: 'Stock bajo',
  optimo: 'Óptimo',
  exceso: 'Exceso',
};
