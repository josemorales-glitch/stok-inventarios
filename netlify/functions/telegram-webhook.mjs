import crypto from 'node:crypto';

const SPREADSHEET_ID = '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
const SAFE_TAB_PATTERN = /^[a-zA-Z0-9_\- áéíóúÁÉÍÓÚñÑ.]{1,64}$/;

const SPANISH_STOPWORDS = new Set([
  'hay', 'tienes', 'tiene', 'tienen', 'tenemos', 'contamos', 'existencia', 'existencias',
  'stock', 'disponible', 'disponibles', 'disponibilidad', 'donde', 'esta', 'estan',
  'encuentra', 'encuentran', 'ubicacion', 'ubicado', 'queda', 'quedan', 'buscar', 'busca',
  'dime', 'dices', 'podrias', 'puedes', 'decir', 'saber', 'quiero', 'necesito', 'material',
  'producto', 'pieza', 'articulo', 'almacen', 'bodega', 'del', 'de', 'la', 'el', 'los',
  'las', 'un', 'una', 'unos', 'unas', 'en', 'con', 'por', 'para', 'porfa', 'favor',
  'hola', 'buenas', 'buenos', 'dias', 'tardes', 'noches', 'me', 'si', 'nos', 'algo',
  'algun', 'alguna', 'cuanto', 'cuantos', 'cuanta', 'cuantas', 'que', 'es', 'son',
]);

const stripAccents = (v) =>
  String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const normalizeHeaderKey = (v) => stripAccents(v).replace(/[^a-z0-9]/g, '');

const escapeHtml = (v) =>
  String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const parseNumeric = (raw) => {
  const cleaned = String(raw || '').replace(/[^0-9,.-]/g, '').trim();
  if (!cleaned) return null;
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.replace(/,/g, '')
      : cleaned.includes(',')
      ? cleaned.replace(',', '.')
      : cleaned;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
};

const canonicalizeLocationKey = (raw) =>
  stripAccents(raw)
    .replace(/sontano|zontano|zotano|sotan(?!o)/g, 'sotano')
    .replace(/[^a-z0-9]/g, '');

const formatLocationDisplay = (raw) => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Sin ubicación asignada';
  const match = canonicalizeLocationKey(trimmed).match(/^sotano(\d+)$/);
  return match ? `Sótano ${match[1]}` : trimmed.replace(/\s+/g, ' ');
};

const parseGviz = (rawText) => {
  const s = rawText.indexOf('{');
  const e = rawText.lastIndexOf('}');
  if (s === -1 || e === -1 || e <= s) return null;
  try {
    return JSON.parse(rawText.slice(s, e + 1));
  } catch {
    return null;
  }
};

const formatCell = (cell) => {
  if (!cell) return '';
  if (typeof cell.f === 'string' && cell.f.trim() !== '') return cell.f.trim();
  if (cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  if (typeof cell.v === 'number') return Number.isFinite(cell.v) ? String(cell.v) : '';
  if (typeof cell.v === 'boolean') return cell.v ? 'TRUE' : 'FALSE';
  return '';
};

const isSyntheticHeader = (headers) =>
  headers.length > 0 && headers.every((h) => /^[A-Z]{1,3}$/.test(h.trim()));

async function fetchTab(tabName) {
  const tab = SAFE_TAB_PATTERN.test(tabName) ? tabName : 'existencias';
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tab)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'STOK-SUMMA-IGNIS/1.0' },
  });
  if (!res.ok) throw new Error(`Error reading ${tab}`);
  const gviz = parseGviz(await res.text());
  if (!gviz || gviz.status === 'error' || !gviz.table) throw new Error(`Invalid ${tab}`);
  const cols = Array.isArray(gviz.table.cols) ? gviz.table.cols : [];
  const rowsRaw = Array.isArray(gviz.table.rows) ? gviz.table.rows : [];
  const headers = cols.map((c, i) =>
    typeof c.label === 'string' && c.label.trim() ? c.label.trim() : c.id || `Col ${i + 1}`,
  );
  const rows = rowsRaw.map((r) => {
    const cells = Array.isArray(r.c) ? r.c : [];
    return cols.map((_c, i) => formatCell(cells[i]));
  });
  if (isSyntheticHeader(headers) && rows.length > 0) {
    return { headers: rows[0], rows: rows.slice(1) };
  }
  return { headers, rows };
}

const findCol = (headers, candidates) => {
  const norm = headers.map(normalizeHeaderKey);
  for (const c of candidates) {
    const idx = norm.indexOf(normalizeHeaderKey(c));
    if (idx !== -1) return idx;
  }
  for (const c of candidates) {
    const nc = normalizeHeaderKey(c);
    const idx = norm.findIndex((h) => h.includes(nc));
    if (idx !== -1) return idx;
  }
  return -1;
};

const deriveWebhookSecret = (botToken) =>
  crypto
    .createHmac('sha256', botToken)
    .update('stok-summa-ignis-telegram-webhook')
    .digest('hex')
    .slice(0, 64);

