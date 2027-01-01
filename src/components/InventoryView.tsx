import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  EnrichedInventoryItem,
  StockStatus,
} from '../types/inventory';
import { formatNumber, formatPercent } from '../lib/thresholds';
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
  orderQuantities: Record<string, number>;
  orderItemsCount: number;
  totalOrderUnits: number;
  onToggleOrderItem: (item: EnrichedInventoryItem) => void;
  onSetOrderQty: (itemId: string, qty: number) => void;
  onToggleSelectPage: (pageItems: EnrichedInventoryItem[], select: boolean) => void;
  onClearOrder: () => void;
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
  orderQuantities,
  orderItemsCount,
  totalOrderUnits,
  onToggleOrderItem,
  onSetOrderQty,
  onToggleSelectPage,
  onClearOrder,
  isLoading,
}: InventoryViewProps) {
  const [sortField, setSortField] = useState<SortField>('stock');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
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

      {/* Active warehouse order banner */}
      {orderItemsCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[#8B5CF6]/45 bg-[#151126]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingCart className="w-4 h-4 text-[#A78BFA] shrink-0" />
            <p className="text-xs sm:text-sm text-[#EDE9FE]">
              Pedido activo:{' '}
              <span className="font-mono-num font-semibold text-white">
                {formatNumber(orderItemsCount)}
              </span>{' '}
              {orderItemsCount === 1 ? 'producto' : 'productos'} ·{' '}
              <span className="font-mono-num font-semibold text-[#C4B5FD]">
                {formatNumber(totalOrderUnits)}
              </span>{' '}
              {totalOrderUnits === 1 ? 'unidad' : 'unidades'}{' '}
              <span className="text-[#A6A7BD] hidden md:inline">
                — Excel y PDF descargarán solo este pedido.
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClearOrder}
            className="text-xs font-medium text-[#C4B5FD] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            Limpiar pedido
          </button>
        </div>
      )}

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
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E1E2C] bg-[#0A0A10]">
                  <th className="pl-4 pr-2 py-3 w-10">
                    {orderItemsCount > 0 && (
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todos los productos de esta página"
                        checked={(() => {
                          const selectable = paginatedItems.filter(
                            (it) => Math.floor(it.stock) > 0,
                          );
                          return (
                            selectable.length > 0 &&
                            selectable.every(
                              (it) => orderQuantities[it.id] !== undefined,
                            )
                          );
                        })()}
                        onChange={(e) =>
                          onToggleSelectPage(paginatedItems, e.target.checked)
                        }
                        className="w-4 h-4 rounded border-[#3A3A54] accent-[#7C3AED] cursor-pointer"
                      />
                    )}
                  </th>
                  <th className="px-3 py-3 text-xs font-semibold text-[#A6A7BD] whitespace-nowrap w-14">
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
                  <th className="px-3 py-3 text-right text-xs font-semibold text-[#C4B5FD] whitespace-nowrap">
                    Pedido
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
                  const maxStock = Math.max(0, Math.floor(item.stock));
                  const isOutOfStock = maxStock <= 0;
                  const isSelected = orderQuantities[item.id] !== undefined;
                  const qtyValue = orderQuantities[item.id] ?? 1;
                  const atMax = qtyValue >= maxStock;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectItem(item)}
                      className={`transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#17122B] hover:bg-[#1D1636]'
                          : 'hover:bg-[#141421]'
                      }`}
                    >
                      <td
                        className="pl-4 pr-2 py-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isSelected && (
                          <input
                            type="checkbox"
                            aria-label={`Quitar ${item.name} del pedido`}
                            checked
                            onChange={() => onToggleOrderItem(item)}
                            className="w-4 h-4 rounded border-[#3A3A54] accent-[#7C3AED] cursor-pointer"
                          />
                        )}
                      </td>
                      <td className="px-3 py-2">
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
                      <td
                        className="px-3 py-2 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isSelected ? (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <div className="inline-flex items-center rounded-md border border-[#8B5CF6]/70 bg-[#090910] overflow-hidden">
                              <button
                                type="button"
                                aria-label={`Disminuir cantidad de ${item.name}`}
                                onClick={() => {
                                  if (qtyValue <= 1) {
                                    onToggleOrderItem(item);
                                  } else {
                                    onSetOrderQty(item.id, qtyValue - 1);
                                  }
                                }}
                                className="h-8 w-7 inline-flex items-center justify-center text-[#C4B5FD] hover:bg-[#1E1936] hover:text-white transition-colors cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={maxStock}
                                value={qtyValue}
                                aria-label={`Cantidad pedida de ${item.name}`}
                                onChange={(e) => {
                                  const n = Math.floor(Number(e.target.value));
                                  onSetOrderQty(
                                    item.id,
                                    Number.isFinite(n) && n >= 1 ? n : 1,
                                  );
                                }}
                                className="w-11 h-8 px-1 bg-transparent text-center font-mono-num text-xs font-semibold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                              <button
                                type="button"
                                disabled={atMax}
                                aria-label={`Aumentar cantidad de ${item.name}`}
                                title={
                                  atMax
                                    ? `Máximo disponible: ${formatNumber(maxStock)}`
                                    : undefined
                                }
                                onClick={() =>
                                  onSetOrderQty(
                                    item.id,
                                    Math.min(maxStock, qtyValue + 1),
                                  )
                                }
                                className="h-8 w-7 inline-flex items-center justify-center text-[#C4B5FD] hover:bg-[#1E1936] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#C4B5FD] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            {atMax && (
                              <span className="text-[10px] text-amber-300/90 font-mono-num leading-none">
                                Máx. {formatNumber(maxStock)}
                              </span>
                            )}
                          </div>
                        ) : isOutOfStock ? (
                          <button
                            type="button"
                            disabled
                            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#1E1E2E] bg-[#0D0D14] text-[11px] font-medium text-[#5A5C75] cursor-not-allowed"
                          >
                            <span>Sin stock</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleOrderItem(item)}
                            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#2A2B40] bg-[#12121D] text-[11px] font-medium text-[#D7D8E6] hover:text-white hover:border-[#8B5CF6] hover:bg-[#1A1530] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3 text-[#A78BFA]" />
                            <span>Agregar</span>
                          </button>
                        )}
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
