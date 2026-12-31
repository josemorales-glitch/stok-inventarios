const SPREADSHEET_ID = '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
const DEFAULT_TAB = 'existencias';
const SAFE_TAB_PATTERN = /^[a-zA-Z0-9_\- áéíóúÁÉÍÓÚñÑ.]{1,64}$/;

const parseGvizJsonText = (rawText) => {
  const startIdx = rawText.indexOf('{');
  const endIdx = rawText.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return null;
  }
  try {
    return JSON.parse(rawText.slice(startIdx, endIdx + 1));
  } catch {
    return null;
  }
};

const formatGvizCell = (cell) => {
  if (!cell) return '';
  if (typeof cell.f === 'string' && cell.f.trim() !== '') {
    return cell.f.trim();
  }
  if (cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? String(cell.v) : '';
  if (typeof cell.v === 'boolean') return cell.v ? 'TRUE' : 'FALSE';
  return '';
};

const jsonResponse = (statusCode, payload, extraHeaders = {}) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  },
  body: JSON.stringify(payload),
});

export const handler = async (event) => {
  const rawTab =
    typeof event?.queryStringParameters?.tab === 'string'
      ? event.queryStringParameters.tab.trim()
      : DEFAULT_TAB;
  const tab = SAFE_TAB_PATTERN.test(rawTab) ? rawTab : DEFAULT_TAB;

  const gvizUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
    tab,
  )}`;

  try {
    const upstream = await fetch(gvizUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
        Accept: 'application/json,text/plain;q=0.9,*/*;q=0.1',
      },
    });

    const location = upstream.headers.get('location') ?? '';
    const isRedirect = upstream.status >= 300 && upstream.status < 400;

    if (
      upstream.status === 401 ||
      upstream.status === 403 ||
      (isRedirect &&
        (location.includes('accounts.google.com') ||
          location.includes('ServiceLogin')))
    ) {
      return jsonResponse(403, {
        code: 'SHEET_PRIVATE',
        message:
          'Esta hoja aún está restringida. Para consultarla sin inicio de sesión, compártela como "Cualquier persona con el enlace puede ver".',
        activeTab: tab,
      });
    }

    if (upstream.status === 404) {
      return jsonResponse(404, {
        code: 'NOT_FOUND',
        message: 'No se encontró la hoja de datos o la pestaña "existencias".',
        activeTab: tab,
      });
    }

    let finalResponse = upstream;
    if (isRedirect && location.startsWith('https://docs.google.com/')) {
      finalResponse = await fetch(location, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
          Accept: 'application/json,text/plain;q=0.9,*/*;q=0.1',
        },
      });
    }

    const contentType = finalResponse.headers.get('content-type') ?? '';
    const bodyText = await finalResponse.text();

    if (
      !finalResponse.ok ||
      contentType.includes('text/html') ||
      bodyText.trimStart().toLowerCase().startsWith('<!doctype html') ||
      bodyText.trimStart().toLowerCase().startsWith('<html')
    ) {
      return jsonResponse(403, {
        code: 'SHEET_PRIVATE',
        message:
          'El acceso público a esta hoja no está habilitado. Activa "Cualquier persona con el enlace puede ver" (Lector) y vuelve a intentar.',
        activeTab: tab,
      });
    }

    const gviz = parseGvizJsonText(bodyText);
    if (!gviz || gviz.status === 'error' || !gviz.table) {
      return jsonResponse(502, {
        code: 'NETWORK',
        message:
          'No se pudo interpretar la respuesta de la pestaña existencias.',
        activeTab: tab,
      });
    }

    const cols = Array.isArray(gviz.table.cols) ? gviz.table.cols : [];
    const rowsRaw = Array.isArray(gviz.table.rows) ? gviz.table.rows : [];

    const headerRow = cols.map((col, idx) =>
      typeof col.label === 'string' && col.label.trim() !== ''
        ? col.label.trim()
        : col.id || `Columna ${idx + 1}`,
    );

    const dataRows = rowsRaw.map((row) => {
      const cells = Array.isArray(row.c) ? row.c : [];
      return cols.map((_col, idx) => formatGvizCell(cells[idx]));
    });

    const values = headerRow.length > 0 ? [headerRow, ...dataRows] : dataRows;

    return jsonResponse(200, {
      spreadsheetId: SPREADSHEET_ID,
      spreadsheetTitle: 'STOK SUMMA IGNIS',
      activeTab: tab,
      values,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    return jsonResponse(502, {
      code: 'NETWORK',
      message:
        'No se pudo establecer conexión con la fuente de existencias. Intenta de nuevo.',
      activeTab: tab,
    });
  }
};