const verifySecret = (received, expected) => {
  if (!received || !expected) return false;
  const a = crypto.createHash('sha256').update(received).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
};

async function sendTelegram(botToken, chatId, html) {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: html.slice(0, 4096),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
}

async function buildReply(rawInput) {
  const rawQuery = String(rawInput || '').trim().slice(0, 160);
  const lower = stripAccents(rawQuery);

  if (
    !rawQuery ||
    /^\/(start|ayuda|help)(@\w+)?\b/.test(lower) ||
    /^(hola|buenas|buenos dias|buenas tardes|buenas noches)[!.\s]*$/.test(lower)
  ) {
    return [
      '<b>Bot de Almacén STOK SUMMA IGNIS</b>',
      '',
      'Pregúntame por cualquier material, SKU o ubicación y te digo si hay existencia y dónde está:',
      '• <code>¿Hay nozzle?</code>',
      '• <code>¿Tienes 436361?</code>',
      '• <code>Dónde está relay</code>',
      '• <code>/stock</code> — Resumen de productos en almacén',
      '• <code>/ubicacion sotano 1</code> — Ver lo que hay en una zona',
    ].join('\n');
  }

  const [exTable, ubTable, qrTable] = await Promise.all([
    fetchTab('existencias'),
    fetchTab('ubicaciones').catch(() => ({ headers: [], rows: [] })),
    fetchTab('QR').catch(() => ({ headers: [], rows: [] })),
  ]);

  const byRack = new Map();
  const aIdx = findCol(ubTable.headers, ['almacen', 'bodega']);
  const rIdx = findCol(ubTable.headers, ['rack', 'codigo', 'gaveta']);
  const lIdx = findCol(ubTable.headers, ['locacion', 'ubicacion', 'zona']);
  for (const row of ubTable.rows) {
    const almacen = aIdx >= 0 ? (row[aIdx] || '').trim() : '';
    const rack = rIdx >= 0 ? (row[rIdx] || '').trim() : '';
    const loc = lIdx >= 0 ? (row[lIdx] || '').trim() : '';
    if (rack) byRack.set(canonicalizeLocationKey(rack), { almacen, rack });
    if (loc) byRack.set(canonicalizeLocationKey(loc), { almacen, rack });
  }

  const skuIdx = findCol(exTable.headers, ['sku', 'qrid', 'codigo']);
  const nameIdx = findCol(exTable.headers, ['producto', 'descripcion', 'nombre']);
  const catIdx = findCol(exTable.headers, ['categoria', 'grupo']);
  const qtyIdx = findCol(exTable.headers, ['cantidad', 'existencia', 'stock']);
  const locIdx = findCol(exTable.headers, ['ubicacion', 'almacen', 'rack', 'locacion']);

  const items = [];
  const exSkus = new Set();
  for (const row of exTable.rows) {
    const sku = skuIdx >= 0 ? (row[skuIdx] || '').trim() : '';
    const name = nameIdx >= 0 ? (row[nameIdx] || '').trim() : sku;
    if (!sku && !name) continue;
    if (sku) exSkus.add(sku.toLowerCase());
    const stock = Math.max(0, (qtyIdx >= 0 ? parseNumeric(row[qtyIdx]) : null) ?? 0);
    const rawLoc = locIdx >= 0 ? (row[locIdx] || '').trim() : '';
    const rackEntry = rawLoc ? byRack.get(canonicalizeLocationKey(rawLoc)) : null;
    items.push({
      sku: sku || 'S/SKU',
      name,
      category: catIdx >= 0 ? (row[catIdx] || '').trim() : '',
      stock,
      loc: rackEntry
        ? `${formatLocationDisplay(rackEntry.almacen)}${rackEntry.rack ? ` (${rackEntry.rack})` : ''}`
        : formatLocationDisplay(rawLoc),
      rawLoc,
    });
  }

  if (/^\/(stock|resumen|existencias|inventario)(@\w+)?\b/.test(lower)) {
    const totalUnits = items.reduce((s, x) => s + x.stock, 0);
    const lines = [
      `<b>Resumen de existencias</b>`,
      `${items.length} SKUs · <b>${totalUnits}</b> unidades en almacén`,
      '',
      ...items.slice(0, 12).map((it) => {
        const icon = it.stock <= 0 ? '🔴' : '🟢';
        return `${icon} <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(it.sku)}</code> · Cant: <b>${it.stock}</b> · 📍 ${escapeHtml(it.loc)}`;
      }),
    ];
    return lines.join('\n');
  }

  const locCmd = lower.match(/^\/(?:ubicacion|bodega|zona|sotano)(?:@\w+)?\s+(.+)$/);
  if (locCmd) {
    const key = canonicalizeLocationKey(locCmd[1]);
    const hits = items.filter(
      (it) =>
        canonicalizeLocationKey(it.loc).includes(key) ||
        canonicalizeLocationKey(it.rawLoc).includes(key),
    );
    if (hits.length === 0) {
      return `No hay productos registrados en <b>${escapeHtml(formatLocationDisplay(locCmd[1]))}</b>.`;
    }
    return [
      `<b>📍 ${escapeHtml(formatLocationDisplay(locCmd[1]))}</b> (${hits.length} SKUs)`,
      '',
      ...hits.slice(0, 12).map(
        (it) => `• <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(it.sku)}</code> · Cant: <b>${it.stock}</b>`,
      ),
    ].join('\n');
  }

  const cleaned = rawQuery.replace(/^\/(buscar|sku)(@\w+)?\s+/i, '').trim();
  const tokens = stripAccents(cleaned)
    .replace(/[¿?¡!,.;:()[\]{}"'`]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const terms = tokens.filter((t) => !SPANISH_STOPWORDS.has(t));
  const activeTerms = terms.length > 0 ? terms : tokens;

  const scoreMatch = (hay, sku) => {
    const nh = stripAccents(hay);
    const ns = stripAccents(sku).trim();
    let sc = 0;
    if (ns && activeTerms.some((t) => t === ns)) sc += 140;
    if (ns && activeTerms.some((t) => t.length >= 2 && ns.includes(t))) sc += 60;
    let count = 0;
    for (const t of activeTerms) {
      if (nh.includes(t)) {
        count += 1;
        sc += t.length >= 4 ? 20 : 12;
      }
    }
    if (activeTerms.length > 1 && count === activeTerms.length) sc += 45;
    return sc;
  };

  const exHits = items
    .map((it) => ({ it, sc: scoreMatch(`${it.sku} ${it.name} ${it.category} ${it.loc}`, it.sku) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 6)
    .map((x) => x.it);

  const qSkuIdx = findCol(qrTable.headers, ['sku', 'codigo', 'id']);
  const qNameIdx = findCol(qrTable.headers, ['descripcion', 'producto', 'nombre']);
  const qCatIdx = findCol(qrTable.headers, ['categoria', 'grupo']);
  const catHits = qrTable.rows
    .map((r) => ({
      sku: qSkuIdx >= 0 ? (r[qSkuIdx] || '').trim() : '',
      name: qNameIdx >= 0 ? (r[qNameIdx] || '').trim() : '',
      category: qCatIdx >= 0 ? (r[qCatIdx] || '').trim() : '',
    }))
    .filter((r) => r.sku && !exSkus.has(r.sku.toLowerCase()))
    .map((r) => ({ r, sc: scoreMatch(`${r.sku} ${r.name} ${r.category}`, r.sku) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 4)
    .map((x) => x.r);

  if (exHits.length === 0 && catHits.length === 0) {
    return `No encontré <b>${escapeHtml(cleaned)}</b> en existencias ni en el catálogo.\nIntenta con el SKU o una palabra clave más corta.`;
  }

  const out = [];
  if (exHits.length > 0) {
    const anyAvail = exHits.some((x) => x.stock > 0);
    out.push(
      anyAvail
        ? `<b>Sí hay existencia</b> (${exHits.length}):`
        : `<b>Sin stock disponible</b> (${exHits.length}):`,
    );
    for (const it of exHits) {
      const icon = it.stock <= 0 ? '🔴' : '🟢';
      out.push(
        `\n${icon} <b>${escapeHtml(it.name)}</b>\n   SKU: <code>${escapeHtml(it.sku)}</code>\n   Existencia: <b>${it.stock}</b>\n   Ubicación: <b>${escapeHtml(it.loc)}</b>`,
      );
    }
  }
  if (catHits.length > 0) {
    out.push(
      exHits.length > 0
        ? '\n<i>En catálogo QR sin existencia registrada:</i>'
        : '<b>Sin existencia registrada en almacén</b>, pero sí existe en el catálogo QR:',
    );
    for (const c of catHits) {
      out.push(`⚪ ${escapeHtml(c.name)} — SKU: <code>${escapeHtml(c.sku)}</code> (0 en existencias)`);
    }
  }
  return out.join('\n');
}

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!botToken) {
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  }

  const headers = event.headers || {};
  const receivedSecret =
    headers['x-telegram-bot-api-secret-token'] ||
    headers['X-Telegram-Bot-Api-Secret-Token'];

  if (!verifySecret(receivedSecret, deriveWebhookSecret(botToken))) {
    return { statusCode: 401, body: JSON.stringify({ ok: false }) };
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  }

  const msg = payload.message || payload.edited_message;
  const chatId = msg?.chat?.id;
  const text = typeof msg?.text === 'string' ? msg.text.trim() : '';
  if ((typeof chatId !== 'number' && typeof chatId !== 'string') || !text) {
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  }

  try {
    const replyHtml = await buildReply(text);
    await sendTelegram(botToken, chatId, replyHtml);
  } catch {
    await sendTelegram(
      botToken,
      chatId,
      'No pude consultar las existencias en este momento. Intenta de nuevo.',
    ).catch(() => {});
  }

  return { statusCode: 200, body: JSON.stringify({ ok: true }) };
};
