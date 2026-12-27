'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const dataset = require('./data');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE = new Set([
  'text/html; charset=utf-8',
  'text/css; charset=utf-8',
  'application/javascript; charset=utf-8',
  'application/json; charset=utf-8',
  'application/manifest+json; charset=utf-8',
  'image/svg+xml',
  'text/plain; charset=utf-8',
]);

// Pre-serialize full API bundle and compute ETag for fast conditional caching.
const fullBundleJson = JSON.stringify({
  meta: dataset.meta,
  commands: dataset.commands,
  categories: dataset.categories,
  guides: dataset.guides,
  operators: dataset.operators,
  quiz: dataset.quiz,
  challenges: dataset.challenges,
  playbooks: dataset.playbooks,
});
const fullBundleEtag = `"${crypto.createHash('sha256').update(fullBundleJson).digest('hex').slice(0, 16)}"`;

const commandById = new Map();
for (const cmd of dataset.commands) {
  commandById.set(cmd.id.toLowerCase(), cmd);
  if (Array.isArray(cmd.aliases)) {
    for (const alias of cmd.aliases) {
      if (!commandById.has(alias.toLowerCase())) {
        commandById.set(alias.toLowerCase(), cmd);
      }
    }
  }
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
}

function sendBody(req, res, statusCode, bodyBuffer, contentType, extraHeaders = {}) {
  setSecurityHeaders(res);
  res.setHeader('Content-Type', contentType);
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }

  const acceptEncoding = req.headers['accept-encoding'] || '';
  const canGzip =
    COMPRESSIBLE.has(contentType) &&
    bodyBuffer.length > 512 &&
    /\bgzip\b/i.test(acceptEncoding);

  if (canGzip) {
    const gzipped = zlib.gzipSync(bodyBuffer);
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', gzipped.length);
    res.writeHead(statusCode);
    if (req.method === 'HEAD') return res.end();
    return res.end(gzipped);
  }

  res.setHeader('Content-Length', bodyBuffer.length);
  res.writeHead(statusCode);
  if (req.method === 'HEAD') return res.end();
  return res.end(bodyBuffer);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  const buf = Buffer.from(JSON.stringify(data), 'utf8');
  sendBody(req, res, statusCode, buf, 'application/json; charset=utf-8', extraHeaders);
}

function safeDecode(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function matchesQuery(cmd, q) {
  if (!q) return true;
  const hay = [
    cmd.name,
    cmd.summary,
    cmd.description,
    cmd.category,
    cmd.level,
    cmd.syntax,
    cmd.powershell || '',
    cmd.bash || '',
    ...(cmd.aliases || []),
    ...(cmd.tags || []),
    ...(cmd.intents || []),
    ...(cmd.parameters || []).map((p) => `${p.flag} ${p.desc}`),
    ...(cmd.examples || []).map((e) => `${e.title} ${e.command}`),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

function injectCounts(text) {
  const { total, examples } = dataset.meta.counts;
  return text
    .replace(/\b130\s+Windows\s+CMD\s+commands\b/g, `${total} Windows CMD commands`)
    .replace(/\b390\+\s+real\s+examples\b/g, `${examples} real examples`);
}

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectCommandMeta(html, cmd) {
  const title = `${cmd.name} — Windows CMD Command Guide | CMD For All`;
  const desc = `${cmd.name}: ${cmd.summary} Syntax, flags, ${cmd.examples.length} examples, PowerShell & Bash equivalents.`;
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/,
      `<meta name="description" content="${escapeHtmlAttr(desc)}" />`
    );
}

function serveHtmlShell(req, res, commandId) {
  const filePath = path.join(PUBLIC_DIR, 'index.html');
  fs.readFile(filePath, 'utf8', (err, raw) => {
    if (err) return sendJson(req, res, 500, { error: 'Failed to load app shell' });
    let html = injectCounts(raw);
    if (commandId) {
      const cmd = commandById.get(commandId.toLowerCase());
      if (cmd) html = injectCommandMeta(html, cmd);
    }
    sendBody(req, res, 200, Buffer.from(html, 'utf8'), 'text/html; charset=utf-8', {
      'Cache-Control': 'no-cache',
    });
  });
}

function handleApi(req, res, url) {
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    return sendJson(req, res, 200, {
      status: 'ok',
      version: dataset.meta.version,
      totalCommands: dataset.commands.length,
      uptime: Math.round(process.uptime()),
    });
  }

  if (pathname === '/api/bundle') {
    if (req.headers['if-none-match'] === fullBundleEtag) {
      setSecurityHeaders(res);
      res.setHeader('ETag', fullBundleEtag);
      res.writeHead(304);
      return res.end();
    }
    return sendBody(
      req,
      res,
      200,
      Buffer.from(fullBundleJson, 'utf8'),
      'application/json; charset=utf-8',
      {
        ETag: fullBundleEtag,
        'Cache-Control': 'public, max-age=300',
      }
    );
  }

  if (pathname === '/api/commands') {
    const level = (url.searchParams.get('level') || '').toLowerCase();
    const category = (url.searchParams.get('category') || '').toLowerCase();
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const admin = url.searchParams.get('admin');

    let results = dataset.commands;
    if (level && level !== 'all') {
      results = results.filter((c) => c.level === level);
    }
    if (category && category !== 'all') {
      results = results.filter((c) => c.category.toLowerCase() === category);
    }
    if (admin === 'true') {
      results = results.filter((c) => Boolean(c.adminRequired));
    }
    if (q) {
      results = results.filter((c) => matchesQuery(c, q));
    }

    return sendJson(
      req,
      res,
      200,
      {
        count: results.length,
        commands: results,
      },
      { 'Cache-Control': 'public, max-age=120' }
    );
  }

  if (pathname.startsWith('/api/commands/')) {
    const rawId = safeDecode(pathname.slice('/api/commands/'.length));
    if (rawId === null) {
      return sendJson(req, res, 400, { error: 'Malformed command URL.' });
    }
    const cmd = commandById.get(rawId.toLowerCase());
    if (!cmd) {
      return sendJson(req, res, 404, { error: `Command "${rawId}" not found.` });
    }
    return sendJson(req, res, 200, cmd, { 'Cache-Control': 'public, max-age=300' });
  }

  if (pathname === '/api/categories') {
    return sendJson(
      req,
      res,
      200,
      { categories: dataset.categories },
      { 'Cache-Control': 'public, max-age=300' }
    );
  }

  if (pathname === '/api/guides') {
    return sendJson(
      req,
      res,
      200,
      { guides: dataset.guides, operators: dataset.operators },
      { 'Cache-Control': 'public, max-age=300' }
    );
  }

  if (pathname === '/api/quiz') {
    const level = (url.searchParams.get('level') || '').toLowerCase();
    const items =
      level && level !== 'all'
        ? dataset.quiz.filter((q) => q.level === level)
        : dataset.quiz;
    return sendJson(req, res, 200, { count: items.length, questions: items });
  }

  if (pathname === '/api/playbooks') {
    return sendJson(
      req,
      res,
      200,
      { count: dataset.playbooks.length, playbooks: dataset.playbooks },
      { 'Cache-Control': 'public, max-age=300' }
    );
  }

  return sendJson(req, res, 404, { error: 'API endpoint not found.' });
}

function serveStaticFile(req, res, filePath, reqPathname) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      return sendJson(req, res, 404, { error: 'Not found' });
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const extraHeaders = {};

    if (reqPathname === '/sw.js') {
      extraHeaders['Cache-Control'] = 'no-cache, no-store, must-revalidate';
      extraHeaders['Service-Worker-Allowed'] = '/';
    } else if (ext === '.html' || reqPathname === '/manifest.webmanifest') {
      extraHeaders['Cache-Control'] = 'no-cache';
    } else if (ext === '.png' || ext === '.svg' || ext === '.ico') {
      extraHeaders['Cache-Control'] = 'public, max-age=604800';
    } else {
      extraHeaders['Cache-Control'] = 'public, max-age=3600';
    }

    sendBody(req, res, 200, content, contentType, extraHeaders);
  });
}

