import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw, Save, Search } from 'lucide-react';
import type {
  CategoryBreakdown,
  EnrichedInventoryItem,
  ThresholdConfig,
  WarehouseSummary,
} from '../types/inventory';
import { formatCurrency, formatNumber, formatPercent } from '../lib/thresholds';
import { StatusText } from './StatusText';

interface OccupancyDashboardViewProps {
  items: EnrichedInventoryItem[];
  categories: CategoryBreakdown[];
  summary: WarehouseSummary;
  qrCatalogCount: number | null;
  thresholds: ThresholdConfig;
  onUpdateGlobal?: (
    globalMin: number,
    globalMax: number,
    warehouseCapacity: number | null,
  ) => void;
  onSetCategoryRule: (category: string, min: number, max: number) => void;
  onClearCategoryRule: (category: string) => void;
  onSetSkuRule: (sku: string, min: number, max: number) => void;
  onClearSkuRule: (sku: string) => void;
  onResetAllThresholds?: () => void;
}

const STATUS_CHART_COLORS = {
  agotado: '#EF4444',
  bajo: '#F59E0B',
  optimo: '#10B981',
  exceso: '#8B5CF6',
};

export function OccupancyDashboardView({
  items,
  categories,
  summary,
  qrCatalogCount,
  thresholds,
  onSetCategoryRule,
  onClearCategoryRule,
  onSetSkuRule,
  onClearSkuRule,
}: OccupancyDashboardViewProps) {
  const [editorTab, setEditorTab] = useState<'categoria' | 'sku'>('categoria');
  const [skuSearch, setSkuSearch] = useState('');
  const [draftCatRules, setDraftCatRules] = useState<
    Record<string, { min: string; max: string }>
  >({});
  const [draftSkuRules, setDraftSkuRules] = useState<
    Record<string, { min: string; max: string }>
  >({});

  const gaugePct = Math.min(Math.max(summary.occupancyPct, 0), 100);
  const gaugeColor =
    summary.occupancyPct > 100
      ? '#A78BFA'
      : summary.occupancyPct < 25
      ? '#EF4444'
      : summary.occupancyPct < 50
      ? '#F59E0B'
      : '#8B5CF6';

  const gaugeLabel =
    summary.occupancyPct > 100
      ? 'Sobre capacidad'
      : summary.occupancyPct < 25
      ? 'Ocupación crítica'
      : summary.occupancyPct < 50
      ? 'Nivel bajo'
      : 'Operación saludable';

  const radialData = [{ name: 'Ocupación', value: gaugePct, fill: gaugeColor }];

  const statusPieData = [
    {
      name: 'Agotado',
      value: summary.counts.agotado,
      color: STATUS_CHART_COLORS.agotado,
    },
    {
      name: 'Stock bajo',
      value: summary.counts.bajo,
      color: STATUS_CHART_COLORS.bajo,
    },
    {
      name: 'Óptimo',
      value: summary.counts.optimo,
      color: STATUS_CHART_COLORS.optimo,
    },
    {
      name: 'Exceso',
      value: summary.counts.exceso,
      color: STATUS_CHART_COLORS.exceso,
    },
  ];

  const categoryChartData = useMemo(
    () =>
      categories.slice(0, 12).map((c) => ({
        name: c.category.length > 18 ? `${c.category.slice(0, 16)}…` : c.category,
        fullName: c.category,
        occupancy: Number(c.occupancyPct.toFixed(1)),
        units: c.totalUnits,
        max: c.totalMax,
        skus: c.skuCount,
      })),
    [categories],
  );

  const filteredSkuItems = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    const base = q
      ? items.filter(
          (i) =>
            i.sku.toLowerCase().includes(q) ||
            i.name.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q),
        )
      : items;
    return base.slice(0, 60);
  }, [items, skuSearch]);

  const alertsTotal = summary.counts.agotado + summary.counts.bajo;

  return (
    <div className="space-y-6">
      {/* Flat KPI strip (without duplicate Ocupación card) */}
      <section
        aria-label="Indicadores de almacén"
        className="grid grid-cols-2 lg:grid-cols-4 border border-[#1E1E2C] bg-[#0D0D14] rounded-xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-[#1E1E2C]"
      >
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Productos (SKUs)</p>
          {qrCatalogCount !== null && qrCatalogCount > 0 ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-semibold text-white">
                {formatPercent((summary.totalSkus / qrCatalogCount) * 100)}
              </p>
              <p className="mt-1 font-mono-num text-xs text-[#8D8FA8] truncate">
                {formatNumber(summary.totalSkus)} de {formatNumber(qrCatalogCount)}{' '}
                <span className="font-sans text-[#6F718A]">del catálogo</span>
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
            <>
              <p className="mt-2 font-mono-num text-2xl font-semibold text-white">
                {formatNumber(summary.totalSkus)}
              </p>
              <p className="mt-1 text-xs text-[#6F718A] truncate">
                de {formatNumber(items.length)} en hoja
              </p>
            </>
          )}
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Unidades totales</p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-white">
            {formatNumber(summary.totalUnits)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">disponibles en almacén</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">Alertas de stock</p>
          <p
            className={`mt-2 font-mono-num text-2xl font-semibold ${
              alertsTotal > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {formatNumber(alertsTotal)}
          </p>
          <p className="mt-1 text-xs text-[#6F718A]">
            {summary.counts.agotado} agotados · {summary.counts.bajo} bajos
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#8D8FA8]">
            {summary.totalInventoryValue !== null
              ? 'Valor estimado'
              : 'Reabasto a máx.'}
          </p>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-white truncate">
            {summary.totalInventoryValue !== null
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

      {/* Top hero: Larger Occupancy radial gauge + SKU status donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#A78BFA]">Capacidad global del almacén</p>
            <h2 className="font-display text-xl font-semibold text-white mt-1">
              Porcentaje de ocupación
            </h2>
          </div>

          <div className="relative h-72 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                cx="50%"
                cy="55%"
                innerRadius="74%"
                outerRadius="98%"
                barSize={18}
                data={radialData}
                startAngle={210}
                endAngle={-30}
              >
                <PolarAngleAxis
                  type="number"
                  domain={[0, 100]}
                  angleAxisId={0}
                  tick={false}
                />
                <RadialBar
                  background={{ fill: '#1A1A28' }}
                  dataKey="value"
                  cornerRadius={10}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-4 pointer-events-none">
              <span className="font-mono-num text-5xl font-semibold text-white">
                {formatPercent(summary.occupancyPct)}
              </span>
              <span className="text-sm text-[#A6A7BD] mt-1.5">{gaugeLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#1C1C29] text-sm">
            <div>
              <p className="text-xs text-[#7D7F98]">Unidades actuales</p>
              <p className="font-mono-num text-base font-semibold text-white mt-0.5">
                {formatNumber(summary.totalUnits)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#7D7F98]">
                {summary.capacitySource === 'manual'
                  ? 'Capacidad física'
                  : 'Suma de máximos'}
              </p>
              <p className="font-mono-num text-base font-semibold text-[#C4B5FD] mt-0.5">
                {formatNumber(summary.effectiveWarehouseCapacity)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#7D7F98]">Prom. por SKU</p>
              <p className="font-mono-num text-base font-semibold text-white mt-0.5">
                {formatPercent(summary.avgSkuFillPct)}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-lg font-semibold text-white">
              Estado de SKUs en almacén
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              Clasificación basada en tus máximos y mínimos activos
            </p>
          </div>

          <div className="h-60 w-full my-auto">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData.filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={68}
                  outerRadius={96}
                  paddingAngle={2}
                  stroke="#0D0D14"
                  strokeWidth={2}
                >
                  {statusPieData
                    .filter((d) => d.value > 0)
                    .map((entry, idx) => (
                      <Cell key={`slice-${idx}`} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#11111A',
                    border: '1px solid #2A2A3E',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F1F7',
                  }}
                  formatter={(value: unknown) => [
                    `${formatNumber(Number(value ?? 0))} SKUs`,
                    '',
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-auto pt-4 border-t border-[#1C1C29] grid grid-cols-2 gap-x-6 gap-y-2.5">
            {statusPieData.map((row) => {
              const pct =
                summary.totalSkus > 0
                  ? (row.value / summary.totalSkus) * 100
                  : 0;
              return (
                <div
                  key={row.name}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 text-[#D7D8E6]">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: row.color }}
                      aria-hidden="true"
                    />
                    <span>{row.name}</span>
                  </div>
                  <div className="font-mono-num text-[#9899B0]">
                    <span className="text-white font-medium">
                      {formatNumber(row.value)}
                    </span>{' '}
                    · {formatPercent(pct)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Full-width category occupancy chart */}
      <section className="rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Porcentaje de ocupación por categoría
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              Comparación de existencias actuales contra el máximo asignado
            </p>
          </div>
          <span className="text-xs text-[#8D8FA8] whitespace-nowrap">
            Top {categoryChartData.length}
          </span>
        </div>

        {categoryChartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-sm text-[#7D7F98]">
            Sin categorías disponibles para graficar.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryChartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#1D1D2B"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, (dataMax: number) => Math.max(100, Math.ceil(dataMax / 10) * 10)]}
                  tick={{ fill: '#8D8FA8', fontSize: 11 }}
                  axisLine={{ stroke: '#232333' }}
                  tickLine={false}
                  unit="%"
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fill: '#D7D8E6', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#11111A',
                    border: '1px solid #2A2A3E',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F1F1F7',
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { units?: number; max?: number } }) => [
                    `${value}% (${formatNumber(props?.payload?.units ?? 0)} / ${formatNumber(props?.payload?.max ?? 0)} uds)`,
                    'Ocupación',
                  ]}
                  labelFormatter={(_label, payload) =>
                    payload?.[0]?.payload?.fullName ?? ''
                  }
                />
                <Bar dataKey="occupancy" radius={[0, 4, 4, 0]} maxBarSize={20}>
                  {categoryChartData.map((entry, idx) => (
                    <Cell
                      key={`cat-${idx}`}
                      fill={
                        entry.occupancy > 100
                          ? '#A78BFA'
                          : entry.occupancy < 25
                          ? '#EF4444'
                          : entry.occupancy < 50
                          ? '#F59E0B'
                          : '#7C3AED'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Granular threshold editor */}
      <section className="rounded-xl border border-[#1E1E2C] bg-[#0D0D14] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#1E1E2C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Reglas detalladas de mínimos y máximos
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              Los cambios se guardan localmente y recalculan el porcentaje al
              instante.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#07070B] border border-[#1E1E2C] self-start sm:self-center">
            <button
              type="button"
              onClick={() => setEditorTab('categoria')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                editorTab === 'categoria'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#9899B0] hover:text-white'
              }`}
            >
              Por categoría ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('sku')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                editorTab === 'sku'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#9899B0] hover:text-white'
              }`}
            >
              Por producto (SKU)
            </button>
          </div>
        </div>

        {editorTab === 'categoria' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E1E2C] bg-[#0A0A10] text-xs font-semibold text-[#A6A7BD]">
                  <th className="px-5 py-3">Categoría</th>
                  <th className="px-4 py-3 text-right">SKUs</th>
                  <th className="px-4 py-3 text-right">Unidades</th>
                  <th className="px-4 py-3 text-right">% Ocup.</th>
                  <th className="px-4 py-3 text-right">Mín. / SKU</th>
                  <th className="px-4 py-3 text-right">Máx. / SKU</th>
                  <th className="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171723]">
                {categories.map((cat) => {
                  const existingRule = thresholds.categoryRules[cat.category];
                  const draft = draftCatRules[cat.category] ?? {
                    min: String(existingRule?.min ?? thresholds.globalMin),
                    max: String(existingRule?.max ?? thresholds.globalMax),
                  };

                  return (
                    <tr
                      key={cat.category}
                      className="hover:bg-[#13131E] transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="text-sm font-medium text-white">
                          {cat.category}
                        </div>
                        <div className="text-[11px] text-[#7D7F98]">
                          {existingRule ? 'Regla propia' : 'Usando global'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-sm text-[#C2C3D6]">
                        {formatNumber(cat.skuCount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-sm text-white">
                        {formatNumber(cat.totalUnits)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-sm text-[#C4B5FD]">
                        {formatPercent(cat.occupancyPct)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Mínimo para ${cat.category}`}
                          value={draft.min}
                          onChange={(e) =>
                            setDraftCatRules((prev) => ({
                              ...prev,
                              [cat.category]: { ...draft, min: e.target.value },
                            }))
                          }
                          className="w-20 h-8 px-2 text-right rounded-md bg-[#07070B] border border-[#262638] font-mono-num text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={1}
                          aria-label={`Máximo para ${cat.category}`}
                          value={draft.max}
                          onChange={(e) =>
                            setDraftCatRules((prev) => ({
                              ...prev,
                              [cat.category]: { ...draft, max: e.target.value },
                            }))
                          }
                          className="w-20 h-8 px-2 text-right rounded-md bg-[#07070B] border border-[#262638] font-mono-num text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const minV = Math.max(0, Number(draft.min) || 0);
                              const maxV = Math.max(
                                minV || 1,
                                Number(draft.max) || 1,
                              );
                              onSetCategoryRule(cat.category, minV, maxV);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-md transition-colors cursor-pointer"
                          >
                            Guardar
                          </button>
                          {existingRule && (
                            <button
                              type="button"
                              onClick={() => {
                                onClearCategoryRule(cat.category);
                                setDraftCatRules((prev) => {
                                  const next = { ...prev };
                                  delete next[cat.category];
                                  return next;
                                });
                              }}
                              className="px-2 py-1.5 text-xs text-[#8D8FA8] hover:text-white cursor-pointer"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div>
            <div className="px-6 py-3 border-b border-[#1A1A27]">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[#7D7F98] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={skuSearch}
                  onChange={(e) => setSkuSearch(e.target.value)}
                  placeholder="Filtrar producto por SKU o nombre..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#07070B] border border-[#232333] text-xs text-white placeholder:text-[#666780] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E1E2C] bg-[#0A0A10] text-xs font-semibold text-[#A6A7BD]">
                    <th className="px-5 py-3">SKU</th>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Mín.</th>
                    <th className="px-4 py-3 text-right">Máx.</th>
                    <th className="px-5 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171723]">
                  {filteredSkuItems.map((item) => {
                    const existing = thresholds.skuRules[item.sku];
                    const draft = draftSkuRules[item.sku] ?? {
                      min: String(existing?.min ?? item.effectiveMin),
                      max: String(existing?.max ?? item.effectiveMax),
                    };
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#13131E] transition-colors"
                      >
                        <td className="px-5 py-2.5 font-mono-num text-xs text-[#C4B5FD] whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="px-4 py-2.5 text-sm text-white max-w-[260px] truncate">
                          {item.name}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-sm text-white">
                          {formatNumber(item.stock)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <StatusText status={item.status} compact />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Mínimo para ${item.sku}`}
                            value={draft.min}
                            onChange={(e) =>
                              setDraftSkuRules((prev) => ({
                                ...prev,
                                [item.sku]: { ...draft, min: e.target.value },
                              }))
                            }
                            className="w-20 h-8 px-2 text-right rounded-md bg-[#07070B] border border-[#262638] font-mono-num text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min={1}
                            aria-label={`Máximo para ${item.sku}`}
                            value={draft.max}
                            onChange={(e) =>
                              setDraftSkuRules((prev) => ({
                                ...prev,
                                [item.sku]: { ...draft, max: e.target.value },
                              }))
                            }
                            className="w-20 h-8 px-2 text-right rounded-md bg-[#07070B] border border-[#262638] font-mono-num text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
                          />
                        </td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const minV = Math.max(0, Number(draft.min) || 0);
                                const maxV = Math.max(
                                  minV || 1,
                                  Number(draft.max) || 1,
                                );
                                onSetSkuRule(item.sku, minV, maxV);
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-md transition-colors cursor-pointer"
                            >
                              Guardar
                            </button>
                            {existing && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClearSkuRule(item.sku);
                                  setDraftSkuRules((prev) => {
                                    const next = { ...prev };
                                    delete next[item.sku];
                                    return next;
                                  });
                                }}
                                className="px-2 py-1.5 text-xs text-[#8D8FA8] hover:text-white cursor-pointer"
                              >
                                Quitar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {items.length > 60 && (
              <div className="px-6 py-3 border-t border-[#1A1A27] text-xs text-[#7D7F98]">
                Mostrando primeros {filteredSkuItems.length} resultados. Usa el
                buscador para localizar cualquier SKU específico.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
