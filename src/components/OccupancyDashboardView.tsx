import { useEffect, useMemo, useState } from 'react';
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
import { formatNumber, formatPercent } from '../lib/thresholds';
import { StatusText } from './StatusText';

interface OccupancyDashboardViewProps {
  items: EnrichedInventoryItem[];
  categories: CategoryBreakdown[];
  summary: WarehouseSummary;
  thresholds: ThresholdConfig;
  onUpdateGlobal: (
    globalMin: number,
    globalMax: number,
    warehouseCapacity: number | null,
  ) => void;
  onSetCategoryRule: (category: string, min: number, max: number) => void;
  onClearCategoryRule: (category: string) => void;
  onSetSkuRule: (sku: string, min: number, max: number) => void;
  onClearSkuRule: (sku: string) => void;
  onResetAllThresholds: () => void;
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
  thresholds,
  onUpdateGlobal,
  onSetCategoryRule,
  onClearCategoryRule,
  onSetSkuRule,
  onClearSkuRule,
  onResetAllThresholds,
}: OccupancyDashboardViewProps) {
  const [globalMinInput, setGlobalMinInput] = useState(
    String(thresholds.globalMin),
  );
  const [globalMaxInput, setGlobalMaxInput] = useState(
    String(thresholds.globalMax),
  );
  const [capacityInput, setCapacityInput] = useState(
    thresholds.warehouseCapacity ? String(thresholds.warehouseCapacity) : '',
  );
  const [globalFeedback, setGlobalFeedback] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [editorTab, setEditorTab] = useState<'categoria' | 'sku'>('categoria');
  const [skuSearch, setSkuSearch] = useState('');
  const [draftCatRules, setDraftCatRules] = useState<
    Record<string, { min: string; max: string }>
  >({});
  const [draftSkuRules, setDraftSkuRules] = useState<
    Record<string, { min: string; max: string }>
  >({});

  useEffect(() => {
    setGlobalMinInput(String(thresholds.globalMin));
    setGlobalMaxInput(String(thresholds.globalMax));
    setCapacityInput(
      thresholds.warehouseCapacity ? String(thresholds.warehouseCapacity) : '',
    );
  }, [thresholds.globalMin, thresholds.globalMax, thresholds.warehouseCapacity]);

  const handleSaveGlobal = () => {
    const minVal = Number(globalMinInput);
    const maxVal = Number(globalMaxInput);
    const capTrim = capacityInput.trim();
    const capVal = capTrim === '' ? null : Number(capTrim);

    if (!Number.isFinite(minVal) || minVal < 0) {
      setGlobalError('El mínimo global debe ser 0 o mayor.');
      return;
    }
    if (!Number.isFinite(maxVal) || maxVal <= 0 || maxVal < minVal) {
      setGlobalError('El máximo global debe ser mayor que 0 y >= mínimo.');
      return;
    }
    if (capVal !== null && (!Number.isFinite(capVal) || capVal <= 0)) {
      setGlobalError('La capacidad física total debe ser un número positivo.');
      return;
    }

    setGlobalError(null);
    onUpdateGlobal(minVal, maxVal, capVal);
    setGlobalFeedback('Parámetros actualizados');
    window.setTimeout(() => setGlobalFeedback(null), 2200);
  };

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

  const ruleCount =
    Object.keys(thresholds.categoryRules).length +
    Object.keys(thresholds.skuRules).length;

  return (
    <div className="space-y-6">
      {/* Top hero: Occupancy radial gauge + Global min/max controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Radial gauge panel */}
        <div className="lg:col-span-5 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#A78BFA]">Capacidad global del almacén</p>
            <h2 className="font-display text-xl font-semibold text-white mt-1">
              Porcentaje de ocupación
            </h2>
          </div>

          <div className="relative h-56 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart
                cx="50%"
                cy="56%"
                innerRadius="72%"
                outerRadius="96%"
                barSize={14}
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
                  cornerRadius={8}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pt-4 pointer-events-none">
              <span className="font-mono-num text-4xl font-semibold text-white">
                {formatPercent(summary.occupancyPct)}
              </span>
              <span className="text-xs text-[#A6A7BD] mt-1">{gaugeLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#1C1C29] text-sm">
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
          </div>
        </div>

        {/* Global min/max & warehouse capacity controls */}
        <div className="lg:col-span-7 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Configuración de máximos y mínimos
                </h2>
                <p className="text-sm text-[#9899B0] mt-1">
                  Define los umbrales base para calcular alertas y porcentaje de
                  almacén. Puedes crear excepciones por categoría o por SKU abajo.
                </p>
              </div>
              <button
                type="button"
                onClick={onResetAllThresholds}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9899B0] hover:text-white border border-[#232333] rounded-lg hover:bg-[#171722] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer todo</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="global-min-input"
                  className="block text-xs font-medium text-[#C2C3D6] mb-1.5"
                >
                  Mínimo global por SKU
                </label>
                <input
                  id="global-min-input"
                  type="number"
                  min={0}
                  value={globalMinInput}
                  onChange={(e) => setGlobalMinInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#07070B] border border-[#262638] font-mono-num text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
                <p className="text-[11px] text-[#6F718A] mt-1">
                  Dispara alerta de stock bajo
                </p>
              </div>
              <div>
                <label
                  htmlFor="global-max-input"
                  className="block text-xs font-medium text-[#C2C3D6] mb-1.5"
                >
                  Máximo global por SKU
                </label>
                <input
                  id="global-max-input"
                  type="number"
                  min={1}
                  value={globalMaxInput}
                  onChange={(e) => setGlobalMaxInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#07070B] border border-[#262638] font-mono-num text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
                <p className="text-[11px] text-[#6F718A] mt-1">
                  Referencia de 100% por producto
                </p>
              </div>
              <div>
                <label
                  htmlFor="warehouse-capacity-input"
                  className="block text-xs font-medium text-[#C2C3D6] mb-1.5"
                >
                  Capacidad total almacén
                </label>
                <input
                  id="warehouse-capacity-input"
                  type="number"
                  min={1}
                  placeholder={formatNumber(summary.totalCapacityFromMax)}
                  value={capacityInput}
                  onChange={(e) => setCapacityInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-lg bg-[#07070B] border border-[#262638] font-mono-num text-sm text-white placeholder:text-[#55566E] focus:outline-none focus:border-[#8B5CF6]"
                />
                <p className="text-[11px] text-[#6F718A] mt-1">
                  Opcional · vacío usa suma de máx.
                </p>
              </div>
            </div>

            {globalError && (
              <p className="mt-3 text-xs text-red-400">{globalError}</p>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-[#1C1C29] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-xs text-[#9899B0]">
              <span>
                Llenado promedio SKU:{' '}
                <strong className="font-mono-num text-white">
                  {formatPercent(summary.avgSkuFillPct)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Reglas personalizadas:{' '}
                <strong className="font-mono-num text-[#C4B5FD]">
                  {ruleCount}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              {globalFeedback && (
                <span className="text-xs text-emerald-400">
                  {globalFeedback}
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveGlobal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Aplicar parámetros</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Analytical charts row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6">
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
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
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
                    width={126}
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
                  <Bar dataKey="occupancy" radius={[0, 4, 4, 0]} maxBarSize={18}>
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
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#1E1E2C] bg-[#0D0D14] p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-white">
              Estado de SKUs en almacén
            </h3>
            <p className="text-xs text-[#8D8FA8] mt-0.5">
              Clasificación basada en tus máximos y mínimos activos
            </p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData.filter((d) => d.value > 0)}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={82}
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

          <div className="mt-auto pt-4 border-t border-[#1C1C29] space-y-2.5">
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
