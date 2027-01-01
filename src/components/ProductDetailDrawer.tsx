import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Save, ShoppingCart, Trash2, X } from 'lucide-react';
import type { EnrichedInventoryItem } from '../types/inventory';
import { formatCurrency, formatNumber, formatPercent } from '../lib/thresholds';
import { StatusText } from './StatusText';
import { DriveImage } from './DriveImage';

interface ProductDetailDrawerProps {
  item: EnrichedInventoryItem | null;
  headers: string[];
  driveToken: string | null;
  onRequestConnectDrive: () => void;
  onDriveUnauthorized: () => void;
  onOpenLightbox: (url: string, fileName: string, item: EnrichedInventoryItem) => void;
  onClose: () => void;
  onSaveSkuRule: (skuKey: string, min: number, max: number) => void;
  onClearSkuRule: (skuKey: string) => void;
  orderQty?: number;
  onToggleOrderItem: (item: EnrichedInventoryItem) => void;
  onSetOrderQty: (itemId: string, qty: number) => void;
}

const RULE_SOURCE_LABEL: Record<EnrichedInventoryItem['ruleSource'], string> = {
  sku: 'Regla por producto',
  categoria: 'Regla por categoría',
  qr: 'Desde hoja QR',
  sheet: 'Valores de la hoja',
  global: 'Regla global',
};

