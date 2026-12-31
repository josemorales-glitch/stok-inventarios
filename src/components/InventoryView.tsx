import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import type {
  EnrichedInventoryItem,
  StockStatus,
  WarehouseSummary,
} from '../types/inventory';
import { formatCurrency, formatNumber, formatPercent } from '../lib/thresholds';
import { StatusText } from './StatusText';
import { DriveImage } from './DriveImage';

type SortField =
  | 'sku'
  | 'name'
  | 'category'
  | 'stock'
  | 'effectiveMin'
  | 'effectiveMax'
  | 'fillPct'
  | 'status';

interface InventoryViewProps {
  items: EnrichedInventoryItem[];
  allItemsCount: number;
  qrCatalogCount: number | null;
  headers: string[];
  summary: WarehouseSummary;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: StockStatus | 'all' | 'alerts';
  onStatusFilterChange: (s: StockStatus | 'all' | 'alerts') => void;
  categoryFilter: string;
  onCategoryFilterChange: (c: string) => void;
  locationFilter: string;
  onLocationFilterChange: (l: string) => void;
  categories: string[];
  locations: string[];
  onSelectItem: (item: EnrichedInventoryItem) => void;
  onOpenColumnMapping: () => void;
  onClearFilters: () => void;
  driveToken: string | null;
  onRequestConnectDrive: () => void;
  onDriveUnauthorized: () => void;
  onOpenLightbox: (url: string, fileName: string, item: EnrichedInventoryItem) => void;
  isLoading: boolean;
}

const STATUS_RANK: Record<StockStatus, number> = {
  agotado: 0,
  bajo: 1,
  optimo: 2,
  exceso: 3,
};

