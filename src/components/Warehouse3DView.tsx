import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  Package,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  BasementQuadrantId,
  BuildingVisibilityMode,
  EnrichedInventoryItem,
  UbicacionRecord,
} from '../types/inventory';
import {
  groupUbicacionesByWarehouse,
  itemMatchesGroupedLocation,
  resolveItemQuadrants,
  resolveItemRackMatches,
  type GroupedUbicacion,
} from '../lib/sheets';
import {
  BASEMENT_QUADRANTS,
  QUADRANT_MAP,
  createWarehouseScene,
  type ProjectedLabelPosition,
  type UpperLevelVisibility,
  type WarehouseSceneController,
} from '../lib/warehouseScene';
import { DriveImage } from './DriveImage';
import { StatusText } from './StatusText';

interface Warehouse3DViewProps {
  items: EnrichedInventoryItem[];
  ubicaciones: UbicacionRecord[];
  driveToken: string | null;
  onRequestConnectDrive: () => void;
  onDriveUnauthorized: () => void;
  onOpenLightbox: (url: string, fileName: string, item: EnrichedInventoryItem) => void;
  onSelectItem: (item: EnrichedInventoryItem) => void;
}

export function Warehouse3DView({
  items,
  ubicaciones,
  driveToken,
  onRequestConnectDrive,
  onDriveUnauthorized,
  onOpenLightbox,
  onSelectItem,
}: Warehouse3DViewProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<WarehouseSceneController | null>(null);
  const labelRefs = useRef<Record<BasementQuadrantId, HTMLButtonElement | null>>({
    sotano1: null,
    sotano2: null,
    sotano3: null,
    sotano4: null,
    sotano5: null,
    sotano6: null,
  });

  const [selectedWarehouseKey, setSelectedWarehouseKey] = useState<string>('sotano');
  const [expandedLocationKeys, setExpandedLocationKeys] = useState<Record<string, boolean>>({});
  const [buildingMode, setBuildingMode] = useState<BuildingVisibilityMode>('transparent');
  const [upperVisibility, setUpperVisibility] = useState<UpperLevelVisibility>({
    sotano5: false,
    sotano6: false,
  });
  const [selectedQuadrant, setSelectedQuadrant] = useState<BasementQuadrantId | null>(null);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const [productQuery, setProductQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  // Deduplicate identical ALMACEN names and group locations sharing the same starting prefix into one warehouse
  const groupedWarehouses = useMemo(
    () => groupUbicacionesByWarehouse(ubicaciones),
    [ubicaciones],
  );

  // If a previously selected warehouse prefix is removed from the sheet, fall back to principal 3D warehouse
  useEffect(() => {
    if (!groupedWarehouses.some((w) => w.key === selectedWarehouseKey)) {
      const fallback = groupedWarehouses[0]?.key ?? 'sotano';
      setSelectedWarehouseKey(fallback);
    }
  }, [selectedWarehouseKey, groupedWarehouses]);

  const activeWarehouse = useMemo(
    () =>
      groupedWarehouses.find((w) => w.key === selectedWarehouseKey) ??
      groupedWarehouses[0],
    [groupedWarehouses, selectedWarehouseKey],
  );

  const isPrincipalView = activeWarehouse?.isPrincipal3D ?? true;

  const totalUniqueLocations = useMemo(
    () => groupedWarehouses.reduce((sum, w) => sum + w.locations.length, 0),
    [groupedWarehouses],
  );

  const toggleLocationExpanded = (key: string) => {
    setExpandedLocationKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Map every inventory item to its resolved basement quadrant(s)
  const itemQuadrantMap = useMemo(() => {
    const map = new Map<string, BasementQuadrantId[]>();
    for (const item of items) {
      map.set(item.id, resolveItemQuadrants(item, ubicaciones));
    }
    return map;
  }, [items, ubicaciones]);

  // Group inventory items by quadrant
  const itemsByQuadrant = useMemo(() => {
    const grouped: Record<BasementQuadrantId, EnrichedInventoryItem[]> = {
      sotano1: [],
      sotano2: [],
      sotano3: [],
      sotano4: [],
      sotano5: [],
      sotano6: [],
    };
    for (const item of items) {
      const qs = itemQuadrantMap.get(item.id) ?? [];
      for (const qId of qs) {
        grouped[qId].push(item);
      }
    }
    return grouped;
  }, [items, itemQuadrantMap]);

  const principalMappedCount = useMemo(
    () =>
      items.filter((item) => (itemQuadrantMap.get(item.id) ?? []).length > 0).length,
    [items, itemQuadrantMap],
  );

  // Group ubicaciones catalog rows by quadrant
  const ubicacionesByQuadrant = useMemo(() => {
    const grouped: Record<BasementQuadrantId, UbicacionRecord[]> = {
      sotano1: [],
      sotano2: [],
      sotano3: [],
      sotano4: [],
      sotano5: [],
      sotano6: [],
    };
    for (const rec of ubicaciones) {
      if (rec.quadrantId) {
        grouped[rec.quadrantId].push(rec);
      }
    }
    return grouped;
  }, [ubicaciones]);

  // Search matches across products
  const searchResults = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter((item) => {
        const haystack = [
          item.sku,
          item.name,
          item.category,
          item.location,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 8);
  }, [items, productQuery]);

  // Highlighted quadrants driven by active search query or selected product
  const highlightedQuadrants = useMemo<BasementQuadrantId[]>(() => {
    if (productQuery.trim()) {
      const found = new Set<BasementQuadrantId>();
      for (const item of searchResults) {
        const qs = itemQuadrantMap.get(item.id) ?? [];
        qs.forEach((qId) => found.add(qId));
      }
      return Array.from(found);
    }
    if (focusedItemId) {
      return itemQuadrantMap.get(focusedItemId) ?? [];
    }
    return [];
  }, [productQuery, searchResults, focusedItemId, itemQuadrantMap]);

  // Initialize Three.js scene once when showing the principal 3D warehouse
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || !isPrincipalView) return;

    const controller = createWarehouseScene({
      container: host,
      onSelectQuadrant: (id) => {
        setSelectedQuadrant(id);
        setFocusedItemId(null);
      },
      onProjectLabels: (positions: ProjectedLabelPosition[]) => {
        for (const p of positions) {
          const el = labelRefs.current[p.id];
          if (!el) continue;
          if (!p.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      },
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [isPrincipalView]);

  // Sync exterior building mode
  useEffect(() => {
    controllerRef.current?.setBuildingMode(buildingMode);
  }, [buildingMode]);

  // Sync optional upper-level decks (Sótano 5 & Sótano 6)
  useEffect(() => {
    controllerRef.current?.setUpperVisibility(upperVisibility);
  }, [upperVisibility]);

  // Sync selected quadrant highlight
  useEffect(() => {
    controllerRef.current?.setSelectedQuadrant(selectedQuadrant);
  }, [selectedQuadrant]);

  // Sync product-search highlight
  useEffect(() => {
    controllerRef.current?.setHighlightedQuadrants(highlightedQuadrants);
  }, [highlightedQuadrants]);

  const toggleUpperQuadrant = (id: 'sotano5' | 'sotano6') => {
    const nextVal = !upperVisibility[id];
    const belowId: BasementQuadrantId = id === 'sotano5' ? 'sotano1' : 'sotano4';
    setUpperVisibility((prev) => ({ ...prev, [id]: nextVal }));
    if (!nextVal && selectedQuadrant === id) {
      setSelectedQuadrant(null);
    } else if (nextVal && selectedQuadrant === belowId) {
      setSelectedQuadrant(id);
    }
  };

  const syncVisibilityForQuadrant = (id: BasementQuadrantId) => {
    if (id === 'sotano5' || id === 'sotano6') {
      setUpperVisibility((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    } else if (id === 'sotano1') {
      setUpperVisibility((prev) => (prev.sotano5 ? { ...prev, sotano5: false } : prev));
    } else if (id === 'sotano4') {
      setUpperVisibility((prev) => (prev.sotano6 ? { ...prev, sotano6: false } : prev));
    }
  };

  const handleSelectAndFocusQuadrant = (id: BasementQuadrantId) => {
    syncVisibilityForQuadrant(id);
    setSelectedQuadrant(id);
    setFocusedItemId(null);
    controllerRef.current?.focusQuadrant(id);
  };

  const handlePickSearchItem = (item: EnrichedInventoryItem) => {
    const qs = itemQuadrantMap.get(item.id) ?? [];
    setProductQuery(item.sku || item.name);
    setSearchOpen(false);
    setFocusedItemId(item.id);
    if (qs.length > 0) {
      const target = qs[0];
      syncVisibilityForQuadrant(target);
      setSelectedQuadrant(target);
      controllerRef.current?.focusQuadrant(target);
    }
  };

  const handleClearSearch = () => {
    setProductQuery('');
    setFocusedItemId(null);
    setSearchOpen(false);
  };

  const handleResetView = () => {
    setSelectedQuadrant(null);
    setFocusedItemId(null);
    controllerRef.current?.resetCamera();
  };

  const activeQuadrantMeta = selectedQuadrant ? QUADRANT_MAP[selectedQuadrant] : null;
  const activeQuadrantItems = selectedQuadrant ? itemsByQuadrant[selectedQuadrant] : [];
  const activeQuadrantUbicaciones = selectedQuadrant
    ? ubicacionesByQuadrant[selectedQuadrant]
    : [];

  return (
    <div className="space-y-4">
      {/* Compact Top Control Bar (Dynamic Warehouse selector + live Product Locator) */}
      <div className="space-y-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {groupedWarehouses.map((wh) => {
              const active = activeWarehouse?.key === wh.key;
              const whSkuCount = items.filter((item) =>
                wh.locations.some((loc) =>
                  loc.quadrantId
                    ? (itemQuadrantMap.get(item.id) ?? []).includes(loc.quadrantId)
                    : itemMatchesGroupedLocation(item, loc),
                ),
              ).length;
              return (
                <button
                  key={wh.key}
                  type="button"
                  onClick={() => {
                    setSelectedWarehouseKey(wh.key);
                    if (!wh.isPrincipal3D) setSelectedQuadrant(null);
                  }}
                  className={`h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A152E] border-[#8B5CF6]/70 text-white'
                      : 'bg-[#0D0D14] border-[#232333] text-[#C2C3D6] hover:text-white hover:border-[#3A3A54]'
                  }`}
                >
                  <Building2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      wh.isPrincipal3D ? 'text-[#A78BFA]' : ''
                    }`}
                  />
                  <span>{wh.label}</span>
                  <span className="font-mono-num text-[11px] text-[#9899B0]">
                    {wh.locations.length} ubic. · {whSkuCount} SKUs
                  </span>
                </button>
              );
            })}

            {/* Subtle hint when additional warehouses have not been added yet */}
            {groupedWarehouses.length < 3 && (
              <div className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border border-dashed border-[#262638] text-[11px] text-[#6F718A] whitespace-nowrap shrink-0">
                <span>
                  Nuevos prefijos en <strong className="text-[#9899B0] font-medium">ALMACEN</strong> crean otra bodega
                </span>
              </div>
            )}
          </div>

          {/* Product Locator Search */}
        <div className="relative w-full md:w-80 lg:w-96">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6F718A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={productQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setProductQuery(e.target.value);
                setFocusedItemId(null);
                setSearchOpen(true);
              }}
              placeholder="Buscar producto o SKU para ubicarlo en 3D..."
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#0D0D14] border border-[#232333] focus:border-[#8B5CF6] focus:outline-none text-xs text-white placeholder:text-[#6F718A]"
            />
            {productQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Limpiar búsqueda"
                className="p-1 text-[#7D7F98] hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchOpen && productQuery.trim() !== '' && (
            <div className="absolute right-0 mt-1.5 w-full rounded-lg bg-[#0D0D14] border border-[#26263A] shadow-2xl z-30 overflow-hidden">
              {searchResults.length === 0 ? (
                <div className="px-3.5 py-4 text-xs text-[#8D8FA8] text-center">
                  No se encontraron productos para “{productQuery}”.
                </div>
              ) : (
                <ul className="divide-y divide-[#181824] max-h-72 overflow-y-auto">
                  {searchResults.map((item) => {
                    const qs = itemQuadrantMap.get(item.id) ?? [];
                    const rackMatches = resolveItemRackMatches(item, ubicaciones);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handlePickSearchItem(item)}
                          className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-[#171525] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-[11px] font-semibold text-[#C4B5FD]">
                                {item.sku}
                              </span>
                              <span className="text-xs text-white truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8D8FA8]">
                              <MapPin className="w-3 h-3 shrink-0 text-[#7D7F98]" />
                              <span className="truncate">
                                {qs.length > 0
                                  ? qs.map((qId) => QUADRANT_MAP[qId].label).join(', ')
                                  : item.location || 'Sin ubicación asignada'}
                                {rackMatches.length > 0 ? ` · ${rackMatches.join(', ')}` : ''}
                              </span>
                            </div>
                          </div>
                          <span className="font-mono-num text-xs font-medium text-[#E4E4F0] shrink-0">
                            {item.stock} {item.unit}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Subtle live sheet connection line with deduplicated counts */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D7F98] px-0.5">
        <span>
          <span className="font-mono-num text-[#E4E4F0]">{groupedWarehouses.length}</span>{' '}
          {groupedWarehouses.length === 1 ? 'bodega' : 'bodegas'} ·{' '}
          <span className="font-mono-num text-[#E4E4F0]">{totalUniqueLocations}</span>{' '}
          {totalUniqueLocations === 1 ? 'ubicación única' : 'ubicaciones únicas'} ·{' '}
          <span className="font-mono-num text-[#C4B5FD]">{principalMappedCount}</span>{' '}
          {principalMappedCount === 1 ? 'SKU ubicado' : 'SKUs ubicados'} en Bodega Principal
        </span>
      </div>
      </div>

      {/* Extra Warehouse Detail View (automatically rendered for new warehouse prefixes in ubicaciones) */}
      {!isPrincipalView && activeWarehouse ? (
        <div className="rounded-xl border border-[#1C1C29] bg-[#0B0C14] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1A1B2A] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                {activeWarehouse.label}
              </h2>
              <p className="text-xs text-[#8D8FA8] mt-1">
                Ubicaciones agrupadas por nombre desde la hoja <strong className="text-[#C2C3D6]">ubicaciones</strong>. La vista 3D se agregará al recibir su plano.
              </p>
            </div>
            <div className="text-right font-mono-num text-xs text-[#C4B5FD] shrink-0">
              {activeWarehouse.locations.length}{' '}
              {activeWarehouse.locations.length === 1 ? 'ubicación' : 'ubicaciones'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeWarehouse.locations.map((loc: GroupedUbicacion) => {
              const locItems = items.filter((item) =>
                itemMatchesGroupedLocation(item, loc),
              );
              const isExpanded = Boolean(expandedLocationKeys[loc.key]);
              return (
                <div
                  key={loc.key}
                  className="rounded-xl bg-[#10111B] border border-[#222336] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleLocationExpanded(loc.key)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#151624] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {loc.label}
                      </p>
                      <p className="text-[11px] text-[#8D8FA8] mt-0.5 font-mono-num">
                        {loc.racks.length} {loc.racks.length === 1 ? 'código RACK' : 'códigos RACK'} · {locItems.length} SKUs
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#8D8FA8] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8D8FA8] shrink-0" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-[#1C1D2D] space-y-3">
                      {loc.racks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {loc.racks.map((r, idx) => (
                            <div
                              key={`${r.rack}-${r.locacion}-${idx}`}
                              className="rounded-md bg-[#161826] border border-[#26283E] px-2.5 py-1 text-[11px]"
                            >
                              <span className="font-mono-num font-semibold text-white">
                                {r.rack || '—'}
                              </span>
                              {r.locacion && (
                                <span className="text-[#8D8FA8] ml-1.5">{r.locacion}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {locItems.length === 0 ? (
                        <p className="text-xs text-[#7D7F98]">
                          Sin productos asignados en existencias.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {locItems.map((item) => (
                            <li key={item.id}>
                              <div className="w-full rounded-lg border border-[#1F2030] hover:border-[#373854] bg-[#11121D] p-2 flex items-center gap-2.5 transition-colors">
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
                                <button
                                  type="button"
                                  onClick={() => onSelectItem(item)}
                                  className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium text-white truncate">
                                      {item.name}
                                    </p>
                                    <p className="font-mono-num text-[11px] text-[#A78BFA]">
                                      {item.sku} · {item.location}
                                    </p>
                                  </div>
                                  <span className="font-mono-num text-xs font-semibold text-white shrink-0">
                                    {item.stock}
                                  </span>
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
      <div className="space-y-4">
      {/* Main 3D Viewport Container */}
      <div className="relative w-full h-[calc(100vh-250px)] min-h-[480px] max-h-[680px] rounded-xl border border-[#1C1C29] bg-[#090A12] overflow-hidden">
        {/* Isolated empty mount point for Three.js WebGL canvas */}
        <div
          ref={canvasHostRef}
          className="absolute inset-0 w-full h-full"
          aria-label="Modelo 3D interactivo de Bodega Principal"
        />

        {/* Projected Floating Quadrant Labels (pointer-events-auto for direct click) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {BASEMENT_QUADRANTS.map((q) => {
            const count = itemsByQuadrant[q.id].length;
            const isSelected = selectedQuadrant === q.id;
            const isHighlighted = highlightedQuadrants.includes(q.id);
            return (
              <button
                key={q.id}
                type="button"
                ref={(el) => {
                  labelRefs.current[q.id] = el;
                }}
                onClick={() => handleSelectAndFocusQuadrant(q.id)}
                style={{
                  opacity: 0,
                  borderColor:
                    isSelected || isHighlighted ? q.color : 'rgba(58, 59, 85, 0.85)',
                }}
                className={`absolute top-0 left-0 px-2.5 py-1.5 rounded-md border text-left transition-colors cursor-pointer whitespace-nowrap select-none ${
                  isSelected || isHighlighted
                    ? 'bg-[#12121F] text-white shadow-lg'
                    : 'bg-[#0B0C14]/90 text-[#E4E4F0] hover:bg-[#141524]'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rounded-[2px] mr-1.5 align-middle"
                  style={{ backgroundColor: q.color }}
                />
                <span className="text-[11px] font-semibold align-middle">
                  {q.label}
                </span>
                <span className="font-mono-num text-[10px] text-[#9899B0] ml-2 align-middle">
                  {count} SKU
                </span>
              </button>
            );
          })}
        </div>

        {/* Context Lost Notice */}
        {contextLost && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090A12]/95 p-6">
            <div className="max-w-sm text-center space-y-2">
              <p className="font-display text-base font-semibold text-white">
                Contexto 3D interrumpido temporalmente
              </p>
              <p className="text-xs text-[#9899B0]">
                El navegador liberó el acelerador gráfico. Vuelve a enfocar la pestaña o recarga la página para restaurar la vista.
              </p>
            </div>
          </div>
        )}

        {/* Compact Collapsible Bottom Control Dock (no backdrop-blur over WebGL) */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[calc(100%-24px)]">
          <div className="rounded-lg bg-[#0C0D15] border border-[#232436] shadow-2xl overflow-hidden">
            {dockExpanded ? (
              <div className="px-2.5 py-2 flex flex-wrap items-center justify-center gap-2">
                {/* Exterior Building Visibility Mode */}
                <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#141522] border border-[#222335]">
                  {(
                    [
                      { id: 'solid', label: 'Sólido', Icon: Eye },
                      { id: 'transparent', label: 'Semitransp.', Icon: Layers },
                      { id: 'hidden', label: 'Oculto', Icon: EyeOff },
                    ] as Array<{
                      id: BuildingVisibilityMode;
                      label: string;
                      Icon: typeof Eye;
                    }>
                  ).map(({ id, label, Icon }) => {
                    const active = buildingMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setBuildingMode(id)}
                        className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#7C3AED] text-white'
                            : 'text-[#9899B0] hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Quadrant Jump (Lower basement S1–S4) */}
                <div className="flex items-center gap-1 border-l border-[#232436] pl-2">
                  {BASEMENT_QUADRANTS.filter((q) => q.level === 'lower').map((q) => {
                    const active = selectedQuadrant === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => handleSelectAndFocusQuadrant(q.id)}
                        title={q.label}
                        className={`h-7 px-2 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#1D1B2E] border-[#8B5CF6] text-white'
                            : 'bg-[#12131E] border-[#242537] text-[#B8B9CD] hover:text-white hover:border-[#3A3B55]'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-[1px]"
                          style={{ backgroundColor: q.color }}
                        />
                        <span>{q.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Optional Upper Level Toggles (S5 above S1, S6 above S4) */}
                <div className="flex items-center gap-1 border-l border-[#232436] pl-2">
                  {(['sotano5', 'sotano6'] as const).map((uId) => {
                    const q = QUADRANT_MAP[uId];
                    const isShown = upperVisibility[uId];
                    return (
                      <button
                        key={uId}
                        type="button"
                        onClick={() => toggleUpperQuadrant(uId)}
                        title={`${isShown ? 'Ocultar' : 'Mostrar'} ${q.label} (arriba de ${
                          uId === 'sotano5' ? 'Sótano 1' : 'Sótano 4'
                        })`}
                        className={`h-7 px-2 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          isShown
                            ? 'bg-[#1D1B2E] border-[#8B5CF6] text-white'
                            : 'bg-[#0E0F18] border-[#222334] text-[#7D7F98] hover:text-white hover:border-[#3A3B55]'
                        }`}
                      >
                        {isShown ? (
                          <Eye className="w-3 h-3 shrink-0" style={{ color: q.color }} />
                        ) : (
                          <EyeOff className="w-3 h-3 shrink-0" />
                        )}
                        <span>{q.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Reset Camera */}
                <button
                  type="button"
                  onClick={handleResetView}
                  title="Restablecer vista"
                  className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded border border-[#242537] bg-[#12131E] text-[11px] font-medium text-[#C2C3D6] hover:text-white hover:border-[#3E405C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Restablecer</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDockExpanded(false)}
                  aria-label="Contraer controles"
                  className="h-7 w-7 inline-flex items-center justify-center rounded text-[#8D8FA8] hover:text-white hover:bg-[#191A28] cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDockExpanded(true)}
                className="h-8 px-3 inline-flex items-center gap-2 text-[11px] font-medium text-[#C2C3D6] hover:text-white cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Controles 3D</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Slide-Over Location Detail Panel (opens on quadrant click or search pick) */}
        {activeQuadrantMeta && (
          <aside className="absolute top-3 right-3 bottom-3 w-[340px] max-w-[calc(100%-24px)] z-20 rounded-xl bg-[#0C0D15] border border-[#25263A] shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[#1D1E2E] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: activeQuadrantMeta.color }}
                />
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-white truncate">
                    {activeQuadrantMeta.label}
                  </h2>
                  <p className="text-[11px] text-[#8D8FA8]">
                    {activeQuadrantMeta.level === 'upper'
                      ? `Bodega Principal · Arriba de ${
                          activeQuadrantMeta.aboveId === 'sotano1' ? 'Sótano 1' : 'Sótano 4'
                        }`
                      : 'Bodega Principal · Nivel Sótano'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {activeQuadrantMeta.level === 'upper' && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleUpperQuadrant(activeQuadrantMeta.id as 'sotano5' | 'sotano6')
                    }
                    className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-[#2C2E45] bg-[#141522] text-[11px] font-medium text-[#D7D8E6] hover:text-white hover:border-[#8B5CF6]/70 transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-3 h-3 shrink-0" />
                    <span>Ocultar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedQuadrant(null)}
                  aria-label="Cerrar panel"
                  className="p-1.5 rounded-md text-[#8D8FA8] hover:text-white hover:bg-[#191A28] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#181926]">
              {/* Racks & Gavetas from ubicaciones tab */}
              <section className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#8D8FA8]">
                    Racks y gavetas (ubicaciones)
                  </h3>
                  <span className="font-mono-num text-[11px] text-[#6F718A]">
                    {activeQuadrantUbicaciones.length}
                  </span>
                </div>

                {activeQuadrantUbicaciones.length === 0 ? (
                  <p className="text-xs text-[#7D7F98]">
                    No hay racks o gavetas registrados para {activeQuadrantMeta.label} en la hoja <span className="text-[#C2C3D6]">ubicaciones</span>.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {activeQuadrantUbicaciones.map((u, idx) => {
                      const isGaveta = /^sg/i.test(u.rack) || /gaveta|gabeta/i.test(u.rack);
                      return (
                        <div
                          key={`${u.almacen}-${u.rack}-${idx}`}
                          className="rounded-lg bg-[#12131F] border border-[#222336] px-2.5 py-2 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono-num text-xs font-semibold text-white">
                              {u.rack || '—'}
                            </span>
                            <span className="text-[10px] text-[#8D8FA8]">
                              {isGaveta ? 'Gaveta' : 'Rack'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#7D7F98] truncate">
                            {u.locacion || 'Sin locación específica'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Products stored in this quadrant from existencias */}
              <section className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#8D8FA8]">
                    Productos ubicados aquí
                  </h3>
                  <span className="font-mono-num text-[11px] text-[#C4B5FD]">
                    {activeQuadrantItems.length} SKUs
                  </span>
                </div>

                {activeQuadrantItems.length === 0 ? (
                  <div className="rounded-lg bg-[#10111A] border border-[#1E1F2E] px-4 py-6 text-center space-y-1.5">
                    <Package className="w-5 h-5 text-[#5D5E74] mx-auto" />
                    <p className="text-xs text-[#9899B0]">
                      Sin productos asignados a {activeQuadrantMeta.label}.
                    </p>
                    <p className="text-[11px] text-[#6F718A]">
                      Asigna esta ubicación en la hoja <span className="text-[#C2C3D6]">existencias</span> para verlos aquí.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {activeQuadrantItems.map((item) => {
                      const isFocused = focusedItemId === item.id;
                      const rackMatches = resolveItemRackMatches(item, ubicaciones);
                      return (
                        <li key={item.id}>
                          <div
                            className={`w-full rounded-lg border p-2.5 flex items-start gap-2.5 transition-colors ${
                              isFocused
                                ? 'bg-[#1D1833] border-[#8B5CF6]'
                                : 'bg-[#11121D] border-[#1F2030] hover:border-[#373854]'
                            }`}
                          >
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
                            <button
                              type="button"
                              onClick={() => onSelectItem(item)}
                              className="min-w-0 flex-1 space-y-1 text-left cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-medium text-white leading-snug line-clamp-2">
                                  {item.name}
                                </span>
                                <span className="font-mono-num text-xs font-semibold text-white shrink-0">
                                  {item.stock}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-num text-[11px] text-[#A78BFA] truncate">
                                  {item.sku}
                                  {rackMatches.length > 0 ? ` · ${rackMatches.join(', ')}` : ''}
                                </span>
                                <StatusText status={item.status} compact />
                              </div>
                              {item.location && (
                                <p className="text-[11px] text-[#7D7F98] truncate">
                                  Hoja: {item.location}
                                </p>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </aside>
        )}
      </div>

      {/* Grouped Unique Locations Strip (expandable directly in the main view & linked to 3D) */}
      <section className="rounded-xl border border-[#1C1C29] bg-[#0B0C14] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#A78BFA]" />
            <h2 className="font-display text-sm font-semibold text-white">
              {activeWarehouse?.label ?? 'Bodega Principal (Sótano)'}
            </h2>
          </div>
          <span className="font-mono-num text-[11px] text-[#8D8FA8]">
            {activeWarehouse?.locations.length ?? 6} ubicaciones agrupadas
          </span>
        </div>

        {/* Lower Basement Row (Sótano 1–4) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(activeWarehouse?.locations ?? [])
            .filter((l) => l.quadrantId !== 'sotano5' && l.quadrantId !== 'sotano6')
            .map((loc) => {
              const qMeta = loc.quadrantId ? QUADRANT_MAP[loc.quadrantId] : null;
              const locItems = loc.quadrantId
                ? itemsByQuadrant[loc.quadrantId]
                : items.filter((item) => itemMatchesGroupedLocation(item, loc));
              const isSelected = loc.quadrantId !== null && selectedQuadrant === loc.quadrantId;
              const isExpanded = Boolean(expandedLocationKeys[loc.key]) || isSelected;

              return (
                <div
                  key={loc.key}
                  className={`rounded-lg border transition-colors overflow-hidden ${
                    isSelected
                      ? 'bg-[#151226] border-[#8B5CF6]/70'
                      : 'bg-[#10111A] border-[#1F2030] hover:border-[#32334D]'
                  }`}
                >
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (loc.quadrantId) {
                          handleSelectAndFocusQuadrant(loc.quadrantId);
                        } else {
                          toggleLocationExpanded(loc.key);
                        }
                      }}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: qMeta?.color ?? '#8B5CF6' }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {loc.label}
                        </p>
                        <p className="font-mono-num text-[10px] text-[#8D8FA8]">
                          {locItems.length} {locItems.length === 1 ? 'SKU' : 'SKUs'} · {loc.racks.length}{' '}
                          {loc.racks.length === 1 ? 'rack' : 'racks'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleLocationExpanded(loc.key)}
                      aria-label={`Desplegar racks de ${loc.label}`}
                      className="p-1 rounded text-[#8D8FA8] hover:text-white hover:bg-[#1A1C2B] cursor-pointer shrink-0"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-2 border-t border-[#1D1E2E] space-y-2">
                      {loc.racks.length === 0 ? (
                        <p className="text-[11px] text-[#7D7F98]">
                          Sin códigos RACK asignados todavía.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {loc.racks.map((r, idx) => (
                            <div
                              key={`${r.rack}-${r.locacion}-${idx}`}
                              className="rounded bg-[#161826] border border-[#26283E] px-2 py-1 text-[11px]"
                            >
                              <span className="font-mono-num font-semibold text-white">
                                {r.rack || '—'}
                              </span>
                              {r.locacion && (
                                <span className="text-[#8D8FA8] ml-1">{r.locacion}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {locItems.length > 0 && (
                        <div className="pt-1 space-y-1">
                          {locItems.slice(0, 3).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onSelectItem(item)}
                              className="w-full flex items-center justify-between gap-2 text-left text-[11px] px-2 py-1 rounded hover:bg-[#1A182D] transition-colors cursor-pointer"
                            >
                              <span className="truncate text-[#D7D8E6]">
                                <span className="font-mono-num text-[#A78BFA] mr-1.5">
                                  {item.sku}
                                </span>
                                {item.name}
                              </span>
                              <span className="font-mono-num font-semibold text-white shrink-0">
                                {item.stock}
                              </span>
                            </button>
                          ))}
                          {locItems.length > 3 && (
                            <p className="text-[10px] text-[#7D7F98] px-2">
                              +{locItems.length - 3} productos más (clic en la zona para ver todos)
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        <div className="pt-3 border-t border-[#181926]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(['sotano5', 'sotano6'] as const).map((uId) => {
              const loc = activeWarehouse?.locations.find((l) => l.quadrantId === uId);
              const qMeta = QUADRANT_MAP[uId];
              const isShown = upperVisibility[uId];
              const isSelected = selectedQuadrant === uId;
              const locItems = itemsByQuadrant[uId];
              const racks = loc?.racks ?? [];
              const aboveLabel = uId === 'sotano5' ? 'Sótano 1' : 'Sótano 4';
              const isExpanded = Boolean(expandedLocationKeys[uId]) || isSelected;

              return (
                <div
                  key={uId}
                  className={`rounded-lg border transition-colors overflow-hidden ${
                    isSelected
                      ? 'bg-[#151226] border-[#8B5CF6]/70'
                      : isShown
                      ? 'bg-[#11121D] border-[#2C2E45]'
                      : 'bg-[#0D0E16] border-dashed border-[#222335]'
                  }`}
                >
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAndFocusQuadrant(uId)}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: qMeta.color, opacity: isShown ? 1 : 0.45 }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {qMeta.label}
                          <span className="text-[10px] font-normal text-[#8D8FA8] ml-1.5">
                            (arriba de {aboveLabel})
                          </span>
                        </p>
                        <p className="font-mono-num text-[10px] text-[#8D8FA8]">
                          {locItems.length} {locItems.length === 1 ? 'SKU' : 'SKUs'} · {racks.length}{' '}
                          {racks.length === 1 ? 'rack' : 'racks'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleUpperQuadrant(uId)}
                        className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                          isShown
                            ? 'bg-[#1D1B2E] border-[#8B5CF6]/70 text-white'
                            : 'bg-[#12131E] border-[#25263A] text-[#9899B0] hover:text-white'
                        }`}
                      >
                        {isShown ? (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Ocultar</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Mostrar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleLocationExpanded(uId)}
                        aria-label={`Desplegar racks de ${qMeta.label}`}
                        className="p-1 rounded text-[#8D8FA8] hover:text-white hover:bg-[#1A1C2B] cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-2 border-t border-[#1D1E2E] space-y-2">
                      {racks.length === 0 ? (
                        <p className="text-[11px] text-[#7D7F98]">
                          Sin códigos RACK asignados todavía (listo para cuando lo agregues en <span className="text-[#C2C3D6]">ubicaciones</span>).
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {racks.map((r, idx) => (
                            <div
                              key={`${r.rack}-${r.locacion}-${idx}`}
                              className="rounded bg-[#161826] border border-[#26283E] px-2 py-1 text-[11px]"
                            >
                              <span className="font-mono-num font-semibold text-white">
                                {r.rack || '—'}
                              </span>
                              {r.locacion && (
                                <span className="text-[#8D8FA8] ml-1">{r.locacion}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      </div>
      )}
    </div>
  );
}
