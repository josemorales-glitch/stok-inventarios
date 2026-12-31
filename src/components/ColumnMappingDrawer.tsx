import { RotateCcw, X } from 'lucide-react';
import type {
  ColumnKey,
  ColumnMapping,
  SheetTabInfo,
} from '../types/inventory';

interface ColumnMappingDrawerProps {
  open: boolean;
  onClose: () => void;
  headers: string[];
  mapping: ColumnMapping;
  onChangeMapping: (next: ColumnMapping) => void;
  onResetAuto: () => void;
  tabs: SheetTabInfo[];
  activeTab: string;
  onSelectTab: (tabTitle: string) => void;
}

const FIELD_META: Array<{ key: ColumnKey; label: string; hint: string }> = [
  {
    key: 'sku',
    label: 'SKU / Código',
    hint: 'Identificador único del producto',
  },
  {
    key: 'name',
    label: 'Producto / Descripción',
    hint: 'Nombre visible en la tabla y reportes',
  },
  {
    key: 'stock',
    label: 'Existencia actual',
    hint: 'Columna numérica principal de stock',
  },
  {
    key: 'category',
    label: 'Categoría / Familia',
    hint: 'Permite filtrar y asignar mínimos/máximos por grupo',
  },
  {
    key: 'location',
    label: 'Ubicación / Almacén',
    hint: 'Bodega, rack, pasillo o sucursal',
  },
  {
    key: 'image',
    label: 'Imagen (AppSheet / URL)',
    hint: 'Columna con ruta o nombre de imagen en Google Drive (ej. IMAGEN URL)',
  },
  {
    key: 'unit',
    label: 'Unidad de medida',
    hint: 'Ej. pz, caja, kg, lt',
  },
  {
    key: 'price',
    label: 'Precio / Costo unitario',
    hint: 'Opcional para calcular valor del inventario',
  },
  {
    key: 'sheetMin',
    label: 'Mínimo desde Sheet',
    hint: 'Opcional si tu hoja ya incluye columna de mínimo',
  },
  {
    key: 'sheetMax',
    label: 'Máximo desde Sheet',
    hint: 'Opcional si tu hoja ya incluye columna de máximo',
  },
];

export function ColumnMappingDrawer({
  open,
  onClose,
  headers,
  mapping,
  onChangeMapping,
  onResetAuto,
  tabs,
  activeTab,
  onSelectTab,
}: ColumnMappingDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar columnas de Google Sheets"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md bg-[#0D0D14] border-l border-[#232333] h-full flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[#1E1E2C] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Mapeo de columnas
            </h2>
            <p className="text-xs text-[#9899B0] mt-0.5">
              Ajusta cómo se leen las columnas de la hoja conectada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de columnas"
            className="p-2 rounded-lg text-[#9899B0] hover:text-white hover:bg-[#191926] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {tabs.length > 1 && (
            <div>
              <label
                htmlFor="sheet-tab-select"
                className="block text-xs font-medium text-[#C4B5FD] mb-2"
              >
                Pestaña del documento
              </label>
              <select
                id="sheet-tab-select"
                value={activeTab}
                onChange={(e) => onSelectTab(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#07070B] border border-[#262638] text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
              >
                {tabs.map((tab) => (
                  <option key={tab.sheetId} value={tab.title}>
                    {tab.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-4">
            {FIELD_META.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`col-map-${field.key}`}
                  className="block text-sm font-medium text-[#E4E4F0]"
                >
                  {field.label}
                </label>
                <p className="text-xs text-[#7B7D96] mb-1.5">{field.hint}</p>
                <select
                  id={`col-map-${field.key}`}
                  value={mapping[field.key] ?? ''}
                  onChange={(e) =>
                    onChangeMapping({
                      ...mapping,
                      [field.key]: e.target.value || null,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#07070B] border border-[#262638] text-sm text-[#F1F1F7] focus:outline-none focus:border-[#8B5CF6]"
                >
                  <option value="">No asignada</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#1E1E2C] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetAuto}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#C4B5FD] hover:text-white border border-[#2B2642] rounded-lg hover:bg-[#19162B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Detección automática</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Listo
          </button>
        </div>
      </aside>
    </div>
  );
}