function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(req, res, 405, { error: 'Method not allowed' });
  }

  let url;
  try {
    url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendJson(req, res, 400, { error: 'Invalid request URL' });
  }

  const pathname = url.pathname;

  if (pathname === '/robots.txt') {
    const origin = `http://${req.headers.host || 'localhost'}`;
    const body = `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
    return sendBody(req, res, 200, Buffer.from(body, 'utf8'), 'text/plain; charset=utf-8', {
      'Cache-Control': 'public, max-age=3600',
    });
  }

  if (pathname === '/sitemap.xml') {
    const origin = `http://${req.headers.host || 'localhost'}`;
    const staticRoutes = ['/', '/commands', '/playbooks', '/sandbox', '/quiz', '/saved'];
    const urls = [
      ...staticRoutes.map((r) => `${origin}${r}`),
      ...dataset.commands.map((c) => `${origin}/commands/${encodeURIComponent(c.id)}`),
    ];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map((u) => `  <url><loc>${escapeHtmlAttr(u)}</loc></url>`).join('\n') +
      '\n</urlset>\n';
    return sendBody(req, res, 200, Buffer.from(xml, 'utf8'), 'application/xml; charset=utf-8', {
      'Cache-Control': 'public, max-age=3600',
    });
  }

  if (pathname.startsWith('/api/')) {
    return handleApi(req, res, url);
  }

  // Dynamic count injection for manifest.webmanifest & offline.html
  if (pathname === '/manifest.webmanifest' || pathname === '/offline.html') {
    const target = path.join(PUBLIC_DIR, pathname.slice(1));
    fs.readFile(target, 'utf8', (err, text) => {
      if (err) return sendJson(req, res, 404, { error: 'Not found' });
      const ct = pathname.endsWith('.webmanifest')
        ? 'application/manifest+json; charset=utf-8'
        : 'text/html; charset=utf-8';
      sendBody(req, res, 200, Buffer.from(injectCounts(text), 'utf8'), ct, {
        'Cache-Control': 'no-cache',
      });
    });
    return;
  }

  // Direct command deep link with dynamic SEO metadata
  if (pathname.startsWith('/commands/')) {
    const decoded = safeDecode(pathname.slice('/commands/'.length));
    if (decoded === null) return sendJson(req, res, 400, { error: 'Malformed URL.' });
    const rawId = decoded.replace(/\/+$/, '');
    return serveHtmlShell(req, res, rawId);
  }

  // Resolve static file safely inside PUBLIC_DIR
  const decodedPath = safeDecode(pathname);
  if (decodedPath === null) return sendJson(req, res, 400, { error: 'Malformed URL.' });
  const safePath = path.normalize(decodedPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(req, res, 403, { error: 'Forbidden' });
  }

  if (pathname === '/' || pathname === '/index.html') {
    return serveHtmlShell(req, res, null);
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      return serveStaticFile(req, res, filePath, pathname);
    }

    // SPA fallback for client routes (e.g., /commands, /playbooks, /sandbox, /quiz, /saved)
    const ext = path.extname(pathname);
    if (!ext) {
      return serveHtmlShell(req, res, null);
    }

    return sendJson(req, res, 404, { error: 'Asset not found' });
  });
}

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(
    `CMD For All server running at http://${displayHost}:${PORT} (${dataset.commands.length} commands loaded)`
  );
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
