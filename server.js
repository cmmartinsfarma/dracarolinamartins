#!/usr/bin/env node
/**
 * Dra. Carolina Martins — servidor do site institucional
 * https://dracarolinamartins.com.br
 *
 * A raiz do repositório é, ao mesmo tempo, o docroot e a raiz do app Node
 * na Hostinger (é onde o build roda e encontra este package.json).
 * Localmente, da raiz do repositório: `npm start`.
 *
 * Serve esta pasta como raiz do site e aplica a janela de ativação do
 * presente do Quebra-Nozes 2026 na rota /q.
 *
 * - Zero dependências: só `node:*` (funciona no Node.js da Hostinger sem build).
 * - O `.htaccess` da raiz NÃO é lido quando o Node atende a requisição;
 *   por isso os headers de segurança, cache e as restrições estão aqui também.
 * - O `config.js` da planilha é gerado no boot a partir das variáveis de ambiente
 *   (a Hostinger não roda `npm run build` por padrão).
 * - Na Hostinger: diretório raiz do app = raiz do repositório, arquivo de
 *   inicialização `server.js`, instalação `npm install`, build `npm run build`.
 *
 * Variáveis de ambiente:
 *   PORT                 porta do app (a Hostinger define)
 *   QN_ACTIVATION_END    fim da janela de ativação (ISO-8601 com offset)
 *                        padrão: 2026-12-19T23:59:59-03:00
 *   QN_PREVIEW_KEY       chave para testar ?preview_state=locked|active&key=...
 *   QN_DATA_DIR          pasta do log de eventos (padrão: ./data)
 *   ACOMPANHAMENTO_API_URL       API do portal no gerenciador
 *   ACOMPANHAMENTO_SECRET        segredo compartilhado opcional com o gerenciador
 *   SHEET_ID             id da planilha do linktree (gera config.js)
 *   SHEET_LINKS/SHEET_CONFIG/RANGE_LINKS/RANGE_CONFIG   opcionais
 *   SITE_ROOT            docroot alternativo (padrão: a própria pasta do server)
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DOCROOT = path.resolve(ROOT, process.env.SITE_ROOT || '.');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const DEFAULT_END = '2026-12-19T23:59:59-03:00';
const ACTIVATION_END = new Date(process.env.QN_ACTIVATION_END || DEFAULT_END);
if (Number.isNaN(ACTIVATION_END.getTime())) {
  console.error('[q] QN_ACTIVATION_END inválida; usando', DEFAULT_END);
  ACTIVATION_END.setTime(new Date(DEFAULT_END).getTime());
}
const PREVIEW_KEY = process.env.QN_PREVIEW_KEY || '';

const COOKIE_NAME = 'qn2026_activated';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 60; // 60 dias

// Voucher (/v) — valores e janela em v/config.json, com override opcional por env.
const V_COOKIE_NAME = 'v_activated';
const V_PREVIEW_KEY = process.env.V_PREVIEW_KEY || '';
const V_DEFAULT_END = '2027-01-31T23:59:59-03:00';
const V_DEFAULT_CONFIG = {
  valor: 'R$ 100',
  aplicacao: 'em qualquer procedimento',
  validade: '31 de janeiro de 2027',
  validadeCurta: '31/01/2027',
  eventoFim: V_DEFAULT_END,
  whatsapp: '5516992133717',
  mensagemWhatsapp:
    'Olá! Ganhei um voucher-presente da Dra. Carolina Martins e quero agendar um procedimento.',
};

function readVoucherConfig() {
  const config = { ...V_DEFAULT_CONFIG };
  const sources = [
    path.join(DOCROOT, 'v', 'config.json'),
    path.resolve(ROOT, process.env.QN_DATA_DIR || 'data', 'voucher-config.json'),
  ];
  for (const file of sources) {
    try {
      const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        for (const key of Object.keys(config)) {
          if (typeof data[key] === 'string' && data[key].trim()) config[key] = data[key].trim();
        }
      }
    } catch (error) {
      if (file.endsWith(path.join('v', 'config.json'))) {
        console.error('[v] não consegui ler v/config.json; usando padrões -', error.message);
      }
    }
  }
  return config;
}

function voucherActivationEnd(config) {
  const raw = process.env.V_ACTIVATION_END || config.eventoFim || V_DEFAULT_END;
  const end = new Date(raw);
  if (Number.isNaN(end.getTime())) {
    console.error('[v] V_ACTIVATION_END/eventoFim inválido; usando', V_DEFAULT_END);
    return new Date(V_DEFAULT_END);
  }
  return end;
}

function renderVoucherHtml(html, config, editMode = false) {
  const digits = String(config.whatsapp || '').replace(/\D/g, '');
  const whatsapp = digits || V_DEFAULT_CONFIG.whatsapp;
  const waUrl = `https://wa.me/${whatsapp}?text=${encodeURIComponent(config.mensagemWhatsapp)}`;
  const configForJs = { ...config, whatsapp };
  const json = JSON.stringify(configForJs)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const esc = (value) =>
    String(value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  const values = {
    VALOR: esc(config.valor),
    APLICACAO: esc(config.aplicacao),
    VALIDADE: esc(config.validade),
    VALIDADE_CURTA: esc(config.validadeCurta),
    EVENTO_FIM: esc(config.eventoFim),
    WA_URL: esc(waUrl),
    CONFIG_JSON: json,
    EDITOR_BOOT: editMode ? '<script>window.__vEditMode = true;</script>' : '',
    EDITOR_HEAD: editMode ? '<link rel="stylesheet" href="editor.css?v=1">' : '',
    EDITOR_SCRIPTS: editMode ? '<script src="editor.js?v=1"></script>' : '',
  };
  return html.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match
  );
}

// Portal do paciente (/acompanhamento) — mesmo contrato de lib/portal.php.
const PORTAL_API_URL =
  process.env.ACOMPANHAMENTO_API_URL || 'https://gerenciadoria.vercel.app/api/acompanhamento';
const PORTAL_API_SECRET = process.env.ACOMPANHAMENTO_SECRET || '';
const PORTAL_COOKIE_NAME = 'qn_acompanhamento';
const PORTAL_COOKIE_PATH = '/acompanhamento/';
const PORTAL_COOKIE_TTL = 60 * 60 * 24 * 30; // 30 dias
const PORTAL_TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
// Sessões do portal no staging Node (em memória; no PHP ficam em data/portal-sessions).
const portalSessions = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

const COMPRESSIBLE = new Set([
  'text/html; charset=utf-8',
  'text/css; charset=utf-8',
  'application/javascript; charset=utf-8',
  'application/json; charset=utf-8',
  'application/manifest+json; charset=utf-8',
  'text/plain; charset=utf-8',
  'application/xml; charset=utf-8',
  'image/svg+xml',
]);

/* ============================================================
   config.js (planilha do linktree)
   ============================================================ */

