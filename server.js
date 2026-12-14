import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { networkInterfaces } from 'node:os';
import { parseSupportedUrl } from './src/platforms.js';
import { normaliseMedia, publicMedia, QUALITIES } from './src/media.js';
import { extractInfo, getEngineStatus, YtDlpError } from './src/ytdlp.js';
import {
  cleanupStaleDownloads,
  consumeDownload,
  getDownload,
  getDownloadStats,
  startDownload,
  startDownloadJanitor,
} from './src/downloads.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_LIMIT = 80;
const infoCache = new Map();

const app = express();
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:', 'https:', 'http:'],
        manifestSrc: ["'self'"],
        mediaSrc: ["'self'", 'blob:', 'https:', 'http:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
  }),
);
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Robots-Tag', 'noindex');
  next();
});
app.use(express.json({ limit: '16kb' }));

app.use(
  express.static(join(ROOT, 'public'), {
    etag: true,
    maxAge: '1h',
    setHeaders(res, path) {
      if (path.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

function rateLimit({ windowMs, max, message }) {
  const buckets = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }, Math.min(windowMs, 60_000));
  cleanup.unref?.();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ ok: false, error: message });
      return;
    }

    next();
  };
}

const infoLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 40,
  message: 'Too many lookups from this device. Please wait a few minutes and try again.',
});
const downloadLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 20,
  message: 'Too many downloads from this device. Please wait a few minutes and try again.',
});

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of infoCache) {
    if (entry.expiresAt <= now) infoCache.delete(key);
  }
  while (infoCache.size > CACHE_LIMIT) {
    infoCache.delete(infoCache.keys().next().value);
  }
}

async function getMedia(url, { force = false } = {}) {
  pruneCache();
  const cached = infoCache.get(url);
  if (!force && cached && cached.expiresAt > Date.now()) {
    return cached.media;
  }

  const info = await extractInfo(url);
  const media = normaliseMedia(info, url);
  infoCache.set(url, { media, expiresAt: Date.now() + CACHE_TTL_MS });
  return media;
}

function parseBodyUrl(value) {
  try {
    return parseSupportedUrl(value);
  } catch (error) {
    error.status = 400;
    throw error;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: getEngineStatus(),
    downloads: getDownloadStats(),
    uptime: Math.round(process.uptime()),
  });
});

app.post(
  '/api/info',
  infoLimiter,
  asyncRoute(async (req, res) => {
    const { url } = parseBodyUrl(req.body?.url);
    const media = await getMedia(url);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, media: publicMedia(media) });
  }),
);

app.post(
  '/api/downloads',
  downloadLimiter,
  asyncRoute(async (req, res) => {
    const { url } = parseBodyUrl(req.body?.url);
    const type = req.body?.type === 'audio' ? 'audio' : 'video';
    const quality = Number(req.body?.quality);

    if (
      type === 'video' &&
      (!Number.isFinite(quality) || (!QUALITIES.includes(quality) && quality !== 0))
    ) {
      return res.status(400).json({ ok: false, error: 'Choose an available video quality.' });
    }

    const media = await getMedia(url);
    if (type === 'audio') {
      if (!media.audio.downloadable) {
        return res.status(422).json({ ok: false, error: 'No audio stream is available for this media.' });
      }
    } else {
      const chosen = media.qualities.find((item) => item.height === quality);
      if (!chosen?.downloadable) {
        return res.status(422).json({
          ok: false,
          error: 'That quality is not available. Fetch the link again to refresh it.',
        });
      }
    }

    const job = startDownload(media, { type, quality });
    res.status(202).json({ ok: true, job });
  }),
);

app.get(
  '/api/downloads/:id',
  asyncRoute(async (req, res) => {
    const record = getDownload(req.params.id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'This download job has expired.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, job: record.publicJob });
  }),
);

app.get(
  '/api/downloads/:id/file',
  asyncRoute(async (req, res) => {
    const record = getDownload(req.params.id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'This download has expired. Please prepare it again.' });
    }
    if (record.job.status !== 'ready') {
      return res.status(409).json({ ok: false, error: 'This download is not ready yet.' });
    }

    res.setHeader('Cache-Control', 'private, no-store');
    if (record.job.mime) res.setHeader('Content-Type', record.job.mime);

    res.download(record.job.filePath, record.job.filename, (error) => {
      if (error) {
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'Could not send the file. Please try again.' });
        }
        return;
      }
      consumeDownload(record.job.id);
    });
  }),
);

app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API endpoint not found.' });
});

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) {
    res.status(404).send('Not found');
    return;
  }
  res.status(404).json({ ok: false, error: 'Not found' });
});

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;

  const status = Number(error.status) || (error instanceof YtDlpError ? 422 : 500);
  if (status >= 500) {
    console.error('[server]', error);
  }
  const message =
    error instanceof YtDlpError || status < 500
      ? error.message
      : 'Something went wrong on the server. Please try again.';
  res.status(status).json({ ok: false, error: message });
});

function localAddresses() {
  const addresses = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
    }
  }
  return [...new Set(addresses)];
}

await cleanupStaleDownloads();
startDownloadJanitor();

const server = app.listen(PORT, HOST, () => {
  console.log('\n  ClipNest is ready');
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const address of localAddresses()) {
    console.log(`  Network: http://${address}:${PORT}`);
  }
  console.log('');
});

server.requestTimeout = 25 * 60_000;
server.headersTimeout = 30_000;

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
