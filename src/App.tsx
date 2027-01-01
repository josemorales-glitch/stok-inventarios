import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Box,
  Boxes,
  FileDown,
  FileSpreadsheet,
  Gauge,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  type AppView,
  type ColumnMapping,
  type EnrichedInventoryItem,
  type ParsedSheetPayload,
  type StockStatus,
  type ThresholdConfig,
  type UbicacionRecord,
} from './types/inventory';
import {
  DEFAULT_SHEET_TAB,
  SheetsError,
  fetchInventoryDirect,
  fetchQrCatalogInfo,
  fetchUbicaciones,
} from './lib/sheets';
import {
  clearDriveToken,
  connectGoogleDrive,
  disconnectGoogleDrive,
  initDriveAuth,
} from './lib/driveAuth';
import {
  clearDriveImageCache,
  isDirectHttpImage,
} from './lib/driveImages';
import {
  DEFAULT_THRESHOLD_CONFIG,
  computeCategoryBreakdowns,
  computeWarehouseSummary,
  enrichInventoryRows,
  loadSavedColumnMapping,
  loadThresholdConfig,
  saveColumnMapping,
  saveThresholdConfig,
} from './lib/thresholds';
import { exportInventoryExcel, exportInventoryPdf } from './lib/exportReports';
import { BrandMark } from './components/BrandMark';
import { InventoryView } from './components/InventoryView';
import { OccupancyDashboardView } from './components/OccupancyDashboardView';
import { AlertsAnalyticsView } from './components/AlertsAnalyticsView';
import { Warehouse3DView } from './components/Warehouse3DView';
import { ColumnMappingDrawer } from './components/ColumnMappingDrawer';
import { ProductDetailDrawer } from './components/ProductDetailDrawer';
import { ImageLightbox } from './components/ImageLightbox';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  Icon: typeof Boxes;
}> = [
  { id: 'existencias', label: 'Existencias', Icon: Boxes },
  { id: 'ocupacion', label: 'Indicadores', Icon: Gauge },
  { id: 'alertas', label: 'Alertas y analítica', Icon: AlertTriangle },
  { id: 'mapa3d', label: 'Almacenes', Icon: Box },
];