const CONFIG_KEYS = ['SHEET_ID', 'SHEET_LINKS', 'SHEET_CONFIG', 'RANGE_LINKS', 'RANGE_CONFIG'];

function readConfigValues(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return null;
  }
  const values = {};
  for (const key of CONFIG_KEYS) {
    const match = raw.match(new RegExp(`${key}:\\s*"([^"]*)"`));
    if (!match) return null;
    values[key] = match[1];
  }
  return values;
}

function resolveConfigValues() {
  const env = process.env;
  const current =
    readConfigValues(path.join(DOCROOT, 'linktree', 'config.js')) ||
    readConfigValues(path.join(DOCROOT, 'config.js')) ||
    {};
  return {
    // Sem env, preserva o SHEET_ID já versionado (não publica planilha vazia).
    SHEET_ID: env.SHEET_ID || current.SHEET_ID || '',
    SHEET_LINKS: env.SHEET_LINKS || current.SHEET_LINKS || 'Sheet1',
    SHEET_CONFIG: env.SHEET_CONFIG || current.SHEET_CONFIG || 'Sheet2',
    RANGE_LINKS: env.RANGE_LINKS || current.RANGE_LINKS || 'A:F',
    RANGE_CONFIG: env.RANGE_CONFIG || current.RANGE_CONFIG || 'A:B',
  };
}

function buildConfigSource(values) {
  return `// Arquivo gerado automaticamente por server.js (Hostinger).
// Configure SHEET_ID nas variáveis de ambiente do app Node.
const CONFIG = {
    SHEET_ID: ${JSON.stringify(values.SHEET_ID)},
    SHEET_LINKS: ${JSON.stringify(values.SHEET_LINKS)},
    SHEET_CONFIG: ${JSON.stringify(values.SHEET_CONFIG)},
    RANGE_LINKS: ${JSON.stringify(values.RANGE_LINKS)},
    RANGE_CONFIG: ${JSON.stringify(values.RANGE_CONFIG)},
};
`;
}

const CAMPAIGN_CONFIG_DIRS = ['laser', 'laser-sjb'];

function readSheetId(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (_) {
    return null;
  }
  const match = raw.match(/SHEET_ID:\s*"([^"]*)"/);
  return match ? match[1] : null;
}

function buildCampaignConfigSource(sheetId) {
  return `// Arquivo gerado automaticamente por server.js (Hostinger).
// Configure SHEET_ID nas variáveis de ambiente do app Node.
const CONFIG = {
  SHEET_ID: ${JSON.stringify(sheetId)},
};
`;
}

