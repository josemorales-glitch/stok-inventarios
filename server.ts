import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deleteTelegramWebhook,
  deriveWebhookSecret,
  fetchTelegramUpdates,
  getTelegramWebhookInfo,
  queryInventory,
  sendTelegramMessage,
  setTelegramWebhook,
  verifyWebhookSecret,
} from './server/telegramBot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SPREADSHEET_ID = '12HZZb-Agf5v1k1fhXnMC8KviARNd-T-gX7bCLy2JsFg';
const DEFAULT_TAB = 'existencias';

const SAFE_TAB_PATTERN = /^[a-zA-Z0-9_\- áéíóúÁÉÍÓÚñÑ.]{1,64}$/;

interface GvizCol {
  id?: string;
  label?: string;
  type?: string;
}

interface GvizCell {
  v?: string | number | boolean | null;
  f?: string | null;
}

interface GvizRow {
  c?: Array<GvizCell | null>;
}

interface GvizResponse {
  status?: string;
  table?: {
    cols?: GvizCol[];
    rows?: GvizRow[];
  };
  errors?: Array<{ detailed_message?: string; message?: string }>;
}

const parseGvizJsonText = (rawText: string): GvizResponse | null => {
  const startIdx = rawText.indexOf('{');
  const endIdx = rawText.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return null;
  }
  try {
    return JSON.parse(rawText.slice(startIdx, endIdx + 1)) as GvizResponse;
  } catch {
    return null;
  }
};

const formatGvizCell = (cell: GvizCell | null | undefined): string => {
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

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get('/api/existencias', async (req, res) => {
  const rawTab =
    typeof req.query.tab === 'string' ? req.query.tab.trim() : DEFAULT_TAB;
  const tab = SAFE_TAB_PATTERN.test(rawTab) ? rawTab : DEFAULT_TAB;

  // Do NOT pass headers=0 — gviz omits labels on numeric/date columns when headers=0 is set.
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
      res.status(403).json({
        code: 'SHEET_PRIVATE',
        message:
          'Esta hoja aún está restringida. Para consultarla sin inicio de sesión, compártela como "Cualquier persona con el enlace puede ver".',
        activeTab: tab,
      });
      return;
    }

    if (upstream.status === 404) {
      res.status(404).json({
        code: 'NOT_FOUND',
        message: 'No se encontró la hoja de datos o la pestaña "existencias".',
        activeTab: tab,
      });
      return;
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
      res.status(403).json({
        code: 'SHEET_PRIVATE',
        message:
          'El acceso público a esta hoja no está habilitado. Activa "Cualquier persona con el enlace puede ver" (Lector) y vuelve a intentar.',
        activeTab: tab,
      });
      return;
    }

    const gviz = parseGvizJsonText(bodyText);
    if (!gviz || gviz.status === 'error' || !gviz.table) {
      res.status(502).json({
        code: 'NETWORK',
        message:
          'No se pudo interpretar la respuesta de la pestaña existencias.',
        activeTab: tab,
      });
      return;
    }

    const cols = Array.isArray(gviz.table.cols) ? gviz.table.cols : [];
    const rowsRaw = Array.isArray(gviz.table.rows) ? gviz.table.rows : [];

    const headerRow = cols.map((col, idx) =>
      typeof col.label === 'string' && col.label.trim() !== ''
        ? col.label.trim()
        : col.id || `Columna ${idx + 1}`,
    );

    const dataRows: string[][] = rowsRaw.map((row) => {
      const cells = Array.isArray(row.c) ? row.c : [];
      return cols.map((_col, idx) => formatGvizCell(cells[idx]));
    });

    // Check if the table really has labels; if all labels are empty/letters only, keep dataRows as-is.
    const values = headerRow.length > 0 ? [headerRow, ...dataRows] : dataRows;

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      spreadsheetId: SPREADSHEET_ID,
      spreadsheetTitle: 'STOK SUMMA IGNIS',
      activeTab: tab,
      values,
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    res.status(502).json({
      code: 'NETWORK',
      message:
        'No se pudo establecer conexión con la fuente de existencias. Intenta de nuevo.',
      activeTab: tab,
    });
  }
});

const SAFE_DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{15,80}$/;

