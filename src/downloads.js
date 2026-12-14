import { randomUUID } from 'node:crypto';
import { readdir, rm } from 'node:fs/promises';
import { DOWNLOAD_ROOT, prepareDownload, removeDownloadTemp } from './ytdlp.js';

const JOB_TTL_MS = 20 * 60_000;
const MAX_ACTIVE = Number(process.env.MAX_ACTIVE_DOWNLOADS) || 2;
const jobs = new Map();
let active = 0;

function safeFilename(title) {
  return String(title || 'clipnest')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || 'clipnest';
}

function filenameFor(media, type, quality, ext) {
  const base = safeFilename(media.title);
  const suffix = type === 'audio' ? 'audio' : quality ? `${quality}p` : 'source';
  return `${base} - ${suffix}.${ext}`;
}

function publicJob(job) {
  return {
    id: job.id,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    type: job.type,
    quality: job.quality,
    filename: job.filename || null,
    size: job.size || null,
    error: job.error || null,
    createdAt: job.createdAt,
    expiresAt: job.expiresAt || null,
  };
}

function scheduleCleanup(job, delay = JOB_TTL_MS) {
  const timer = setTimeout(() => {
    if (job.status === 'ready') {
      removeDownloadTemp(job.directory).catch(() => {});
    }
    jobs.delete(job.id);
  }, delay);
  timer.unref?.();
}

export async function cleanupStaleDownloads() {
  try {
    const entries = await readdir(DOWNLOAD_ROOT, { withFileTypes: true });
    await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && entry.name.startsWith('job-'))
        .map((entry) => rm(`${DOWNLOAD_ROOT}/${entry.name}`, { recursive: true, force: true })),
    );
  } catch {
    // Nothing to clean up on a fresh install.
  }
}

export function startDownload(media, { type, quality }) {
  if (active >= MAX_ACTIVE) {
    const error = new Error('Two downloads are already being prepared. Wait for one to finish.');
    error.status = 429;
    throw error;
  }

  const id = randomUUID();
  const job = {
    id,
    status: 'preparing',
    progress: 0,
    stage: 'starting',
    type,
    quality: type === 'audio' ? null : Number(quality),
    filename: null,
    size: null,
    error: null,
    directory: null,
    filePath: null,
    mediaTitle: media.title,
    createdAt: Date.now(),
    expiresAt: null,
  };

  jobs.set(id, job);
  active += 1;

  prepareDownload(media, { type, quality }, ({ percent, stage }) => {
    if (job.status !== 'preparing') return;
    job.progress = Math.max(0, Math.min(100, Math.round(percent)));
    job.stage = stage;
  })
    .then((result) => {
      job.status = 'ready';
      job.progress = 100;
      job.stage = 'ready';
      job.directory = result.directory;
      job.filePath = result.path;
      job.size = result.size;
      job.filename = filenameFor(media, type, quality, result.ext);
      job.mime = result.mime;
      job.expiresAt = Date.now() + JOB_TTL_MS;
      scheduleCleanup(job);
    })
    .catch((error) => {
      job.status = 'error';
      job.progress = 0;
      job.stage = 'failed';
      job.error = error.message || 'The download failed. Please try again.';
      job.expiresAt = Date.now() + 5 * 60_000;
      scheduleCleanup(job, 5 * 60_000);
    })
    .finally(() => {
      active = Math.max(0, active - 1);
    });

  return publicJob(job);
}

export function getDownload(id) {
  const job = jobs.get(id);
  if (!job) return null;
  return { job, publicJob: publicJob(job) };
}

/** Called after the file has been streamed to the browser. */
export function consumeDownload(id) {
  const job = jobs.get(id);
  if (!job) return;
  const timer = setTimeout(() => {
    removeDownloadTemp(job.directory).catch(() => {});
    jobs.delete(job.id);
  }, 60_000);
  timer.unref?.();
}

export function getDownloadStats() {
  return { active, total: jobs.size, maxActive: MAX_ACTIVE };
}

export function startDownloadJanitor() {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (job.expiresAt && job.expiresAt < now) {
        if (job.directory) removeDownloadTemp(job.directory).catch(() => {});
        jobs.delete(id);
      }
    }
  }, 60_000);
  timer.unref?.();
}