function writeCampaignConfigFiles(sheetId) {
  if (!sheetId) return; // sem ID, preserva o config.js versionado (fallback estático)
  for (const dir of CAMPAIGN_CONFIG_DIRS) {
    const target = path.join(DOCROOT, dir, 'config.js');
    try {
      if (readSheetId(target) === sheetId) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, buildCampaignConfigSource(sheetId), 'utf8');
      console.log('[config] gerado:', path.relative(ROOT, target));
    } catch (error) {
      console.error('[config] falha ao gerar', target, '-', error.message);
    }
  }
}

function writeConfigFiles() {
  const values = resolveConfigValues();
  const targets = [
    path.join(DOCROOT, 'config.js'),
    path.join(DOCROOT, 'linktree', 'config.js'),
  ];
  for (const target of targets) {
    try {
      const current = readConfigValues(target);
      const same =
        current && CONFIG_KEYS.every((key) => current[key] === values[key]);
      if (same) continue; // nada mudou: não mexe no arquivo versionado
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, buildConfigSource(values), 'utf8');
      console.log('[config] gerado:', path.relative(ROOT, target));
    } catch (error) {
      console.error('[config] falha ao gerar', target, '-', error.message);
    }
  }
  writeCampaignConfigFiles(values.SHEET_ID);
}

/* ============================================================
   Helpers
   ============================================================ */

function setSecurityHeaders(res) {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), camera=(), microphone=(), interest-cohort=()'
  );
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://lh3.googleusercontent.com",
      "connect-src 'self' https://docs.google.com https://lh3.googleusercontent.com",
      "media-src 'self' data: blob:",
      "object-src 'none'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
}

function isSecureRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function parseCookies(header) {
  const out = Object.create(null);
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    out[name] = part.slice(index + 1).trim();
  }
  return out;
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function blockedPath(rel) {
  if (!rel) return false;
  if (/(^|\/)readme\.md$/i.test(rel)) return true;
  if (/\.mjs$/i.test(rel) || /\.tsx$/i.test(rel)) return true;
  if (/^q\/originkit(\/|$)/i.test(rel)) return true;
  // Pastas que não fazem parte do site (dados, impressão, laboratório, includes).
  if (/^(data|print|lib|scrollcraft|reports)(\/|$)/i.test(rel)) return true;
  // Landing pages de campanha: bloqueia apenas arquivos de build/template.
  if (/^(laser|laser-sjb)\/template(\/|$)/i.test(rel)) return true;
  if (/(^|\/)(vercel\.json|package(-lock)?\.json|build-config\.js|planilha\.md)$/i.test(rel)) return true;
  // Arquivos do próprio app e configs que não devem sair pelo site.
  if (rel === 'server.js' || rel === 'config.js') return true;
  if (/^v\/(config\.json|index\.php)$/i.test(rel)) return true;
  if (/^node_modules(\/|$)/i.test(rel)) return true;
  return false;
}

function send(res, status, headers, body, method) {
  res.writeHead(status, headers);
  if (method === 'HEAD' || body == null) res.end();
  else res.end(body);
}