app.get('/api/image', async (req, res) => {
  const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
  if (!SAFE_DRIVE_ID_PATTERN.test(id)) {
    res.status(400).json({ error: 'Identificador de imagen inválido.' });
    return;
  }

  const rawSize = typeof req.query.sz === 'string' ? Number(req.query.sz) : 1200;
  const size = rawSize <= 320 ? 240 : 1200;

  const targetUrl = `https://lh3.googleusercontent.com/d/${id}=w${size}`;

  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });

    const contentType = upstream.headers.get('content-type') ?? '';
    if (!upstream.ok || !contentType.startsWith('image/')) {
      // Fallback to Drive thumbnail endpoint once
      const fallbackUrl = `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`;
      const fallbackRes = await fetch(fallbackUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'STOK-SUMMA-IGNIS/1.0',
          Accept: 'image/*',
        },
      });
      const fallbackType = fallbackRes.headers.get('content-type') ?? '';
      if (!fallbackRes.ok || !fallbackType.startsWith('image/')) {
        res.status(404).json({ error: 'Imagen no disponible públicamente.' });
        return;
      }
      const fbBuffer = Buffer.from(await fallbackRes.arrayBuffer());
      res.setHeader('Content-Type', fallbackType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(fbBuffer);
      return;
    }

    const imgBuffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(imgBuffer);
  } catch {
    res.status(502).json({ error: 'Error al descargar la imagen.' });
  }
});

const resolvePublicBaseUrl = (req: express.Request): string | null => {
  const candidates: string[] = [];
  const envAppUrl = (process.env.APP_URL ?? '').trim();
  if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
    candidates.push(envAppUrl);
  }
  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader =
    typeof forwardedHost === 'string'
      ? forwardedHost.split(',')[0].trim()
      : typeof req.headers.host === 'string'
      ? req.headers.host.trim()
      : '';
  if (hostHeader) {
    candidates.push(`https://${hostHeader}`);
  }

  for (const raw of candidates) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') continue;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host.endsWith('.local')
      ) {
        continue;
      }
      return parsed.origin;
    } catch {
      continue;
    }
  }
  return null;
};

const PRODUCTION_WEBHOOK_URL =
  'https://stok-inventarios.netlify.app/api/telegram/webhook';

const checkNetlifyBotConfigured = async (): Promise<boolean> => {
  try {
    const res = await fetch(PRODUCTION_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    });
    // When TELEGRAM_BOT_TOKEN is configured on Netlify, missing secret header returns 401
    return res.status === 401;
  } catch {
    return false;
  }
};

app.use('/api/telegram', express.json({ limit: '256kb' }));

let telegramPollingActive = false;

app.get('/api/telegram/status', async (req, res) => {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const publicBase = resolvePublicBaseUrl(req);
  const expectedWebhookUrl = PRODUCTION_WEBHOOK_URL || (publicBase ? `${publicBase}/api/telegram/webhook` : null);

  let activeWebhookUrl: string | null = null;
  let pendingUpdateCount = 0;
  let lastErrorMessage: string | null = null;
  const netlifyConfigured = await checkNetlifyBotConfigured();

  if (botToken) {
    try {
      const info = await getTelegramWebhookInfo(botToken);
      if (info.ok) {
        activeWebhookUrl = info.url || null;
        pendingUpdateCount = info.pendingUpdateCount ?? 0;
        lastErrorMessage = info.lastErrorMessage || null;
      }
    } catch {
      activeWebhookUrl = null;
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    configured: botToken.length > 0,
    netlifyConfigured,
    mode: telegramPollingActive ? 'polling' : 'webhook',
    expectedWebhookUrl,
    activeWebhookUrl,
    pendingUpdateCount,
    lastErrorMessage,
    webhookMatches:
      Boolean(expectedWebhookUrl) &&
      Boolean(activeWebhookUrl) &&
      activeWebhookUrl === expectedWebhookUrl,
  });
});