const VIEW_TITLE: Record<AppView, string> = {
  existencias: 'Existencias',
  ocupacion: 'Indicadores',
  alertas: 'Alertas y analítica',
  mapa3d: 'Almacenes',
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('existencias');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [sheetData, setSheetData] = useState<ParsedSheetPayload | null>(null);
  const [qrCatalogCount, setQrCatalogCount] = useState<number | null>(null);
  const [qrMaxBySku, setQrMaxBySku] = useState<Record<string, number>>({});
  const [qrMinBySku, setQrMinBySku] = useState<Record<string, number>>({});
  const [ubicaciones, setUbicaciones] = useState<UbicacionRecord[]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState(true);
  const [sheetError, setSheetError] = useState<SheetsError | null>(null);

  // Non-blocking Google Drive auth strictly for AppSheet images
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);

  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({
    sku: null,
    name: null,
    category: null,
    stock: null,
    unit: null,
    price: null,
    location: null,
    image: null,
    sheetMin: null,
    sheetMax: null,
  });

  const [thresholds, setThresholds] = useState<ThresholdConfig>(() =>
    loadThresholdConfig(),
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    StockStatus | 'all' | 'alerts'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');

  // Warehouse order cart (item.id -> requested qty)
  const [orderQuantities, setOrderQuantities] = useState<Record<string, number>>(
    () => {
      try {
        const raw = window.localStorage.getItem('stok_summa_order_v1');
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object') return {};
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
            clean[k] = Math.floor(v);
          }
        }
        return clean;
      } catch {
        return {};
      }
    },
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'stok_summa_order_v1',
        JSON.stringify(orderQuantities),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [orderQuantities]);

  // Drawers & Lightbox
  const [mappingDrawerOpen, setMappingDrawerOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    fileName: string;
    sku: string;
    productName: string;
  } | null>(null);

  // Subtle transient feedback toast
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    const unsubscribe = initDriveAuth((user, token) => {
      setDriveUser(user);
      setDriveToken(token);
    });
    return unsubscribe;
  }, []);

  const handleConnectDrive = useCallback(async () => {
    setIsConnectingDrive(true);
    try {
      const result = await connectGoogleDrive();
      setDriveUser(result.user);
      setDriveToken(result.accessToken);
      showToast('Google Drive conectado para imágenes.');
    } catch {
      showToast('No se completó la conexión con Google Drive.');
    } finally {
      setIsConnectingDrive(false);
    }
  }, [showToast]);

  const handleDisconnectDrive = useCallback(async () => {
    await disconnectGoogleDrive();
    clearDriveImageCache();
    setDriveUser(null);
    setDriveToken(null);
    setLightboxImage(null);
    showToast('Google Drive desconectado.');
  }, [showToast]);

  const handleDriveUnauthorized = useCallback(() => {
    clearDriveToken();
    setDriveToken(null);
  }, []);

  const loadSheet = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true;
    if (!silent) {
      setIsLoadingSheet(true);
      setSheetError(null);
    }
    try {
      const [payload, qrInfo, ubicacionesRows] = await Promise.all([
        fetchInventoryDirect(DEFAULT_SHEET_TAB),
        fetchQrCatalogInfo(),
        fetchUbicaciones(),
      ]);
      setSheetData(payload);
      setSheetError(null);
      if (qrInfo !== null) {
        setQrCatalogCount(qrInfo.totalSkus);
        setQrMaxBySku(qrInfo.maxBySku);
        setQrMinBySku(qrInfo.minBySku);
      }
      if (ubicacionesRows !== null) {
        setUbicaciones(ubicacionesRows);
      }

      const saved = loadSavedColumnMapping(
        payload.spreadsheetId,
        payload.activeTab,
      );
      if (saved) {
        const validHeaders = new Set(payload.headers);
        const merged: ColumnMapping = { ...payload.detectedMapping };
        (Object.keys(saved) as Array<keyof ColumnMapping>).forEach((k) => {
          const val = saved[k];
          if (val === null) {
            merged[k] = null;
          } else if (typeof val === 'string' && validHeaders.has(val)) {
            merged[k] = val;
          }
        });
        setColumnMapping(merged);
      } else {
        setColumnMapping(payload.detectedMapping);
      }
    } catch (err) {
      if (!silent) {
        if (err instanceof SheetsError) {
          setSheetError(err);
        } else {
          setSheetError(
            new SheetsError(
              'NETWORK',
              'No fue posible consultar la hoja existencias.',
            ),
          );
        }
      }
    } finally {
      if (!silent) {
        setIsLoadingSheet(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadSheet();
  }, [loadSheet]);

  // Real-time background sync every 30s while tab is visible, plus immediate sync on window focus
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSheet({ silent: true });
      }
    }, 30000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadSheet({ silent: true });
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [loadSheet]);

  const updateThresholds = useCallback(
    (updater: (prev: ThresholdConfig) => ThresholdConfig) => {
      setThresholds((prev) => {
        const next = updater(prev);
        saveThresholdConfig(next);
        return next;
      });
    },
    [],
  );

  const enrichedItems = useMemo<EnrichedInventoryItem[]>(() => {
    if (!sheetData) return [];
    return enrichInventoryRows(
      sheetData.rows,
      columnMapping,
      thresholds,
      qrMaxBySku,
      qrMinBySku,
    );
  }, [sheetData, columnMapping, thresholds, qrMaxBySku, qrMinBySku]);

  const categories = useMemo(
    () =>
      Array.from(new Set(enrichedItems.map((i) => i.category))).sort((a, b) =>
        a.localeCompare(b, 'es'),
      ),
    [enrichedItems],
  );

  const locations = useMemo(
    () =>
      Array.from(new Set(enrichedItems.map((i) => i.location))).sort((a, b) =>
        a.localeCompare(b, 'es'),
      ),
    [enrichedItems],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedItems.filter((item) => {
      if (statusFilter === 'alerts') {
        if (item.status !== 'agotado' && item.status !== 'bajo') return false;
      } else if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }

      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }

      if (locationFilter !== 'all' && item.location !== locationFilter) {
        return false;
      }

      if (q) {
        const haystack = [
          item.sku,
          item.name,
          item.category,
          item.location,
          ...Object.values(item.cells),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [enrichedItems, searchQuery, statusFilter, categoryFilter, locationFilter]);

  const fullSummary = useMemo(
    () => computeWarehouseSummary(enrichedItems, thresholds.warehouseCapacity),
    [enrichedItems, thresholds.warehouseCapacity],
  );

  const categoryBreakdowns = useMemo(
    () => computeCategoryBreakdowns(enrichedItems),
    [enrichedItems],
  );

  const selectedItem = useMemo(
    () => enrichedItems.find((i) => i.id === selectedItemId) ?? null,
    [enrichedItems, selectedItemId],
  );

  const handleOpenLightbox = useCallback(
    (url: string, fileName: string, item: EnrichedInventoryItem) => {
      setLightboxImage({
        url,
        fileName,
        sku: item.sku,
        productName: item.name,
      });
    },
    [],
  );

  // Keep saved order quantities within live available stock
  useEffect(() => {
    if (enrichedItems.length === 0) return;
    const stockById = new Map(
      enrichedItems.map((item) => [item.id, Math.max(0, Math.floor(item.stock))]),
    );
    setOrderQuantities((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const [id, qty] of Object.entries(prev)) {
        const available = stockById.get(id);
        if (available === undefined || available <= 0) {
          changed = true;
          continue;
        }
        const clamped = Math.min(available, Math.max(1, Math.floor(qty)));
        if (clamped !== qty) {
          changed = true;
        }
        next[id] = clamped;
      }
      return changed ? next : prev;
    });
  }, [enrichedItems]);

  const orderItems = useMemo(
    () =>
      enrichedItems.filter(
        (item) =>
          orderQuantities[item.id] !== undefined && Math.floor(item.stock) > 0,
      ),
    [enrichedItems, orderQuantities],
  );

  const totalOrderUnits = useMemo(
    () =>
      orderItems.reduce(
        (sum, item) => sum + (orderQuantities[item.id] ?? 0),
        0,
      ),
    [orderItems, orderQuantities],
  );

  const handleToggleOrderItem = useCallback(
    (item: EnrichedInventoryItem) => {
      const available = Math.max(0, Math.floor(item.stock));
      let blockedOutOfStock = false;
      setOrderQuantities((prev) => {
        if (prev[item.id] !== undefined) {
          const next = { ...prev };
          delete next[item.id];
          return next;
        }
        if (available <= 0) {
          blockedOutOfStock = true;
          return prev;
        }
        return { ...prev, [item.id]: 1 };
      });
      if (blockedOutOfStock) {
        showToast(`No hay existencias disponibles de ${item.name}.`);
      }
    },
    [showToast],
  );

  const handleSetOrderQty = useCallback(
    (itemId: string, qty: number) => {
      const item = enrichedItems.find((i) => i.id === itemId);
      const available = item ? Math.max(0, Math.floor(item.stock)) : 0;
      if (!item || available <= 0) {
        setOrderQuantities((prev) => {
          if (prev[itemId] === undefined) return prev;
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        showToast('No hay existencias disponibles para este producto.');
        return;
      }
      const requested = Math.floor(qty);
      const safeQty = Math.min(available, Math.max(1, requested));
      setOrderQuantities((prev) => ({ ...prev, [itemId]: safeQty }));
      if (requested > available) {
        showToast(
          `Solo hay ${available} ${available === 1 ? 'unidad disponible' : 'unidades disponibles'} de ${item.name}.`,
        );
      }
    },
    [enrichedItems, showToast],
  );

  const handleToggleSelectPage = useCallback(
    (pageItems: EnrichedInventoryItem[], select: boolean) => {
      let skippedOutOfStock = 0;
      setOrderQuantities((prev) => {
        const next = { ...prev };
        if (select) {
          for (const item of pageItems) {
            if (Math.floor(item.stock) <= 0) {
              skippedOutOfStock += 1;
              continue;
            }
            if (next[item.id] === undefined) {
              next[item.id] = 1;
            }
          }
        } else {
          for (const item of pageItems) {
            delete next[item.id];
          }
        }
        return next;
      });
      if (select && skippedOutOfStock > 0) {
        showToast(
          `Se omitieron ${skippedOutOfStock} ${skippedOutOfStock === 1 ? 'producto sin existencias' : 'productos sin existencias'}.`,
        );
      }
    },
    [showToast],
  );

  const handleClearOrder = useCallback(() => {
    setOrderQuantities({});
    showToast('Pedido limpiado.');
  }, [showToast]);

  const handleExportExcel = () => {
    if (orderItems.length === 0) {
      showToast('Selecciona al menos un producto para descargar tu pedido.');
      return;
    }
    exportInventoryExcel(
      orderItems,
      sheetData?.headers ?? [],
      computeWarehouseSummary(orderItems, null),
      'Pedido Almacén',
      orderQuantities,
    );
    showToast('Excel del pedido descargado.');
  };

  const handleExportPdf = () => {
    if (orderItems.length === 0) {
      showToast('Selecciona al menos un producto para descargar tu pedido.');
      return;
    }
    exportInventoryPdf(orderItems, computeWarehouseSummary(orderItems, null), {
      title: 'Pedido de Almacén',
      subtitle: `${orderItems.length} ${
        orderItems.length === 1 ? 'producto seleccionado' : 'productos seleccionados'
      } · ${totalOrderUnits} ${totalOrderUnits === 1 ? 'unidad' : 'unidades'}`,
      filenameSlug: 'pedido_almacen',
      orderQuantities,
    });
    showToast('PDF del pedido descargado.');
  };

  const handleExportAlertsExcel = (alertItems: EnrichedInventoryItem[]) => {
    exportInventoryExcel(
      alertItems,
      sheetData?.headers ?? [],
      computeWarehouseSummary(alertItems, null),
      'Alertas Stock',
    );
    showToast('Excel de alertas descargado.');
  };

  const handleExportAlertsPdf = (alertItems: EnrichedInventoryItem[]) => {
    exportInventoryPdf(alertItems, computeWarehouseSummary(alertItems, null), {
      title: 'Alertas de Stock Bajo y Reposición',
      subtitle: `Hoja: ${DEFAULT_SHEET_TAB}`,
      filenameSlug: 'alertas_stock',
    });
    showToast('PDF de alertas descargado.');
  };

  const handleChangeMapping = (next: ColumnMapping) => {
    setColumnMapping(next);
    if (sheetData) {
      saveColumnMapping(sheetData.spreadsheetId, sheetData.activeTab, next);
    }
  };

  const handleResetMappingAuto = () => {
    if (!sheetData) return;
    setColumnMapping(sheetData.detectedMapping);
    saveColumnMapping(
      sheetData.spreadsheetId,
      sheetData.activeTab,
      sheetData.detectedMapping,
    );
    showToast('Columnas detectadas automáticamente.');
  };

  const alertsBadge = fullSummary.counts.agotado + fullSummary.counts.bajo;
  const hasPrivateImageRefs = useMemo(
    () =>
      enrichedItems.some(
        (item) => item.imageRef.trim() !== '' && !isDirectHttpImage(item.imageRef),
      ),
    [enrichedItems],
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0A0A10] border-r border-[#1C1C29]">
      <div className="h-16 px-5 border-b border-[#1C1C29] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={26} />
          <span className="font-display text-[15px] font-semibold tracking-tight text-white whitespace-nowrap truncate">
            STOK SUMMA IGNIS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Cerrar menú"
          className="lg:hidden p-1.5 rounded-lg text-[#9899B0] hover:text-white hover:bg-[#171723]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Secciones principales">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveView(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-[#1A152E] text-white'
                  : 'text-[#9899B0] hover:text-white hover:bg-[#12121B]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#A78BFA]' : 'text-[#6F718A]'
                  }`}
                />
                <span className="truncate">{label}</span>
              </span>
              {id === 'alertas' && alertsBadge > 0 && (
                <span className="font-mono-num text-[11px] font-semibold text-amber-300">
                  {alertsBadge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#1C1C29] space-y-3 text-xs">
        <div className="space-y-1">
          <p className="text-[#6F718A]">Fuente vinculada</p>
          <p className="text-[#E4E4F0] font-medium truncate">
            Hoja: {DEFAULT_SHEET_TAB}
          </p>
          {sheetData?.fetchedAt && (
            <p className="font-mono-num text-[11px] text-[#6F718A]">
              Actualizado:{' '}
              {sheetData.fetchedAt.toLocaleTimeString('es-MX', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>

        {/* Google Drive connection control only appears if any row lacks a public URL */}
        {(driveToken || hasPrivateImageRefs) && (
          <div className="pt-3 border-t border-[#181824] space-y-2">
            <p className="text-[#6F718A]">Imágenes en Google Drive</p>
            {driveToken ? (
              <div className="space-y-1.5">
                <p
                  className="text-[#C4B5FD] truncate"
                  title={driveUser?.email ?? ''}
                >
                  {driveUser?.email ?? 'Drive conectado'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleDisconnectDrive()}
                  className="inline-flex items-center gap-1.5 text-[#9899B0] hover:text-white transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Desconectar Drive</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isConnectingDrive}
                onClick={() => void handleConnectDrive()}
                className="w-full h-9 inline-flex items-center justify-center gap-2 px-3 rounded-lg bg-[#161326] border border-[#322959] hover:border-[#8B5CF6] text-xs font-medium text-[#EDE9FE] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isConnectingDrive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-[#A78BFA]" />
                )}
                <span>
                  {isConnectingDrive ? 'Conectando...' : 'Conectar Drive'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#07070B] text-[#F1F1F7] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-black/70"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 max-w-[82vw] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 bg-[#07070B]/95 backdrop-blur border-b border-[#1C1C29] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden p-2 rounded-lg text-[#C2C3D6] hover:text-white hover:bg-[#14141F] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#7D7F98] whitespace-nowrap shrink-0">
                STOK SUMMA IGNIS
              </span>
              <span
                className="hidden sm:inline text-[#3F4056]"
                aria-hidden="true"
              >
                /
              </span>
              <h1 className="font-display text-base sm:text-lg font-semibold text-white whitespace-nowrap truncate">
                {VIEW_TITLE[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoadingSheet}
              onClick={() => void loadSheet()}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#0D0D14] border border-[#232333] text-xs font-medium text-[#D7D8E6] hover:text-white hover:border-[#3A3A54] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin text-[#A78BFA]' : ''}`}
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>

            <button
              type="button"
              disabled={isLoadingSheet || orderItems.length === 0}
              onClick={handleExportExcel}
              title={
                orderItems.length > 0
                  ? 'Descargar Excel con los productos del pedido'
                  : 'Selecciona al menos un producto para descargar tu pedido'
              }
              className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#0D0D14] border text-xs font-medium text-[#E4E4F0] hover:border-[#8B5CF6] disabled:opacity-35 disabled:hover:border-[#232333] disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                orderItems.length > 0 ? 'border-[#8B5CF6]/70' : 'border-[#232333]'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {orderItems.length > 0
                  ? `Excel (${orderItems.length})`
                  : 'Excel'}
              </span>
            </button>

            <button
              type="button"
              disabled={isLoadingSheet || orderItems.length === 0}
              onClick={handleExportPdf}
              title={
                orderItems.length > 0
                  ? 'Descargar PDF con los productos del pedido'
                  : 'Selecciona al menos un producto para descargar tu pedido'
              }
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-35 disabled:hover:bg-[#7C3AED] disabled:cursor-not-allowed text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>
                {orderItems.length > 0 ? `PDF (${orderItems.length})` : 'PDF'}
              </span>
            </button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {sheetError ? (
            <div className="max-w-xl mx-auto my-10 rounded-xl border border-[#2A2338] bg-[#0D0D14] p-8 space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-lg bg-[#1A152E] text-[#A78BFA] shrink-0">
                  {sheetError.code === 'SHEET_PRIVATE' ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-400" />
                  )}
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    {sheetError.code === 'SHEET_PRIVATE'
                      ? 'Habilita el acceso de lectura en tu hoja'
                      : 'No se pudo conectar con la hoja existencias'}
                  </h2>
                  <p className="text-sm text-[#9899B0] mt-1.5 leading-relaxed">
                    {sheetError.message}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadSheet()}
                  className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar conexión</span>
                </button>
              </div>
            </div>
          ) : activeView === 'existencias' ? (
            <InventoryView
              items={filteredItems}
              allItemsCount={enrichedItems.length}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              locationFilter={locationFilter}
              onLocationFilterChange={setLocationFilter}
              categories={categories}
              locations={locations}
              onSelectItem={(item) => setSelectedItemId(item.id)}
              onOpenColumnMapping={() => setMappingDrawerOpen(true)}
              onClearFilters={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setCategoryFilter('all');
                setLocationFilter('all');
              }}
              driveToken={driveToken}
              onRequestConnectDrive={() => void handleConnectDrive()}
              onDriveUnauthorized={handleDriveUnauthorized}
              onOpenLightbox={handleOpenLightbox}
              orderQuantities={orderQuantities}
              orderItemsCount={orderItems.length}
              totalOrderUnits={totalOrderUnits}
              onToggleOrderItem={handleToggleOrderItem}
              onSetOrderQty={handleSetOrderQty}
              onToggleSelectPage={handleToggleSelectPage}
              onClearOrder={handleClearOrder}
              isLoading={isLoadingSheet && !sheetData}
            />
          ) : activeView === 'ocupacion' ? (
            <OccupancyDashboardView
              items={enrichedItems}
              categories={categoryBreakdowns}
              summary={fullSummary}
              qrCatalogCount={qrCatalogCount}
              thresholds={thresholds}
              onUpdateGlobal={(globalMin, globalMax, warehouseCapacity) => {
                updateThresholds((prev) => ({
                  ...prev,
                  globalMin,
                  globalMax,
                  warehouseCapacity,
                }));
                showToast('Parámetros globales guardados.');
              }}
              onSetCategoryRule={(category, min, max) => {
                updateThresholds((prev) => ({
                  ...prev,
                  categoryRules: {
                    ...prev.categoryRules,
                    [category]: { min, max },
                  },
                }));
                showToast(`Regla guardada para ${category}.`);
              }}
              onClearCategoryRule={(category) => {
                updateThresholds((prev) => {
                  const nextRules = { ...prev.categoryRules };
                  delete nextRules[category];
                  return { ...prev, categoryRules: nextRules };
                });
                showToast(`Regla eliminada en ${category}.`);
              }}
              onSetSkuRule={(sku, min, max) => {
                updateThresholds((prev) => ({
                  ...prev,
                  skuRules: {
                    ...prev.skuRules,
                    [sku]: { min, max },
                  },
                }));
                showToast(`Regla guardada para ${sku}.`);
              }}
              onClearSkuRule={(sku) => {
                updateThresholds((prev) => {
                  const nextRules = { ...prev.skuRules };
                  delete nextRules[sku];
                  return { ...prev, skuRules: nextRules };
                });
                showToast(`Regla eliminada en ${sku}.`);
              }}
              onResetAllThresholds={() => {
                updateThresholds(() => DEFAULT_THRESHOLD_CONFIG);
                showToast('Máximos y mínimos restablecidos.');
              }}
            />
          ) : activeView === 'mapa3d' ? (
            <Warehouse3DView
              items={enrichedItems}
              ubicaciones={ubicaciones}
              driveToken={driveToken}
              onRequestConnectDrive={() => void handleConnectDrive()}
              onDriveUnauthorized={handleDriveUnauthorized}
              onOpenLightbox={handleOpenLightbox}
              onSelectItem={(item) => setSelectedItemId(item.id)}
            />
          ) : (
            <AlertsAnalyticsView
              items={enrichedItems}
              categories={categoryBreakdowns}
              summary={fullSummary}
              onSelectItem={(item) => setSelectedItemId(item.id)}
              onExportAlertsExcel={handleExportAlertsExcel}
              onExportAlertsPdf={handleExportAlertsPdf}
            />
          )}
        </main>
      </div>

      {/* Drawers & Lightbox */}
      <ColumnMappingDrawer
        open={mappingDrawerOpen}
        onClose={() => setMappingDrawerOpen(false)}
        headers={sheetData?.headers ?? []}
        mapping={columnMapping}
        onChangeMapping={handleChangeMapping}
        onResetAuto={handleResetMappingAuto}
        tabs={sheetData?.tabs ?? []}
        activeTab={sheetData?.activeTab ?? DEFAULT_SHEET_TAB}
        onSelectTab={() => setMappingDrawerOpen(false)}
      />

      <ProductDetailDrawer
        item={selectedItem}
        headers={sheetData?.headers ?? []}
        driveToken={driveToken}
        onRequestConnectDrive={() => void handleConnectDrive()}
        onDriveUnauthorized={handleDriveUnauthorized}
        onOpenLightbox={handleOpenLightbox}
        onClose={() => setSelectedItemId(null)}
        onSaveSkuRule={(sku, min, max) => {
          updateThresholds((prev) => ({
            ...prev,
            skuRules: {
              ...prev.skuRules,
              [sku]: { min, max },
            },
          }));
          showToast(`Regla actualizada para ${sku}.`);
        }}
        onClearSkuRule={(sku) => {
          updateThresholds((prev) => {
            const nextRules = { ...prev.skuRules };
            delete nextRules[sku];
            return { ...prev, skuRules: nextRules };
          });
          showToast(`Excepción eliminada en ${sku}.`);
        }}
        orderQty={selectedItem ? orderQuantities[selectedItem.id] : undefined}
        onToggleOrderItem={handleToggleOrderItem}
        onSetOrderQty={handleSetOrderQty}
      />

      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#161326] border border-[#3B2E66] text-xs font-medium text-[#EDE9FE] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