export function ProductDetailDrawer({
  item,
  headers,
  driveToken,
  onRequestConnectDrive,
  onDriveUnauthorized,
  onOpenLightbox,
  onClose,
  onSaveSkuRule,
  onClearSkuRule,
  orderQty,
  onToggleOrderItem,
  onSetOrderQty,
}: ProductDetailDrawerProps) {
  const [minInput, setMinInput] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setMinInput(String(item.effectiveMin));
      setMaxInput(String(item.effectiveMax));
      setError(null);
    }
  }, [item]);

  if (!item) return null;

  const handleSave = () => {
    const min = Number(minInput);
    const max = Number(maxInput);
    if (!Number.isFinite(min) || min < 0) {
      setError('El mínimo debe ser un número mayor o igual a 0.');
      return;
    }
    if (!Number.isFinite(max) || max <= 0 || max < min) {
      setError('El máximo debe ser mayor a 0 y mayor o igual al mínimo.');
      return;
    }
    setError(null);
    onSaveSkuRule(item.sku, min, max);
  };

  const barColor =
    item.status === 'agotado'
      ? 'bg-red-500'
      : item.status === 'bajo'
      ? 'bg-amber-500'
      : item.status === 'exceso'
      ? 'bg-[#8B5CF6]'
      : 'bg-emerald-500';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de ${item.name}`}
      onClick={onClose}
    >
      <aside
        className="w-full max-w-lg bg-[#0D0D14] border-l border-[#232333] h-full flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#1E1E2C] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#9899B0] mb-1">
              <span className="font-mono-num text-[#C4B5FD]">{item.sku}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{item.category}</span>
            </div>
            <h2 className="font-display text-xl font-semibold text-white leading-snug">
              {item.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de producto"
            className="p-2 rounded-lg text-[#9899B0] hover:text-white hover:bg-[#191926] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* AppSheet / Google Drive Image Preview */}
          <div className="pb-6 border-b border-[#1C1C29]">
            <h3 className="text-xs font-medium text-[#9899B0] mb-3">
              Imagen del producto
            </h3>
            <DriveImage
              imageRef={item.imageRef}
              alt={item.name}
              driveToken={driveToken}
              variant="preview"
              onRequestConnectDrive={onRequestConnectDrive}
              onDriveUnauthorized={onDriveUnauthorized}
              onOpenLightbox={(url, fileName) =>
                onOpenLightbox(url, fileName, item)
              }
            />
          </div>

          {/* Stock summary */}
          <div className="pb-6 border-b border-[#1C1C29]">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-xs text-[#9899B0] mb-1">Existencia actual</p>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-3xl font-semibold text-white">
                    {formatNumber(item.stock)}
                  </span>
                  <span className="text-sm text-[#9899B0]">{item.unit}</span>
                </div>
              </div>
              <div className="text-right">
                <StatusText status={item.status} />
                <p className="text-xs text-[#9899B0] mt-1 font-mono-num">
                  {formatPercent(item.fillPct)} de capacidad
                </p>
              </div>
            </div>

            <div className="mt-4 h-2 w-full rounded-full bg-[#1C1C2B] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                style={{ width: `${Math.min(item.fillPctCapped, 100)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-xs text-[#7D7F98] font-mono-num">
              <span>Mín: {formatNumber(item.effectiveMin)}</span>
              <span>Máx: {formatNumber(item.effectiveMax)}</span>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-[#181824] text-sm">
              <div>
                <p className="text-xs text-[#7D7F98]">Ubicación</p>
                <p className="text-[#E4E4F0] mt-0.5 truncate">{item.location}</p>
              </div>
              <div>
                <p className="text-xs text-[#7D7F98]">Reabasto a máx.</p>
                <p className="font-mono-num text-[#E4E4F0] mt-0.5">
                  {item.reorderToMax > 0 ? formatNumber(item.reorderToMax) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#7D7F98]">Valor en stock</p>
                <p className="font-mono-num text-[#E4E4F0] mt-0.5">
                  {item.totalValue !== null
                    ? formatCurrency(item.totalValue)
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Warehouse order control */}
          {(() => {
            const maxStock = Math.max(0, Math.floor(item.stock));
            const isOutOfStock = maxStock <= 0;
            const atMax = orderQty !== undefined && orderQty >= maxStock;
            return (
              <div className="pb-6 border-b border-[#1C1C29] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    Pedido para almacén
                  </h3>
                  {orderQty !== undefined ? (
                    <span className="font-mono-num text-xs text-[#C4B5FD]">
                      Incluido ({formatNumber(orderQty)} de {formatNumber(maxStock)} pzas)
                    </span>
                  ) : (
                    <span className="font-mono-num text-xs text-[#7D7F98]">
                      Disponible: {formatNumber(maxStock)}
                    </span>
                  )}
                </div>

                {orderQty !== undefined ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <div className="inline-flex items-center rounded-lg border border-[#8B5CF6]/70 bg-[#07070B] overflow-hidden">
                        <button
                          type="button"
                          aria-label="Disminuir cantidad"
                          onClick={() => {
                            if (orderQty <= 1) {
                              onToggleOrderItem(item);
                            } else {
                              onSetOrderQty(item.id, orderQty - 1);
                            }
                          }}
                          className="h-10 w-10 inline-flex items-center justify-center text-[#C4B5FD] hover:bg-[#1E1936] hover:text-white transition-colors cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={maxStock}
                          value={orderQty}
                          aria-label="Cantidad para pedido"
                          onChange={(e) => {
                            const n = Math.floor(Number(e.target.value));
                            onSetOrderQty(
                              item.id,
                              Number.isFinite(n) && n >= 1 ? n : 1,
                            );
                          }}
                          className="w-16 h-10 px-2 bg-transparent text-center font-mono-num text-sm font-semibold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          disabled={atMax}
                          aria-label="Aumentar cantidad"
                          title={
                            atMax
                              ? `Máximo disponible: ${formatNumber(maxStock)}`
                              : undefined
                          }
                          onClick={() =>
                            onSetOrderQty(
                              item.id,
                              Math.min(maxStock, orderQty + 1),
                            )
                          }
                          className="h-10 w-10 inline-flex items-center justify-center text-[#C4B5FD] hover:bg-[#1E1936] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#C4B5FD] transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleOrderItem(item)}
                        className="h-10 inline-flex items-center gap-2 px-3.5 text-xs font-medium text-[#D7D8E6] hover:text-white border border-[#2C2C40] rounded-lg hover:bg-[#191926] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar del pedido</span>
                      </button>
                    </div>
                    {atMax && (
                      <p className="text-xs text-amber-300/90">
                        Alcanzaste el máximo disponible en stock ({formatNumber(maxStock)}).
                      </p>
                    )}
                  </div>
                ) : isOutOfStock ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#6F718A] bg-[#12121D] border border-[#232333] rounded-lg cursor-not-allowed"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Sin existencias</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleOrderItem(item)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Agregar al pedido</span>
                  </button>
                )}
              </div>
            );
          })()}

          {/* Inline min/max override */}
          <div className="pb-6 border-b border-[#1C1C29]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-white">
                Mínimo y máximo de este producto
              </h3>
              <span className="text-xs text-[#9899B0]">
                {RULE_SOURCE_LABEL[item.ruleSource]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sku-min-input"
                  className="block text-xs text-[#9899B0] mb-1.5"
                >
                  Stock mínimo
                </label>
                <input
                  id="sku-min-input"
                  type="number"
                  min={0}
                  value={minInput}
                  onChange={(e) => setMinInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#07070B] border border-[#262638] font-mono-num text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label
                  htmlFor="sku-max-input"
                  className="block text-xs text-[#9899B0] mb-1.5"
                >
                  Stock máximo
                </label>
                <input
                  id="sku-max-input"
                  type="number"
                  min={1}
                  value={maxInput}
                  onChange={(e) => setMaxInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#07070B] border border-[#262638] font-mono-num text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>

            {error && <p className="text-xs text-red-400 mt-2">{error}</p>}

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar regla</span>
              </button>
              {item.ruleSource === 'sku' && (
                <button
                  type="button"
                  onClick={() => onClearSkuRule(item.sku)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#9899B0] hover:text-white border border-[#232333] rounded-lg hover:bg-[#171722] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Quitar excepción</span>
                </button>
              )}
            </div>
          </div>

          {/* All original sheet columns */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-3">
              Datos originales en Google Sheets
            </h3>
            <dl className="divide-y divide-[#181824] border-t border-b border-[#181824]">
              {headers.map((header) => (
                <div
                  key={header}
                  className="py-2.5 flex items-baseline justify-between gap-4 text-sm"
                >
                  <dt className="text-[#8B8DA6] shrink-0 max-w-[45%] truncate">
                    {header}
                  </dt>
                  <dd className="text-[#F1F1F7] text-right break-words">
                    {item.cells[header] || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </aside>
    </div>
  );
}