app.post('/api/telegram/setup', async (_req, res) => {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  if (!botToken) {
    res.status(400).json({
      ok: false,
      error:
        'Configura TELEGRAM_BOT_TOKEN en los Secrets del servidor antes de activar el webhook.',
    });
    return;
  }

  const netlifyConfigured = await checkNetlifyBotConfigured();
  if (!netlifyConfigured) {
    res.status(400).json({
      ok: false,
      error:
        'Falta configurar TELEGRAM_BOT_TOKEN en las variables de entorno de Netlify y redesplegar.',
    });
    return;
  }

  const webhookUrl = PRODUCTION_WEBHOOK_URL;
  try {
    const result = await setTelegramWebhook(
      botToken,
      webhookUrl,
      deriveWebhookSecret(botToken),
    );
    if (!result.ok) {
      res.status(502).json({
        ok: false,
        error: result.description || 'Telegram rechazó el registro del webhook.',
      });
      return;
    }
    telegramPollingActive = false;
    res.status(200).json({
      ok: true,
      webhookUrl,
    });
  } catch {
    res.status(502).json({
      ok: false,
      error: 'No se pudo conectar con la API de Telegram.',
    });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  if (!botToken) {
    res.status(200).json({ ok: true });
    return;
  }

  const receivedSecret = req.headers['x-telegram-bot-api-secret-token'];
  const secretHeader = typeof receivedSecret === 'string' ? receivedSecret : undefined;
  if (!verifyWebhookSecret(secretHeader, deriveWebhookSecret(botToken))) {
    res.status(401).json({ ok: false });
    return;
  }

  const message = req.body?.message ?? req.body?.edited_message;
  const chatId = message?.chat?.id;
  const text = typeof message?.text === 'string' ? message.text.trim() : '';

  if ((typeof chatId !== 'number' && typeof chatId !== 'string') || !text) {
    res.status(200).json({ ok: true });
    return;
  }

  try {
    const result = await queryInventory(text);
    await sendTelegramMessage(botToken, chatId, result.replyHtml);
  } catch {
    await sendTelegramMessage(
      botToken,
      chatId,
      'No pude consultar las existencias en este momento. Intenta de nuevo en unos segundos.',
    ).catch(() => {});
  }

  res.status(200).json({ ok: true });
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STOK SUMMA IGNIS server listening on http://localhost:${PORT}`);
    const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
    if (botToken) {
      void startTelegramPolling(botToken);
    }
  });
}

async function startTelegramPolling(botToken: string) {
  if (telegramPollingActive) return;
  telegramPollingActive = true;

  const isPreviewWebhook = (url: string): boolean => {
    if (!url) return true;
    try {
      const host = new URL(url).hostname.toLowerCase();
      return (
        host.includes('ais-dev-') ||
        host.includes('ais-pre-') ||
        host === 'localhost' ||
        host === '127.0.0.1'
      );
    } catch {
      return true;
    }
  };

  // Prefer the always-on Netlify production webhook as soon as TELEGRAM_BOT_TOKEN is configured there
  try {
    const netlifyReady = await checkNetlifyBotConfigured();
    if (netlifyReady) {
      const reg = await setTelegramWebhook(
        botToken,
        PRODUCTION_WEBHOOK_URL,
        deriveWebhookSecret(botToken),
      );
      if (reg.ok) {
        console.log('Telegram webhook linked to Netlify 24/7.');
        telegramPollingActive = false;
        return;
      }
    }

    const info = await getTelegramWebhookInfo(botToken);
    if (info.ok && info.url && !isPreviewWebhook(info.url)) {
      console.log('External Telegram webhook detected; skipping polling mode.');
      telegramPollingActive = false;
      return;
    }
    if (info.ok && info.url) {
      await deleteTelegramWebhook(botToken, false);
    }
  } catch {
    // Proceed to polling retry loop
  }

  console.log('Telegram bot polling active.');
  let offset = 0;

  while (telegramPollingActive) {
    try {
      const batch = await fetchTelegramUpdates(botToken, offset, 25);
      if (!batch.ok) {
        await new Promise((r) => setTimeout(r, batch.status === 409 ? 15000 : 4000));
        continue;
      }

      for (const update of batch.updates) {
        offset = update.update_id + 1;
        const msg = update.message ?? update.edited_message;
        const chatId = msg?.chat?.id;
        const text = typeof msg?.text === 'string' ? msg.text.trim() : '';
        if ((typeof chatId !== 'number' && typeof chatId !== 'string') || !text) {
          continue;
        }
        try {
          const reply = await queryInventory(text);
          await sendTelegramMessage(botToken, chatId, reply.replyHtml);
        } catch {
          await sendTelegramMessage(
            botToken,
            chatId,
            'No pude consultar las existencias en este momento. Intenta de nuevo en unos segundos.',
          ).catch(() => {});
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

void startServer();
