import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, FileDown, FileSpreadsheet } from 'lucide-react';
import type {
  CategoryBreakdown,
  EnrichedInventoryItem,
  WarehouseSummary,
} from '../types/inventory';
import { formatNumber, formatPercent } from '../lib/thresholds';
import { StatusText } from './StatusText';

interface AlertsAnalyticsViewProps {
  items: EnrichedInventoryItem[];
  categories: CategoryBreakdown[];
  summary: WarehouseSummary;
  onSelectItem: (item: EnrichedInventoryItem) => void;
  onExportAlertsExcel: (alertItems: EnrichedInventoryItem[]) => void;
  onExportAlertsPdf: (alertItems: EnrichedInventoryItem[]) => void;
}

export function AlertsAnalyticsView({
  items,
  categories,
  summary,
  onSelectItem,
  onExportAlertsExcel,
  onExportAlertsPdf,
}: AlertsAnalyticsViewProps) {
  const [chartMode, setChartMode] = useState<'criticos' | 'volumen'>('criticos');

  const alertItems = useMemo(() => {
    return items
      .filter((i) => i.status === 'agotado' || i.status === 'bajo')
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'agotado' ? -1 : 1;
        }
        return a.fillPct - b.fillPct;
      });
  }, [items]);

  const comparisonData = useMemo(() => {
    const source =
      chartMode === 'criticos'
        ? [...items].sort((a, b) => a.fillPct - b.fillPct).slice(0, 10)
        : [...items].sort((a, b) => b.stock - a.stock).slice(0, 10);

    return source.map((i) => ({
      name: i.sku.length > 12 ? `${i.sku.slice(0, 11)}…` : i.sku,
      fullName: `${i.sku} — ${i.name}`,
      stock: i.stock,
      min: i.effectiveMin,
      max: i.effectiveMax,
    }));
  }, [items, chartMode]);

  const categoryUnitsData = useMemo(
    () =>
      categories.slice(0, 10).map((c) => ({
        name:
          c.category.length > 14 ? `${c.category.slice(0, 13)}…` : c.category,
        fullName: c.category,
        units: c.totalUnits,
      })),
    [categories],
  );

  const alertsTotal = summary.counts.agotado + summary.counts.bajo;

  return (
    <div className="space-y-6">
      {/* Low stock inline notice moved from Existencias */}
      {alertsTotal > 0 && (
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
          <a
            href="#lista-alertas-stock"
            className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Ver alertas
          </a>
        </div>
      )}

      {/* KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#1E1E2C] bg-[#0D0D14] rounded-xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-[#1E1E2C]">
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">SKUs agotados</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-red-400">
            {formatNumber(summary.counts.agotado)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">existencia en cero</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Stock bajo</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-amber-400">
            {formatNumber(summary.counts.bajo)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">en o debajo del mínimo</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Déficit al mínimo</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-white">
            {formatNumber(summary.lowStockUnitsDeficit)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">unidades para cubrir mín.</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Reabasto al máximo</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-[#C4B5FD]">
            {formatNumber(summary.reorderUnitsTotal)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">unidades sugeridas</p>
        </div>
      </section>

      {/* Analytical charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Existencia actual vs mínimo y máximo
              </h3>
              <p className="text-xs text-[#8D8FA8] mt-0.5">
                Comparativa rápida de 10 productos
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07070B] border border-[#1E1E2C]">
              <button
                type="button"
                onClick={() => setChartMode('criticos')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  chartMode === 'criticos'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#9899B0] hover:text-white'
                }`}
              >
                Más críticos
              </button>
              <button
                type="button"
                onClick={() => setChartMode('volumen')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  chartMode === 'volumen'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#9899B0] hover:text-white'
                }`}
              >
                Mayor volumen
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonData}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid
                  stroke="#1D1D2B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#9899B0', fontSize: 10 }}
                  axisLine={{ stroke: '#232333' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#8D8FA8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11111A',
                    border: '1px solid #2A2A3E',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F1F7',
                  }}
                  labelFormatter={(_l, p) => p?.[0]?.payload?.fullName ?? ''}
                />
                <Legend wrapperStyle={{ fontSize: '11px', color: '#A6A7BD' }} />
                <Bar
                  dataKey="stock"
                  name="Existencia"
                  fill="#8B5CF6"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="min"
                  name="Mínimo"
                  fill="#F59E0B"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="max"
                  name="Máximo"
                  fill="#2E2E44"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-white">
              Unidades por categoría
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              Concentración de inventario disponible
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryUnitsData}
                margin={{ top: 8, right: 12, left: 0, bottom: 18 }}
              >
                <CartesianGrid
                  stroke="#1D1D2B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#9899B0', fontSize: 10 }}
                  axisLine={{ stroke: '#232333' }}
                  tickLine={false}
                  angle={-25}
                  textAnchor="end"
                  height={44}
                />
                <YAxis
                  tick={{ fill: '#8D8FA8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11111A',
                    border: '1px solid #2A2A3E',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F1F7',
                  }}
                  formatter={(v: unknown) => [
                    `${formatNumber(Number(v ?? 0))} uds`,
                    'Existencia',
                  ]}
                  labelFormatter={(_l, p) => p?.[0]?.payload?.fullName ?? ''}
                />
                <Bar dataKey="units" radius={[4, 4, 0, 0]} maxBarSize={32}>
                  {categoryUnitsData.map((_e, idx) => (
                    <Cell
                      key={`u-${idx}`}
                      fill={
                        idx === 0
                          ? '#8B5CF6'
                          : idx === 1
                          ? '#7C3AED'
                          : idx === 2
                          ? '#6D28D9'
                          : '#4C1D95'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Reorder / Low-stock alerts table */}
      <section
        id="lista-alertas-stock"
        className="scroll-mt-20 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-[#1E1E2C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Lista de alertas y reposición sugerida
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              {alertItems.length === 0
                ? 'Todos los productos están sobre el mínimo configurado.'
                : `${formatNumber(alertItems.length)} productos priorizados por urgencia`}
            </p>
          </div>

          {alertItems.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onExportAlertsExcel(alertItems)}
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#07070B] border border-[#262638] text-xs font-medium text-[#E4E4F0] hover:border-[#8B5CF6] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Excel alertas</span>
              </button>
              <button
                type="button"
                onClick={() => onExportAlertsPdf(alertItems)}
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>PDF alertas</span>
              </button>
            </div>
          )}
        </div>

        {alertItems.length === 0 ? (
          <div className="py-14 px-6 text-center text-sm text-[#9899B0]">
            No hay alertas activas con los máximos y mínimos actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E1E2C] bg-[#0A0A10] text-xs font-semibold text-[#A6A7BD]">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3 hidden md:table-cell">Categoría</th>
                  <th className="px-4 py-3 text-right">Actual</th>
                  <th className="px-4 py-3 text-right">Mín.</th>
                  <th className="px-4 py-3 text-right">Máx.</th>
                  <th className="px-4 py-3 text-right">% Ocup.</th>
                  <th className="px-4 py-3 text-right">Pedir p/ máx.</th>
                  <th className="px-5 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171723]">
                {alertItems.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelectItem(item)}
                    className="hover:bg-[#141421] transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-2.5 font-mono-num text-xs text-[#C4B5FD] whitespace-nowrap">
                      {item.sku}
                    </td>
                    <td className="px-4 py-2.5 text-sm font-medium text-white max-w-[260px] truncate">
                      {item.name}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-[#9899B0] hidden md:table-cell whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-sm font-semibold text-white">
                      {formatNumber(item.stock)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-xs text-[#8D8FA8]">
                      {formatNumber(item.effectiveMin)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-xs text-[#8D8FA8]">
                      {formatNumber(item.effectiveMax)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-xs text-[#D7D8E6]">
                      {formatPercent(item.fillPct)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-sm font-semibold text-[#C4B5FD]">
                      {formatNumber(item.reorderToMax)}
                    </td>
                    <td className="px-5 py-2.5 whitespace-nowrap">
                      <StatusText status={item.status} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