export function InventoryView({
  items,
  allItemsCount,
  qrCatalogCount,
  headers,
  summary,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  locationFilter,
  onLocationFilterChange,
  categories,
  locations,
  onSelectItem,
  onOpenColumnMapping,
  onClearFilters,
  driveToken,
  onRequestConnectDrive,
  onDriveUnauthorized,
  onOpenLightbox,
  isLoading,
}: InventoryViewProps) {
  const [sortField, setSortField] = useState<SortField>('stock');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [rawView, setRawView] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'stock' || field === 'fillPct' ? 'asc' : 'asc');
    }
    setPage(1);
  };

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'sku':
          cmp = a.sku.localeCompare(b.sku, 'es', { numeric: true });
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name, 'es');
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category, 'es');
          break;
        case 'stock':
          cmp = a.stock - b.stock;
          break;
        case 'effectiveMin':
          cmp = a.effectiveMin - b.effectiveMin;
          break;
        case 'effectiveMax':
          cmp = a.effectiveMax - b.effectiveMax;
          break;
        case 'fillPct':
          cmp = a.fillPct - b.fillPct;
          break;
        case 'status':
          cmp = STATUS_RANK[a.status] - STATUS_RANK[b.status];
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [items, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(
    () => sortedItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedItems, safePage, pageSize],
  );

  const alertsTotal = summary.counts.agotado + summary.counts.bajo;
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    locationFilter !== 'all';

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-[#585970]" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#A78BFA]" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#A78BFA]" />
    );
  };

  return (
    <div className="space-y-6">
      {/* Flat KPI strip with hairline dividers */}
      <section
        aria-label="Resumen de existencias"
        className="grid grid-cols-2 lg:grid-cols-5 border border-[#1E1E2C] bg-[#0D0D14] rounded-xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-[#1E1E2C]"
      >
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Productos (SKUs)</p>
          <div className="mt-2 flex items-baseline gap-1.5 flex-wrap">
            <span className="font-mono-num text-2xl font-semibold text-white">
              {isLoading ? '—' : formatNumber(summary.totalSkus)}
            </span>
            {!isLoading && qrCatalogCount !== null && qrCatalogCount > 0 && (
              <span className="font-mono-num text-sm text-[#8D8FA8]">
                de {formatNumber(qrCatalogCount)}
              </span>
            )}
          </div>
          {!isLoading && qrCatalogCount !== null && qrCatalogCount > 0 ? (
            <>
              <p className="mt-1 text-xs text-[#6F718A] truncate">
                {formatPercent(
                  (summary.totalSkus / qrCatalogCount) * 100,
                )}{' '}
                del catálogo
              </p>
              <div className="mt-2 h-1 w-full rounded-full bg-[#1C1C2B] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#8B5CF6] transition-all duration-200"
                  style={{
                    width: `${Math.min(
                      (summary.totalSkus / qrCatalogCount) * 100,
                      100,
                    )}%`,
                  }}
                />
              </div>
            </>
          ) : (
            <p className="mt-1 text-xs text-[#6F718A] truncate">
              de {formatNumber(allItemsCount)} en hoja
            </p>
          )}
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Unidades totales</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-white">
            {isLoading ? '—' : formatNumber(summary.totalUnits)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">disponibles en almacén</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Ocupación</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-[#C4B5FD]">
            {isLoading ? '—' : formatPercent(summary.occupancyPct)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A] truncate">
            cap. {formatNumber(summary.effectiveWarehouseCapacity)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Alertas de stock</p>
          <p
            className={`mt-2 font-mono-num text-2xl font-semibold ${
              alertsTotal > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {isLoading ? '—' : formatNumber(alertsTotal)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">
            {summary.counts.agotado} agotados · {summary.counts.bajo} bajos
          </p>
        </div>
        <div className="p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#8D8FA8]">
            {summary.totalInventoryValue !== null
              ? 'Valor estimado'
              : 'Reabasto a máx.'}
          </p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-white truncate">
            {isLoading
              ? '—'
              : summary.totalInventoryValue !== null
              ? formatCurrency(summary.totalInventoryValue)
              : formatNumber(summary.reorderUnitsTotal)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">
            {summary.totalInventoryValue !== null
              ? 'valuación actual'
              : 'unidades sugeridas'}
          </p>
        </div>
      </section>

      {/* Low stock inline notice (full hairline border, no thick left bar) */}
      {!isLoading && alertsTotal > 0 && statusFilter === 'all' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 rounded-xl border border-amber-500/25 bg-[#121014]">
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-sm text-[#E9E9F2] truncate">
              Hay{' '}
              <span className="font-mono-num font-semibold text-amber-300">
                {formatNumber(alertsTotal)}
              </span>{' '}
              productos que requieren atención ({summary.counts.agotado} agotados
              y {summary.counts.bajo} en stock bajo).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onStatusFilterChange('alerts');
              setPage(1);
            }}
            className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            Filtrar alertas
          </button>
        </div>
      )}

      {/* Search & filter toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#7D7F98] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por SKU, producto, categoría o cualquier columna..."
              aria-label="Buscar existencias"
              className="w-full h-10 pl-10 pr-9 rounded-lg bg-[#0D0D14] border border-[#232333] text-sm text-white placeholder:text-[#666780] focus:outline-none focus:border-[#8B5CF6] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setPage(1);
                }}
                aria-label="Limpiar búsqueda"
                className="p-1 text-[#7D7F98] hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {categories.length > 1 && (
              <select
                value={categoryFilter}
                onChange={(e) => {
                  onCategoryFilterChange(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por categoría"
                className="h-10 px-3 rounded-lg bg-[#0D0D14] border border-[#232333] text-xs font-medium text-[#E4E4F0] focus:outline-none focus:border-[#8B5CF6] max-w-[180px]"
              >
                <option value="all">Todas las categorías</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            {locations.length > 1 && (
              <select
                value={locationFilter}
                onChange={(e) => {
                  onLocationFilterChange(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por ubicación"
                className="h-10 px-3 rounded-lg bg-[#0D0D14] border border-[#232333] text-xs font-medium text-[#E4E4F0] focus:outline-none focus:border-[#8B5CF6] max-w-[180px]"
              >
                <option value="all">Todas las ubicaciones</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setRawView((v) => !v)}
              className={`h-10 inline-flex items-center gap-2 px-3.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rawView
                  ? 'bg-[#1D1633] border-[#7C3AED] text-[#DDD6FE]'
                  : 'bg-[#0D0D14] border-[#232333] text-[#C2C3D6] hover:text-white hover:border-[#36364D]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{rawView ? 'Vista resumida' : 'Columnas del Sheet'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenColumnMapping}
              className="h-10 inline-flex items-center gap-2 px-3.5 rounded-lg bg-[#0D0D14] border border-[#232333] text-xs font-medium text-[#C2C3D6] hover:text-white hover:border-[#36364D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Columnas</span>
            </button>
          </div>
        </div>

        {/* Segmented status filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0D0D14] border border-[#1E1E2C]">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'alerts', label: 'Alertas' },
                { id: 'agotado', label: 'Agotado' },
                { id: 'bajo', label: 'Stock bajo' },
                { id: 'optimo', label: 'Óptimo' },
                { id: 'exceso', label: 'Exceso' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onStatusFilterChange(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-[#9899B0] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#8D8FA8]">
            <span>
              <span className="font-mono-num text-[#E4E4F0]">
                {formatNumber(items.length)}
              </span>{' '}
              registros mostrados
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  onClearFilters();
                  setPage(1);
                }}
                className="text-[#A78BFA] hover:text-[#C4B5FD] underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data table */}
      <div className="rounded-xl border border-[#1E1E2C] bg-[#0D0D14] overflow-hidden">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="p-4 space-y-3" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 rounded-md bg-[#14141F] animate-pulse"
                />
              ))}
            </div>
          ) : paginatedItems.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <p className="font-display text-lg font-medium text-white">
                {allItemsCount === 0
                  ? 'La hoja existencias no contiene registros'
                  : 'No hay productos que coincidan con tu búsqueda'}
              </p>
              <p className="text-sm text-[#8D8FA8] mt-1.5 max-w-md mx-auto">
                {allItemsCount === 0
                  ? 'Agrega filas en tu Google Sheet y pulsa Actualizar para visualizar el inventario.'
                  : 'Ajusta el término de búsqueda o restablece los filtros activos.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    onClearFilters();
                    setPage(1);
                  }}
                  className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors cursor-pointer"
                >
                  Mostrar todo el inventario
                </button>
              )}
            </div>
          ) : rawView ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E1E2C] bg-[#0A0A10]">
                  {headers.map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-xs font-semibold text-[#A6A7BD] whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-xs font-semibold text-[#A6A7BD] whitespace-nowrap">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171723]">
                {paginatedItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelectItem(item)}
                    className="hover:bg-[#141421] transition-colors cursor-pointer"
                  >
                    {headers.map((h) => (
                      <td
                        key={h}
                        className="px-4 py-2.5 text-sm text-[#E4E4F0] whitespace-nowrap max-w-[260px] truncate"
                      >
                        {item.cells[h] || '—'}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusText status={item.status} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E1E2C] bg-[#0A0A10]">
                  <th className="px-4 py-3 text-xs font-semibold text-[#A6A7BD] whitespace-nowrap w-14">
                    Foto
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('sku')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>SKU</span>
                      {renderSortIcon('sku')}
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Producto</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="px-4 py-3 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('category')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Categoría</span>
                      {renderSortIcon('category')}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('stock')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer ml-auto"
                    >
                      <span>Existencia</span>
                      {renderSortIcon('stock')}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('effectiveMin')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer ml-auto"
                    >
                      <span>Mín.</span>
                      {renderSortIcon('effectiveMin')}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('effectiveMax')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer ml-auto"
                    >
                      <span>Máx.</span>
                      {renderSortIcon('effectiveMax')}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right min-w-[140px]">
                    <button
                      type="button"
                      onClick={() => handleSort('fillPct')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer ml-auto"
                    >
                      <span>% Ocup.</span>
                      {renderSortIcon('fillPct')}
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A6A7BD] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Estado</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171723]">
                {paginatedItems.map((item) => {
                  const barColor =
                    item.status === 'agotado'
                      ? 'bg-red-500'
                      : item.status === 'bajo'
                      ? 'bg-amber-500'
                      : item.status === 'exceso'
                      ? 'bg-[#8B5CF6]'
                      : 'bg-emerald-500';
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectItem(item)}
                      className="hover:bg-[#141421] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2">
                        <DriveImage
                          imageRef={item.imageRef}
                          alt={item.name}
                          driveToken={driveToken}
                          variant="thumbnail"
                          onRequestConnectDrive={onRequestConnectDrive}
                          onDriveUnauthorized={onDriveUnauthorized}
                          onOpenLightbox={(url, fileName) =>
                            onOpenLightbox(url, fileName, item)
                          }
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono-num text-xs text-[#C4B5FD] whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-white max-w-[300px]">
                        <div className="truncate font-medium">{item.name}</div>
                        <div className="md:hidden text-xs text-[#7D7F98] truncate">
                          {item.category} · {item.location}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-sm text-[#A6A7BD] hidden md:table-cell whitespace-nowrap max-w-[180px] truncate">
                        {item.category}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-sm font-semibold text-white whitespace-nowrap">
                        {formatNumber(item.stock)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-xs text-[#8D8FA8] hidden lg:table-cell whitespace-nowrap">
                        {formatNumber(item.effectiveMin)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-xs text-[#8D8FA8] hidden lg:table-cell whitespace-nowrap">
                        {formatNumber(item.effectiveMax)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-2.5">
                          <div className="w-16 h-1.5 rounded-full bg-[#1C1C2B] overflow-hidden shrink-0 hidden sm:block">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${item.fillPctCapped}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-xs text-[#D7D8E6] w-12 text-right">
                            {formatPercent(item.fillPct)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusText status={item.status} compact />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination bar */}
        {!isLoading && sortedItems.length > 0 && (
          <div className="px-4 py-3 border-t border-[#1E1E2C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#8D8FA8]">
            <div className="flex items-center gap-3">
              <span>
                Mostrando{' '}
                <span className="font-mono-num text-[#E4E4F0]">
                  {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, sortedItems.length)}
                </span>{' '}
                de{' '}
                <span className="font-mono-num text-[#E4E4F0]">
                  {formatNumber(sortedItems.length)}
                </span>
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Filas por página"
                className="h-8 px-2 rounded-md bg-[#07070B] border border-[#232333] text-xs text-[#E4E4F0] focus:outline-none focus:border-[#8B5CF6]"
              >
                <option value={25}>25 / pág</option>
                <option value={50}>50 / pág</option>
                <option value={100}>100 / pág</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Página anterior"
                className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#232333] text-[#C2C3D6] hover:text-white hover:bg-[#171722] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
              <span className="font-mono-num px-2 text-[#E4E4F0]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Página siguiente"
                className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#232333] text-[#C2C3D6] hover:text-white hover:bg-[#171722] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