function sendText(res, status, text, method, extraHeaders) {
  const body = Buffer.from(text, 'utf8');
  send(
    res,
    status,
    {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body,
    method
  );
}

function notFound(res, method, wantsHtml) {
  if (wantsHtml) {
    const file = path.join(DOCROOT, '404.html');
    fs.readFile(file, (error, data) => {
      if (error) {
        sendText(res, 404, '<!doctype html><title>404</title><h1>Página não encontrada</h1>', method);
        return;
      }
      send(
        res,
        404,
        {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': data.length,
          'Cache-Control': 'no-cache',
        },
        data,
        method
      );
    });
    return;
  }
  sendText(res, 404, 'Not found', method);
}

/* ============================================================
   Janela de ativação do /q
   ============================================================ */

function decideAccess(req, url, options = {}) {
  const cookieName = options.cookieName || COOKIE_NAME;
  const activationEnd = options.activationEnd || ACTIVATION_END;
  const previewKey = options.previewKey !== undefined ? options.previewKey : PREVIEW_KEY;
  const cookies = parseCookies(req.headers.cookie);
  const hasCookie = cookies[cookieName] === '1';
  const now = Date.now();
  const inWindow = now <= activationEnd.getTime();

  if (options.editAuthorized) {
    return { allowed: true, hasCookie, inWindow, preview: null, edit: true, source: 'edit', now };
  }

  let preview = null;
  const requested = url.searchParams.get('preview_state');
  if (requested === 'locked' || requested === 'active') {
    const key = url.searchParams.get('key') || req.headers['x-qn-preview-key'] || '';
    if (previewKey && safeEqual(key, previewKey)) preview = requested;
  }

  const allowed = preview ? preview === 'active' : inWindow || hasCookie;
  const source = preview
    ? preview === 'active'
      ? 'preview-active'
      : 'preview-locked'
    : inWindow
      ? 'window'
      : hasCookie
        ? 'cookie'
        : 'locked';

  return { allowed, hasCookie, inWindow, preview, source, now };
}

async function serveGift(req, res, url, options = {}) {
  const method = req.method;
  const dir = options.dir || 'q';
  const eventPath = options.path || '/q';
  const headerPrefix = options.headerPrefix || 'X-QN';
  const activationEnd = options.activationEnd || ACTIVATION_END;
  const gateOptions = {
    cookieName: options.cookieName || COOKIE_NAME,
    activationEnd,
    previewKey: options.previewKey,
    editAuthorized: Boolean(options.editAuthorized),
  };
  const decision = decideAccess(req, url, gateOptions);
  const nowIso = new Date(decision.now).toISOString();
  const endIso = activationEnd.toISOString();

  const headers = {
    'X-Robots-Tag': 'noindex, nofollow',
    [`${headerPrefix}-Access`]: decision.source,
    [`${headerPrefix}-Now`]: nowIso,
    [`${headerPrefix}-End`]: endIso,
    'Cache-Control': 'private, no-store, max-age=0',
    Vary: 'Cookie, Accept-Encoding',
  };

  const file = decision.allowed
    ? path.join(DOCROOT, dir, 'index.html')
    : path.join(DOCROOT, dir, 'locked.html');

  let data;
  try {
    data = await fsp.readFile(file);
  } catch (error) {
    console.error(`[${dir}] não consegui ler`, file, '-', error.message);
    return sendText(res, 500, 'Serviço indisponível.', method);
  }

  if (decision.allowed && typeof options.render === 'function') {
    data = Buffer.from(options.render(data.toString('utf8')), 'utf8');
  }

  if (!decision.allowed) headers[`${headerPrefix}-Locked`] = '1';

  if (decision.allowed && !decision.hasCookie && !decision.preview && !decision.edit) {
    const cookie = [
      `${gateOptions.cookieName}=1`,
      `Max-Age=${COOKIE_MAX_AGE}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (isSecureRequest(req)) cookie.push('Secure');
    headers['Set-Cookie'] = cookie.join('; ');

    // Primeira ativação: registra a origem (nfc, ajuda ou direto). Sem cookie,
    // sem IP e sem referrer; só evento, SO e UTM.
    const userAgent = String(req.headers['user-agent'] || '');
    if (userAgent && !BOT_RE.test(userAgent)) {
      appendEvent({
        event: 'gift_open',
        path: eventPath,
        os: osFromUserAgent(userAgent),
        utm: utmFromSearchParams(url.searchParams),
        tag: tagFromSearchParams(url.searchParams) || undefined,
      }).catch((error) => console.error('[track] gift_open:', error.message));
    }
  }

  let body = data;
  if (COMPRESSIBLE.has('text/html; charset=utf-8') && /gzip/.test(req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(data);
    headers['Content-Encoding'] = 'gzip';
  }

  headers['Content-Type'] = 'text/html; charset=utf-8';
  headers['Content-Length'] = body.length;

  send(res, decision.allowed ? 200 : 403, headers, body, method);
}

/* ============================================================
   Arquivos estáticos
   ============================================================ */

const gzipCache = new Map();

function contentTypeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function cacheControlFor(file, type) {
  const rel = path.relative(DOCROOT, file).replace(/\\/g, '/');
  if (rel.startsWith('acompanhamento/')) return 'no-store, max-age=0';
  const name = path.basename(file).toLowerCase();
  if (name === 'sw.js') return 'no-cache, no-store, must-revalidate';
  if (type.startsWith('text/html')) return 'no-cache';
  if (name.endsWith('.webmanifest')) return 'no-cache';
  if (/^image\/|^font\/|^video\//.test(type)) return 'public, max-age=31536000, immutable';
  return 'no-cache';
}

async function serveStatic(req, res, rel) {
  const method = req.method;
  let full = path.join(DOCROOT, rel);

  if (full !== DOCROOT && !full.startsWith(DOCROOT + path.sep)) {
    return notFound(res, method, true);
  }

  let stat;
  try {
    stat = await fsp.stat(full);
  } catch (_) {
    stat = null;
  }

  // Sem extensão: tenta .html (equivalente ao cleanUrls da Vercel)
  if (!stat && !path.extname(rel)) {
    try {
      const candidate = full + '.html';
      const candidateStat = await fsp.stat(candidate);
      if (candidateStat.isFile()) {
        full = candidate;
        stat = candidateStat;
      }
    } catch (_) { /* segue para 404 */ }
  }

  if (!stat) return notFound(res, method, true);

  if (stat.isDirectory()) {
    if (!req.url.split('?')[0].endsWith('/')) {
      const target = req.url.split('?')[0] + '/';
      res.writeHead(301, { Location: target + (req.url.includes('?') ? '?' + req.url.split('?')[1] : '') });
      return res.end();
    }
    full = path.join(full, 'index.html');
    try {
      stat = await fsp.stat(full);
    } catch (_) {
      return notFound(res, method, true);
    }
    if (!stat.isFile()) return notFound(res, method, true);
  }

  const type = contentTypeFor(full);
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const relNormalized = path.relative(DOCROOT, full).replace(/\\/g, '/');
  const headers = {
    'Content-Type': type,
    'Cache-Control': cacheControlFor(full, type),
    ETag: etag,
    'Last-Modified': stat.mtime.toUTCString(),
  };
  if (relNormalized.startsWith('acompanhamento/')) {
    headers['X-Robots-Tag'] = 'noindex, nofollow';
    headers['Referrer-Policy'] = 'no-referrer';
  }

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }

  let data;
  try {
    data = await fsp.readFile(full);
  } catch (error) {
    console.error('[static] falha ao ler', full, '-', error.message);
    return sendText(res, 500, 'Serviço indisponível.', method);
  }

  if (COMPRESSIBLE.has(type) && /gzip/.test(req.headers['accept-encoding'] || '') && data.length > 1024) {
    const cacheKey = `${full}:${stat.mtimeMs}:${stat.size}`;
    let gz = gzipCache.get(cacheKey);
    if (!gz) {
      gz = zlib.gzipSync(data);
      if (gzipCache.size > 64) gzipCache.clear();
      gzipCache.set(cacheKey, gz);
    }
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = gz.length;
    headers.Vary = 'Accept-Encoding';
    return send(res, 200, headers, gz, method);
  }

  headers['Content-Length'] = data.length;
  send(res, 200, headers, data, method);
}

/* ============================================================
   Endpoint de medição (sem cookies)
   ============================================================ */

const TRACK_DIR = path.resolve(ROOT, process.env.QN_DATA_DIR || 'data');
const TRACK_UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const error = new Error('payload grande demais');
        error.statusCode = 413;
        req.destroy();
        reject(error);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sanitizeUtm(value) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const key of TRACK_UTM_KEYS) {
    const item = value[key];
    if (typeof item === 'string' && item) out[key] = item.slice(0, 80);
  }
  return out;
}

function utmFromSearchParams(params) {
  const out = {};
  for (const key of TRACK_UTM_KEYS) {
    const item = params.get(key);
    if (item) out[key] = item.slice(0, 80);
  }
  return out;
}

// tag-id do chip: aceita "04:A2:B3:...", "04 A2 B3 ..." ou já limpo.
function tagFromSearchParams(params) {
  const raw = params.get('t') || '';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 32);
}

function osFromUserAgent(userAgent) {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'other';
}

const BOT_RE = /bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|telegram/i;

async function appendEvent(record) {
  const now = new Date();
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  await fsp.mkdir(TRACK_DIR, { recursive: true });
  await fsp.appendFile(
    path.join(TRACK_DIR, `events-${month}.jsonl`),
    JSON.stringify({ at: now.toISOString(), ...record }) + '\n',
    'utf8'
  );
}

async function trackEvent(req, res) {
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST', 'Cache-Control': 'no-store' });
    return res.end();
  }

  let raw;
  try {
    raw = await readBody(req, 4096);
  } catch (error) {
    res.writeHead(error.statusCode || 400, { 'Cache-Control': 'no-store' });
    return res.end();
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (_) {
    res.writeHead(400, { 'Cache-Control': 'no-store' });
    return res.end();
  }

  const event = payload && typeof payload.event === 'string' ? payload.event : '';
  if (!/^[a-z_]{1,40}$/.test(event)) {
    res.writeHead(400, { 'Cache-Control': 'no-store' });
    return res.end();
  }

  try {
    await appendEvent({
      event,
      path: String(payload.path || '').slice(0, 120),
      os: ['ios', 'android', 'other'].includes(payload.os) ? payload.os : 'other',
      utm: sanitizeUtm(payload.utm),
    });
  } catch (error) {
    console.error('[track] falha ao gravar:', error.message);
  }

  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

/* ============================================================
   Portal do paciente (/acompanhamento) — espelho Node de lib/portal.php
   ============================================================ */

function portalSessionId(req) {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[PORTAL_COOKIE_NAME];
  return typeof sid === 'string' && /^[a-f0-9]{64}$/.test(sid) ? sid : null;
}

function portalSessionToken(req) {
  const sid = portalSessionId(req);
  if (!sid) return null;
  const entry = portalSessions.get(sid);
  if (!entry) return null;
  if (entry.exp <= Date.now()) {
    portalSessions.delete(sid);
    return null;
  }
  return entry.t;
}

function portalCreateSession(token) {
  const sid = crypto.randomBytes(32).toString('hex');
  portalSessions.set(sid, { t: token, exp: Date.now() + PORTAL_COOKIE_TTL * 1000 });
  return sid;
}

function portalCookieHeader(req, value, maxAge) {
  const parts = [
    `${PORTAL_COOKIE_NAME}=${value}`,
    `Max-Age=${maxAge}`,
    `Path=${PORTAL_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (maxAge <= 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

async function portalCall(action, payload) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (PORTAL_API_SECRET) headers['X-Acompanhamento-Key'] = PORTAL_API_SECRET;
    const response = await fetch(PORTAL_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      data = null;
    }
    return {
      ok: Boolean(data && data.ok === true),
      status: response.status,
      data,
      error: data && typeof data.error === 'string' ? data.error : '',
    };
  } catch (error) {
    console.error('[acompanhamento] API indisponível:', error.message);
    return { ok: false, status: 0, data: null, error: 'upstream' };
  }
}

function sendPortal(res, status, body, extraHeaders) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  send(
    res,
    status,
    {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Length': payload.length,
      ...(extraHeaders || {}),
    },
    payload,
    'POST'
  );
}

async function portalEmitSummary(req, res, sessionToken, extraHeaders) {
  if (!sessionToken) return sendPortal(res, 200, { state: 'need_tag' }, extraHeaders);
  const result = await portalCall('summary', { token: sessionToken });
  if (result.ok && result.data && result.data.summary) {
    return sendPortal(res, 200, { state: 'summary', summary: result.data.summary }, extraHeaders);
  }
  if (result.status === 404 || result.error === 'invalid' || result.error === 'unauthorized') {
    const sid = portalSessionId(req);
    if (sid) portalSessions.delete(sid);
    const headers = {
      ...(extraHeaders || {}),
      'Set-Cookie': portalCookieHeader(req, '', 0),
    };
    return sendPortal(res, 200, { state: 'invalid' }, headers);
  }
  return sendPortal(res, 200, { state: 'error', error: 'upstream' }, extraHeaders);
}

async function portalHandleApi(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendPortal(res, 405, { state: 'error', error: 'method_not_allowed' });
  }

  let raw;
  try {
    raw = await readBody(req, 8192);
  } catch (error) {
    return sendPortal(res, error.statusCode || 400, { state: 'error', error: 'bad_request' });
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (_) {
    return sendPortal(res, 400, { state: 'error', error: 'bad_request' });
  }
  if (!payload || typeof payload !== 'object') {
    return sendPortal(res, 400, { state: 'error', error: 'bad_request' });
  }

  const sessionToken = portalSessionToken(req);
  const action = typeof payload.action === 'string' ? payload.action : '';
  const token = typeof payload.t === 'string' && PORTAL_TOKEN_RE.test(payload.t) ? payload.t : null;

  if (action === 'guides') {
    const hostOnly = String(req.headers.host || '').split(':')[0].toLowerCase();
    const localRequest =
      hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '[::1]' || hostOnly === '::1';

    // Prévia local de rascunhos (nunca em produção/staging): lê lib/guias.json.
    if (payload.preview === true && localRequest) {
      try {
        const rawGuides = await fsp.readFile(path.join(DOCROOT, 'lib', 'guias.json'), 'utf8');
        const data = JSON.parse(rawGuides);
        return sendPortal(res, 200, { guias: Array.isArray(data.guias) ? data.guias : [] });
      } catch (error) {
        console.error('[acompanhamento] guias locais indisponíveis:', error.message);
        return sendPortal(res, 200, { guias: [] });
      }
    }

    // Em produção o gerenciador é a fonte de verdade (care_guides); ele só
    // devolve guias com revisado = true do perfil da clínica.
    const result = await portalCall('guides', {});
    if (result.ok && result.data && Array.isArray(result.data.guias)) {
      return sendPortal(res, 200, { guias: result.data.guias });
    }
    return sendPortal(res, 200, { guias: [] });
  }

  if (action === 'preview') {
    const previewToken =
      typeof payload.p === 'string' &&
      payload.p.length <= 1024 &&
      /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(payload.p)
        ? payload.p
        : null;
    if (!previewToken) return sendPortal(res, 200, { state: 'preview_invalid' });
    const result = await portalCall('preview', { token: previewToken });
    if (result.ok && result.data && result.data.summary) {
      return sendPortal(res, 200, { state: 'preview', summary: result.data.summary });
    }
    if (result.status === 404 || result.error === 'invalid_preview') {
      return sendPortal(res, 200, { state: 'preview_invalid' });
    }
    return sendPortal(res, 200, { state: 'error', error: 'upstream' });
  }

  if (action === 'session') return portalEmitSummary(req, res, sessionToken);

  if (action === 'identify') {
    if (!token) return sendPortal(res, 200, { state: 'invalid' });
    if (sessionToken && safeEqual(sessionToken, token)) {
      return portalEmitSummary(req, res, sessionToken);
    }
    const result = await portalCall('identify', { token });
    if (!result.ok) return sendPortal(res, 200, { state: 'error', error: 'upstream' });
    if (result.data && result.data.status === 'confirm') {
      return sendPortal(res, 200, {
        state: 'confirm',
        consentVersion:
          typeof result.data.consentVersion === 'string' ? result.data.consentVersion : '',
      });
    }
    return sendPortal(res, 200, { state: 'invalid' });
  }

  if (action === 'verify') {
    if (!token) return sendPortal(res, 200, { state: 'invalid' });
    const last4 = String(payload.last4 || '').replace(/\D/g, '');
    if (last4.length !== 4) {
      return sendPortal(res, 200, { state: 'confirm', error: 'invalid_phone' });
    }
    if (payload.consent !== true) {
      return sendPortal(res, 200, { state: 'confirm', error: 'consent' });
    }
    const version = typeof payload.consentVersion === 'string' ? payload.consentVersion.slice(0, 40) : '';
    const result = await portalCall('verify', {
      token,
      phoneLast4: last4,
      consent: true,
      consentVersion: version,
    });
    if (result.ok && result.data && result.data.summary) {
      const sid = portalCreateSession(token);
      const cookie = portalCookieHeader(req, sid, PORTAL_COOKIE_TTL);
      return sendPortal(
        res,
        200,
        { state: 'summary', summary: result.data.summary },
        { 'Set-Cookie': cookie }
      );
    }
    if (result.error === 'invalid') return sendPortal(res, 200, { state: 'invalid' });
    if (result.error === 'invalid_phone') {
      return sendPortal(res, 200, { state: 'confirm', error: 'invalid_phone' });
    }
    if (result.error === 'locked') {
      const retryAfterSeconds =
        result.data && Number.isInteger(result.data.retryAfterSeconds)
          ? result.data.retryAfterSeconds
          : 900;
      return sendPortal(res, 200, { state: 'confirm', error: 'locked', retryAfterSeconds });
    }
    if (result.error === 'consent_outdated' || result.error === 'consent_required') {
      return sendPortal(res, 200, { state: 'confirm', error: 'consent_outdated' });
    }
    if (result.error === 'phone_unavailable') {
      return sendPortal(res, 200, { state: 'confirm', error: 'phone_unavailable' });
    }
    return sendPortal(res, 200, { state: 'error', error: 'upstream' });
  }

  if (action === 'summary') return portalEmitSummary(req, res, sessionToken);

  if (action === 'logout') {
    const sid = portalSessionId(req);
    if (sid) portalSessions.delete(sid);
    return sendPortal(
      res,
      200,
      { state: 'need_tag' },
      { 'Set-Cookie': portalCookieHeader(req, '', 0) }
    );
  }

  return sendPortal(res, 400, { state: 'error', error: 'bad_action' });
}

/* ============================================================
   Roteador
   ============================================================ */

async function handle(req, res) {
  setSecurityHeaders(res);

  // Staging nunca deve ser indexado.
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  if (host.startsWith('staging.')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  const rawPath = String(req.url || '').split('?')[0];
  if (rawPath === '/api/track' || rawPath === '/api/track/') {
    return trackEvent(req, res);
  }
  if (rawPath === '/acompanhamento/api' || rawPath === '/acompanhamento/api/') {
    return portalHandleApi(req, res);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Método não permitido.', req.method);
  }

  let url;
  try {
    url = new URL(req.url, 'https://dracarolinamartins.com.br');
  } catch (_) {
    return sendText(res, 400, 'Requisição inválida.', req.method);
  }

  let decoded;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch (_) {
    return sendText(res, 400, 'Requisição inválida.', req.method);
  }

  if (decoded.includes('\0')) return notFound(res, req.method, true);

  const segments = decoded.replace(/\\/g, '/').split('/').filter(Boolean);
  if (segments.some((segment) => segment.startsWith('.'))) {
    return notFound(res, req.method, true);
  }
  const rel = segments.join('/');

  // URL antiga da campanha de São Joaquim -> /laser-sjb/
  if (rel === 'sao-joaquim' || rel.startsWith('sao-joaquim/')) {
    const rest = rel.slice('sao-joaquim'.length).replace(/^\//, '');
    const target = `/laser-sjb/${rest}${url.search}`;
    res.writeHead(301, { Location: target });
    return res.end();
  }

  if (blockedPath(rel)) return notFound(res, req.method, true);

  // Painel de diagnóstico protegido pela chave de preview
  if (rel === '__q-status') {
    if (!PREVIEW_KEY) return notFound(res, req.method, false);
    const key = url.searchParams.get('key') || req.headers['x-qn-preview-key'] || '';
    if (!safeEqual(key, PREVIEW_KEY)) return notFound(res, req.method, false);
    const decision = decideAccess(req, new URL(url.pathname, 'https://x'));
    const body = Buffer.from(
      JSON.stringify(
        {
          now: new Date(decision.now).toISOString(),
          end: ACTIVATION_END.toISOString(),
          window: decision.inWindow ? 'open' : 'closed',
          cookie: decision.hasCookie,
          allowed: decision.allowed,
          source: decision.source,
        },
        null,
        2
      )
    );
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': body.length,
    });
    return res.end(body);
  }

  // Painel de diagnóstico do voucher protegido pela chave de preview
  if (rel === '__v-status') {
    if (!V_PREVIEW_KEY) return notFound(res, req.method, false);
    const key = url.searchParams.get('key') || req.headers['x-v-preview-key'] || '';
    if (!safeEqual(key, V_PREVIEW_KEY)) return notFound(res, req.method, false);
    const voucherConfig = readVoucherConfig();
    const voucherEnd = voucherActivationEnd(voucherConfig);
    const decision = decideAccess(req, new URL(url.pathname, 'https://x'), {
      cookieName: V_COOKIE_NAME,
      activationEnd: voucherEnd,
      previewKey: V_PREVIEW_KEY,
    });
    const body = Buffer.from(
      JSON.stringify(
        {
          now: new Date(decision.now).toISOString(),
          end: voucherEnd.toISOString(),
          window: decision.inWindow ? 'open' : 'closed',
          cookie: decision.hasCookie,
          allowed: decision.allowed,
          source: decision.source,
        },
        null,
        2
      )
    );
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': body.length,
    });
    return res.end(body);
  }

  // Presente do Quebra-Nozes: janela de ativação
  if (rel === 'q' || rel === 'q/index.html' || rel === 'q/locked.html') {
    if (rel === 'q/locked.html') return notFound(res, req.method, true);
    return serveGift(req, res, url);
  }

  // Voucher: janela de ativação (config em v/config.json)
  if (rel === 'v' || rel === 'v/index.html' || rel === 'v/locked.html') {
    if (rel === 'v/locked.html') return notFound(res, req.method, true);
    const editRequested = url.searchParams.get('edit') === '1';
    let editAuthorized = false;
    if (editRequested) {
      const editKey = url.searchParams.get('key') || '';
      if (V_PREVIEW_KEY && editKey && safeEqual(editKey, V_PREVIEW_KEY)) {
        editAuthorized = true;
      }
      if (!editAuthorized) {
        return sendText(
          res,
          403,
          '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Editor do envelope</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#4C0D16;color:#FFF8F3;font-family:system-ui,sans-serif;text-align:center;padding:24px"><main><h1 style="font-weight:500">Editor do envelope</h1><p>Use a chave do painel/preview para abrir o editor.</p></main></body></html>',
          req.method,
          { 'X-Robots-Tag': 'noindex, nofollow' }
        );
      }
    }
    const voucherConfig = readVoucherConfig();
    return serveGift(req, res, url, {
      dir: 'v',
      path: '/v',
      cookieName: V_COOKIE_NAME,
      activationEnd: voucherActivationEnd(voucherConfig),
      previewKey: V_PREVIEW_KEY,
      headerPrefix: 'X-V',
      editAuthorized,
      render: (html) => renderVoucherHtml(html, voucherConfig, editAuthorized),
    });
  }

  return serveStatic(req, res, rel);
}

/* ============================================================
   Boot
   ============================================================ */

function main() {
  if (!fs.existsSync(DOCROOT)) {
    console.error('[boot] docroot não encontrado:', DOCROOT);
    process.exit(1);
  }

  writeConfigFiles();

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error('[server] erro não tratado:', error);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Erro interno.');
      } else {
        res.end();
      }
    });
  });

  server.listen(PORT, HOST, () => {
    console.log(`[server] http://${HOST}:${PORT} · docroot ${DOCROOT}`);
    console.log(`[server] janela do /q até ${ACTIVATION_END.toISOString()}`);
    console.log(`[server] janela do /v até ${voucherActivationEnd(readVoucherConfig()).toISOString()}`);
    console.log(`[server] preview ${PREVIEW_KEY ? 'habilitado' : 'desabilitado'}`);
  });

  const shutdown = (signal) => {
    console.log(`[server] ${signal} recebido; encerrando`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// `node server.js --build` roda só a preparação (config.js) e sai: é o que o
// `npm run build` da Hostinger executa.
if (process.argv.includes('--build')) {
  writeConfigFiles();
  console.log('[build] concluído');
  process.exit(0);
}

main();
