import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  STOCK_STATUS_LABELS,
  type EnrichedInventoryItem,
  type WarehouseSummary,
} from '../types/inventory';
import { formatCurrency, formatNumber, formatPercent } from './thresholds';

const getTimestampSlug = (): string => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
    now.getDate(),
  )}_${pad(now.getHours())}${pad(now.getMinutes())}`;
};

export const exportInventoryExcel = (
  items: EnrichedInventoryItem[],
  sheetHeaders: string[],
  summary: WarehouseSummary,
  reportLabel = 'Existencias',
  orderQuantities?: Record<string, number>,
): void => {
  const wb = XLSX.utils.book_new();
  const hasOrder = Boolean(orderQuantities && Object.keys(orderQuantities).length > 0);

  // Sheet 1: Full inventory rows + computed analytics columns
  const rowsData = items.map((item) => {
    const base: Record<string, string | number> = {};
    if (hasOrder) {
      base['SKU'] = item.sku;
      base['Producto'] = item.name;
      base['Categoría'] = item.category;
      base['Ubicación'] = item.location;
      base['Existencia Actual'] = item.stock;
      base['Cant. Pedida'] = orderQuantities?.[item.id] ?? 0;
    } else if (sheetHeaders.length > 0) {
      sheetHeaders.forEach((h) => {
        base[h] = item.cells[h] ?? '';
      });
    } else {
      base['SKU'] = item.sku;
      base['Producto'] = item.name;
      base['Categoría'] = item.category;
      base['Existencia'] = item.stock;
      base['Ubicación'] = item.location;
    }

    base['Estado Stock'] = STOCK_STATUS_LABELS[item.status];
    base['Mínimo Config.'] = item.effectiveMin;
    base['Máximo Config.'] = item.effectiveMax;
    base['% Ocupación'] = Number(item.fillPct.toFixed(1));
    base['Reabasto a Máximo'] = item.reorderToMax;
    base['Exceso sobre Máximo'] = item.excessQty;
    return base;
  });

  const wsMain = XLSX.utils.json_to_sheet(rowsData);

  // Auto-size columns reasonably
  const keys = rowsData.length > 0 ? Object.keys(rowsData[0]) : [];
  wsMain['!cols'] = keys.map((key) => {
    const maxLen = Math.max(
      key.length,
      ...rowsData
        .slice(0, 120)
        .map((row) => String(row[key] ?? '').length),
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
  });

  XLSX.utils.book_append_sheet(wb, wsMain, reportLabel.slice(0, 31));

  // Sheet 2: Warehouse summary KPIs
  const summaryRows = [
    { Indicador: 'Reporte', Valor: `STOK SUMMA IGNIS — ${reportLabel}` },
    {
      Indicador: 'Fecha de exportación',
      Valor: new Date().toLocaleString('es-MX'),
    },
    { Indicador: 'Total de SKUs', Valor: summary.totalSkus },
    { Indicador: 'Unidades totales en almacén', Valor: summary.totalUnits },
    {
      Indicador: 'Capacidad de referencia',
      Valor: summary.effectiveWarehouseCapacity,
    },
    {
      Indicador: 'Base de capacidad',
      Valor:
        summary.capacitySource === 'manual'
          ? 'Capacidad física manual'
          : 'Suma de máximos por SKU',
    },
    {
      Indicador: '% Ocupación de almacén',
      Valor: `${summary.occupancyPct.toFixed(1)}%`,
    },
    {
      Indicador: 'Llenado promedio por SKU',
      Valor: `${summary.avgSkuFillPct.toFixed(1)}%`,
    },
    { Indicador: 'SKUs Agotados', Valor: summary.counts.agotado },
    { Indicador: 'SKUs en Stock Bajo', Valor: summary.counts.bajo },
    { Indicador: 'SKUs en Nivel Óptimo', Valor: summary.counts.optimo },
    { Indicador: 'SKUs en Exceso', Valor: summary.counts.exceso },
    {
      Indicador: 'Unidades sugeridas de reabasto',
      Valor: summary.reorderUnitsTotal,
    },
  ];

  if (hasOrder) {
    const totalOrdered = items.reduce(
      (sum, it) => sum + (orderQuantities?.[it.id] ?? 0),
      0,
    );
    summaryRows.push({
      Indicador: 'Total unidades pedidas',
      Valor: totalOrdered,
    });
  }

  if (summary.totalInventoryValue !== null) {
    summaryRows.push({
      Indicador: 'Valor estimado del inventario',
      Valor: formatCurrency(summary.totalInventoryValue),
    });
  }

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Almacén');

  const safeLabel = reportLabel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_');

  XLSX.writeFile(wb, `STOK_SUMMA_IGNIS_${safeLabel}_${getTimestampSlug()}.xlsx`);
};

export const exportInventoryPdf = (
  items: EnrichedInventoryItem[],
  summary: WarehouseSummary,
  options: {
    title?: string;
    subtitle?: string;
    userEmail?: string | null;
    filenameSlug?: string;
    orderQuantities?: Record<string, number>;
  } = {},
): void => {
  const {
    title = 'Reporte de Existencias',
    subtitle = 'Consulta en tiempo real · Hoja: existencias',
    userEmail,
    filenameSlug = 'existencias',
    orderQuantities,
  } = options;
  const hasOrder = Boolean(orderQuantities && Object.keys(orderQuantities).length > 0);
  const totalOrderedUnits = hasOrder
    ? items.reduce((sum, it) => sum + (orderQuantities?.[it.id] ?? 0), 0)
    : 0;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Dark obsidian header banner with subtle royal violet accent rule
  doc.setFillColor(11, 11, 18);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setFillColor(139, 92, 246);
  doc.rect(0, 68, pageWidth, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('STOK SUMMA IGNIS', 34, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(186, 186, 208);
  doc.text(`${title}  ·  ${subtitle}`, 34, 48);

  const dateText = new Date().toLocaleString('es-MX');
  doc.setFontSize(9);
  doc.setTextColor(186, 186, 208);
  doc.text(dateText, pageWidth - 34, 30, { align: 'right' });
  if (userEmail) {
    doc.text(userEmail, pageWidth - 34, 46, { align: 'right' });
  }

  // KPI strip
  const kpiY = 88;
  const kpiGap = 10;
  const kpiWidth = (pageWidth - 68 - kpiGap * 4) / 5;
  const kpis = [
    { label: 'SKUs listados', value: formatNumber(summary.totalSkus) },
    { label: 'Unidades totales', value: formatNumber(summary.totalUnits) },
    {
      label: 'Ocupación almacén',
      value: formatPercent(summary.occupancyPct),
    },
    {
      label: 'Stock bajo / agotado',
      value: formatNumber(summary.counts.bajo + summary.counts.agotado),
    },
    {
      label: hasOrder ? 'Unidades pedidas' : 'Reabasto sugerido',
      value: formatNumber(hasOrder ? totalOrderedUnits : summary.reorderUnitsTotal),
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = 34 + idx * (kpiWidth + kpiGap);
    doc.setFillColor(246, 246, 251);
    doc.setDrawColor(225, 225, 238);
    doc.roundedRect(x, kpiY, kpiWidth, 44, 5, 5, 'FD');

    doc.setTextColor(102, 103, 128);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(kpi.label, x + 10, kpiY + 16);

    doc.setTextColor(22, 22, 34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(kpi.value, x + 10, kpiY + 33);
  });

  const tableRows = items.map((item) =>
    hasOrder
      ? [
          item.sku,
          item.name.length > 42 ? `${item.name.slice(0, 40)}…` : item.name,
          item.location,
          formatNumber(item.stock),
          formatNumber(orderQuantities?.[item.id] ?? 0),
          formatNumber(item.effectiveMin),
          formatNumber(item.effectiveMax),
          STOCK_STATUS_LABELS[item.status],
        ]
      : [
          item.sku,
          item.name.length > 46 ? `${item.name.slice(0, 44)}…` : item.name,
          item.category,
          formatNumber(item.stock),
          formatNumber(item.effectiveMin),
          formatNumber(item.effectiveMax),
          formatPercent(item.fillPct),
          STOCK_STATUS_LABELS[item.status],
          item.reorderToMax > 0 ? formatNumber(item.reorderToMax) : '—',
        ],
  );

  autoTable(doc, {
    startY: 148,
    margin: { left: 34, right: 34, bottom: 38 },
    head: [
      hasOrder
        ? [
            'SKU',
            'Producto',
            'Ubicación',
            'Existencia',
            'Cant. Pedida',
            'Mín.',
            'Máx.',
            'Estado',
          ]
        : [
            'SKU',
            'Producto',
            'Categoría',
            'Existencia',
            'Mín.',
            'Máx.',
            '% Ocup.',
            'Estado',
            'Reabasto',
          ],
    ],
    body: tableRows,
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 5,
      textColor: [28, 28, 40],
      lineColor: [228, 228, 238],
      lineWidth: 0.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [20, 20, 32],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.2,
    },
    alternateRowStyles: {
      fillColor: [248, 248, 252],
    },
    columnStyles: hasOrder
      ? {
          3: { halign: 'right' },
          4: { halign: 'right', fontStyle: 'bold', textColor: [109, 40, 217] },
          5: { halign: 'right' },
          6: { halign: 'right' },
        }
      : {
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          8: { halign: 'right' },
        },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const val = String(data.cell.raw ?? '');
        if (val === 'Agotado') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Stock bajo') {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Óptimo') {
          data.cell.styles.textColor = [21, 128, 61];
        } else if (val === 'Exceso') {
          data.cell.styles.textColor = [109, 40, 217];
        }
      }
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 140);
      doc.text(
        'Control de Almacén Summa Ignis',
        34,
        pageHeight - 16,
      );
      doc.text(
        `Página ${data.pageNumber} de ${pageCount}`,
        pageWidth - 34,
        pageHeight - 16,
        { align: 'right' },
      );
    },
  });

  doc.save(`STOK_SUMMA_IGNIS_${filenameSlug}_${getTimestampSlug()}.pdf`);
};
