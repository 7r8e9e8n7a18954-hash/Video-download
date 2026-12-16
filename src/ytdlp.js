import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSnapchat, extractTikTok } from './fallbacks.js';
import { parseSupportedUrl } from './platforms.js';
import { probeMissingDimensions } from './probe.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DOWNLOAD_ROOT = process.env.DOWNLOAD_DIR || join(tmpdir(), 'clipnest-downloads');
const PYTHON_FALLBACK = join(ROOT, 'scripts', 'youtube_fallback.py');
const MAX_METADATA_BYTES = 64 * 1024 * 1024;
const METADATA_TIMEOUT_MS = Number(process.env.METADATA_TIMEOUT_MS) || 60_000;
const DOWNLOAD_TIMEOUT_MS = Number(process.env.DOWNLOAD_TIMEOUT_MS) || 20 * 60_000;

let detectedBinary;

export class YtDlpError extends Error {
  constructor(message, details = '') {
    super(message);
    this.name = 'YtDlpError';
    this.details = details;
  }
}

function candidateBinaries() {
  const candidates = [];
  if (process.env.YTDLP_PATH) {
    candidates.push({ command: process.env.YTDLP_PATH, prefix: [] });
  }

  candidates.push(
    { command: join(ROOT, '.tools', 'yt-dlp'), prefix: [] },
    { command: join(homedir(), '.local', 'bin', 'yt-dlp'), prefix: [] },
    { command: '/usr/local/bin/yt-dlp', prefix: [] },
    { command: '/usr/bin/yt-dlp', prefix: [] },
    { command: 'yt-dlp', prefix: [] },
    { command: process.env.PYTHON || 'python3', prefix: ['-m', 'yt_dlp'] },
  );

  return candidates;
}

export function getYtDlp() {
  if (detectedBinary) return detectedBinary;

  for (const candidate of candidateBinaries()) {
    if (candidate.command.includes('/') && !existsSync(candidate.command)) {
      continue;
    }

    try {
      const version = execFileSync(candidate.command, [...candidate.prefix, '--version'], {
        encoding: 'utf8',
        timeout: 8_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();

      if (version) {
        detectedBinary = { ...candidate, version };
        return detectedBinary;
      }
    } catch {
      // Try the next installation location.
    }
  }

  throw new YtDlpError(
    'The media engine is not installed on this server. Run “npm run setup” and restart the app.',
  );
}

export function getEngineStatus() {
  try {
    const binary = getYtDlp();
    return { available: true, version: binary.version };
  } catch (error) {
    return { available: false, error: error.message };
  }
}

function friendlyExtractorError(stderr, fallback) {
  const text = String(stderr || '');

  if (/sign in to confirm|not a bot|cookies-from-browser|login required/i.test(text)) {
    return 'This platform is asking for a sign-in. Try again later or use a public link.';
  }
  if (/private video|this video is private/i.test(text)) {
    return 'This video is private, so it cannot be downloaded.';
  }
  if (/video unavailable|this video is unavailable|has been removed/i.test(text)) {
    return 'This video is unavailable or has been removed.';
  }
  if (/unsupported url|no suitable extractor/i.test(text)) {
    return 'That link is not supported. Paste a direct post or video link.';
  }
  if (/unexpected response from webpage request/i.test(text)) {
    return 'This platform blocked the request with a browser check. Please try again later or from another network.';
  }
  if (/empty media response|rate-limit for accessing posts|redirected to the login page/i.test(text)) {
    return 'This post is not available without signing in. Try a different public link.';
  }
  if (/requested format is not available/i.test(text)) {
    return 'That quality is no longer available. Fetch the link again to refresh its formats.';
  }
  if (/too many requests|rate.?limit|http error 429/i.test(text)) {
    return 'The platform is temporarily rate-limiting requests. Please wait a minute and try again.';
  }
  if (/timed out|timeout/i.test(text)) {
    return 'The platform took too long to respond. Please try again.';
  }
  if (/http error 404|not found/i.test(text)) {
    return 'That post could not be found. Check that the link is public and still online.';
  }
  if (/no video formats found|no formats found/i.test(text)) {
    return 'No downloadable video was found at this link.';
  }

  return fallback;
}

function runYtDlp(args, { timeoutMs = METADATA_TIMEOUT_MS, maxBytes = MAX_METADATA_BYTES } = {}) {
  const binary = getYtDlp();
  const allArgs = [...binary.prefix, '--ignore-config', ...args];

  return new Promise((resolve, reject) => {
    const child = spawn(binary.command, allArgs, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    const stdout = [];
    const stderr = [];
    let stdoutBytes = 0;
    let settled = false;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      if (!settled) {
        settled = true;
        reject(new YtDlpError('The platform took too long to respond. Please try again.'));
      }
    }, timeoutMs);
    timer.unref?.();

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };

    child.stdout.on('data', (chunk) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > maxBytes) {
        child.kill('SIGKILL');
        finish(
          reject,
          new YtDlpError('The media details were too large to process. Try a single video link.'),
        );
        return;
      }
      stdout.push(chunk);
    });

    child.stderr.on('data', (chunk) => {
      stderr.push(chunk);
      if (stderr.length > 200) stderr.shift();
    });

    child.on('error', (error) => {
      finish(
        reject,
        new YtDlpError('The media engine could not be started. Run “npm run setup”.', error.message),
      );
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      const stderrText = Buffer.concat(stderr).toString('utf8');
      if (code !== 0) {
        finish(
          reject,
          new YtDlpError(
            friendlyExtractorError(stderrText, 'Could not read this link. Make sure it is public.'),
            stderrText,
          ),
        );
        return;
      }

      finish(resolve, {
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: stderrText,
        signal,
      });
    });
  });
}

function metadataArgs(url, { playerClients } = {}) {
  const args = [
    '--dump-single-json',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--skip-download',
    '--socket-timeout',
    '20',
    '--retries',
    '3',
    '--extractor-retries',
    '3',
  ];

  if (playerClients) {
    args.push('--extractor-args', `youtube:player_client=${playerClients}`);
  }

  if (process.env.YTDLP_COOKIES && existsSync(process.env.YTDLP_COOKIES)) {
    args.push('--cookies', process.env.YTDLP_COOKIES);
  }

  args.push(url);
  return args;
}

function looksLikeBotCheck(error) {
  const text = `${error?.message || ''}\n${error?.details || ''}`;
  return /sign in to confirm|not a bot|bot check|cookies-from-browser|login required/i.test(text);
}

async function readYtDlpInfo(url) {
  const { stdout, stderr } = await runYtDlp(metadataArgs(url));

  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new YtDlpError('The media engine returned an unreadable response. Please try again.', stderr);
  }

  return { info, stderr };
}

async function readYouTubeInfo(url) {
  try {
    return (await readYtDlpInfo(url)).info;
  } catch (error) {
    if (!looksLikeBotCheck(error)) throw error;

    // YouTube serves different player clients to different networks. If the
    // default web client asks for a sign-in, try clients that often work
    // without cookies before giving up.
    for (const playerClients of ['android_vr,web_safari', 'tv,web_embedded']) {
      try {
        const { stdout, stderr } = await runYtDlp(metadataArgs(url, { playerClients }));
        try {
          return JSON.parse(stdout);
        } catch {
          throw new YtDlpError(
            'The media engine returned an unreadable response. Please try again.',
            stderr,
          );
        }
      } catch (retryError) {
        if (!looksLikeBotCheck(retryError)) throw retryError;
      }
    }

    throw error;
  }
}

function runPythonFallback(args, { timeoutMs = METADATA_TIMEOUT_MS, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const command = process.env.PYTHON || 'python3';
    const child = spawn(command, [PYTHON_FALLBACK, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    const stdout = [];
    const stderr = [];
    let stderrBuffer = '';
    let settled = false;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      if (!settled) {
        settled = true;
        reject(new YtDlpError('The YouTube fallback took too long. Please try again.'));
      }
    }, timeoutMs);
    timer.unref?.();

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };

    const handleStderrLine = (line) => {
      const progress = /^PROGRESS\s+(\d+)\s+(\w+)/.exec(line.trim());
      if (progress) {
        onProgress?.({ percent: Number(progress[1]), stage: progress[2] });
        return;
      }
      if (line.trim()) stderr.push(line);
      if (stderr.length > 200) stderr.shift();
    };

    child.stdout.on('data', (chunk) => stdout.push(chunk));

    child.stderr.on('data', (chunk) => {
      stderrBuffer += chunk.toString('utf8');
      const lines = stderrBuffer.split(/\r?\n/);
      stderrBuffer = lines.pop() || '';
      for (const line of lines) handleStderrLine(line);
      if (stderrBuffer.length > 100_000) stderrBuffer = stderrBuffer.slice(-100_000);
    });

    child.on('error', (error) => {
      finish(
        reject,
        new YtDlpError(
          'The YouTube fallback could not start. Run “npm run setup” and restart the app.',
          error.message,
        ),
      );
    });

    child.on('close', (code) => {
      if (settled) return;
      if (stderrBuffer) handleStderrLine(stderrBuffer);
      const stdoutText = Buffer.concat(stdout).toString('utf8').trim();
      let payload;
      try {
        payload = JSON.parse(stdoutText);
      } catch {
        finish(
          reject,
          new YtDlpError(
            'The YouTube fallback returned an unreadable response. Please try again.',
            stderr.join('\n'),
          ),
        );
        return;
      }

      if (!payload?.ok) {
        finish(
          reject,
          new YtDlpError(
            payload?.error || 'The YouTube fallback failed. Please try again.',
            payload?.details || stderr.join('\n'),
          ),
        );
        return;
      }

      if (code !== 0) {
        finish(
          reject,
          new YtDlpError('The YouTube fallback failed. Please try again.', stderr.join('\n')),
        );
        return;
      }

      finish(resolve, payload);
    });
  });
}

async function readPythonInfo(url) {
  const payload = await runPythonFallback(['--url', url, '--mode', 'info'], {
    timeoutMs: METADATA_TIMEOUT_MS,
  });
  return payload.info;
}

export async function extractInfo(url) {
  const { platform } = parseSupportedUrl(url);

  let info;
  if (platform === 'snapchat') {
    try {
      info = await extractSnapchat(url);
    } catch (error) {
      throw new YtDlpError(
        friendlyExtractorError(error.message, 'Snapchat could not read this link. Make sure it is public.'),
        error.message,
      );
    }
  } else if (platform === 'youtube') {
    try {
      info = await readYouTubeInfo(url);
    } catch (error) {
      // pytubefix uses different request signing and often succeeds when
      // yt-dlp is told to sign in. Keep the original error if both fail.
      try {
        info = await readPythonInfo(url);
      } catch {
        throw error;
      }
    }
  } else {
    try {
      info = (await readYtDlpInfo(url)).info;
    } catch (error) {
      if (platform !== 'tiktok') throw error;

      // TikTok's extractor is regularly challenged by browser checks. Fall
      // back to a public mirror so downloads still work from any network.
      try {
        info = await extractTikTok(url);
      } catch (fallbackError) {
        throw new YtDlpError(
          friendlyExtractorError(
            `${error.details || ''}\n${fallbackError.message}`,
            'TikTok could not read this link. Make sure the post is public and try again.',
          ),
          fallbackError.message,
        );
      }
    }
  }

  if (info?._type === 'playlist') {
    const entries = Array.isArray(info.entries) ? info.entries.filter(Boolean) : [];
    if (entries.length === 1) {
      info = entries[0];
    } else {
      throw new YtDlpError(
        'This link contains a playlist or several posts. Paste a link to one video or post.',
      );
    }
  }

  if (!info || (!info.formats && !info.url)) {
    throw new YtDlpError(
      friendlyExtractorError('', 'No downloadable media was found at this link.'),
      '',
    );
  }

  await probeMissingDimensions(info);
  return info;
}

function safeFormatId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]+$/.test(value) ? value : null;
}

function videoFormatSelector(media, quality) {
  const formatId = safeFormatId(media._qualityFormats?.[quality]);
  if (!formatId) {
    throw new YtDlpError('That quality is not available for this media.');
  }

  const selected = media.qualities.find((item) => item.height === Number(quality));
  if (!selected?.available) {
    throw new YtDlpError('That quality is not available for this media.');
  }

  if (selected.hasAudio) return formatId;

  const audioId =
    safeFormatId(media._bestAudioFormatId) || safeFormatId(media._bestAudioOnlyFormatId);
  if (audioId) {
    return `${formatId}+${audioId}/${formatId}/best`;
  }

  return `${formatId}+ba/${formatId}/best`;
}

function audioFormatSelector(media) {
  const audioId =
    safeFormatId(media._bestAudioOnlyFormatId) || safeFormatId(media._bestAudioFormatId);
  return audioId ? `${audioId}/ba/b` : 'ba/b';
}

function mimeForExtension(ext) {
  switch (ext) {
    case 'mp4':
    case 'm4v':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mkv':
      return 'video/x-matroska';
    case 'mov':
      return 'video/quicktime';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'ogg':
    case 'opus':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

function extensionForContentType(contentType, fallback = 'mp4') {
  const type = String(contentType || '').toLowerCase();
  if (type.includes('webm')) return 'webm';
  if (type.includes('quicktime')) return 'mov';
  if (type.includes('matroska')) return 'mkv';
  if (type.includes('mpeg') && type.includes('audio')) return 'mp3';
  if (type.includes('audio/mp4') || type.includes('m4a')) return 'm4a';
  if (type.includes('ogg') || type.includes('opus')) return 'ogg';
  if (type.includes('mp4') || type.includes('video/')) return 'mp4';
  return fallback;
}

async function downloadHttpFile(url, destination, { headers = {}, onProgress = () => {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  timer.unref?.();

  try {
    let response;
    try {
      response = await fetch(url, { headers, redirect: 'follow', signal: controller.signal });
    } catch (error) {
      throw new YtDlpError('Could not reach the media server. Please try again.', error.message);
    }

    if (!response.ok || !response.body) {
      throw new YtDlpError(
        `The media server refused the download (HTTP ${response.status}). Fetch the link again.`,
      );
    }

    const total = Number(response.headers.get('content-length')) || 0;
    const file = createWriteStream(destination);
    let received = 0;
    let lastPercent = -1;

    try {
      for await (const chunk of response.body) {
        if (!file.write(chunk)) await once(file, 'drain');
        received += chunk.length;
        if (total) {
          const percent = Math.min(94, Math.round((received / total) * 94));
          if (percent !== lastPercent) {
            lastPercent = percent;
            onProgress({ percent, stage: 'downloading' });
          }
        } else {
          onProgress({ percent: 0, stage: 'downloading' });
        }
      }
      file.end();
      await once(file, 'finish');
    } catch (error) {
      file.destroy();
      throw error;
    }

    return {
      ext: extensionForContentType(response.headers.get('content-type')),
      size: received,
    };
  } finally {
    clearTimeout(timer);
  }
}

function transcodeToMp3(input, output) {
  return new Promise((resolve, reject) => {
    const binary = process.env.FFMPEG_PATH || 'ffmpeg';
    let child;
    try {
      child = spawn(
        binary,
        ['-y', '-i', input, '-vn', '-acodec', 'libmp3lame', '-q:a', '0', output],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
    } catch (error) {
      reject(
        new YtDlpError('Audio conversion is unavailable on this server. Please try a video download.', error.message),
      );
      return;
    }

    const stderr = [];
    let settled = false;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      if (!settled) {
        settled = true;
        reject(new YtDlpError('Audio conversion took too long. Please try again.'));
      }
    }, DOWNLOAD_TIMEOUT_MS);
    timer.unref?.();

    child.stderr.on('data', (chunk) => {
      stderr.push(chunk);
      if (stderr.length > 100) stderr.shift();
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new YtDlpError('Audio conversion is unavailable on this server. Please try a video download.', error.message),
      );
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(
          new YtDlpError(
            'Could not convert this audio to MP3. Please try a video download instead.',
            Buffer.concat(stderr).toString('utf8'),
          ),
        );
      }
    });
  });
}

async function prepareDirectDownload(media, { type, quality }, onProgress) {
  await mkdir(DOWNLOAD_ROOT, { recursive: true });
  const tempDir = await mkdtemp(join(DOWNLOAD_ROOT, 'job-'));

  try {
    const urls = media._qualityUrls && typeof media._qualityUrls === 'object' ? media._qualityUrls : {};
    const entries = Object.entries(urls)
      .map(([key, value]) => [Number(key), value])
      .filter(([, value]) => typeof value === 'string' && /^https?:/i.test(value))
      .sort((a, b) => b[0] - a[0]);

    let sourceUrl = null;
    if (type === 'audio') {
      sourceUrl = entries[0]?.[1] || null;
    } else {
      sourceUrl = urls[Number(quality)] || null;
    }

    if (!sourceUrl) {
      throw new YtDlpError('That quality is not available for this media. Fetch the link again.');
    }

    if (type === 'video') {
      const target = join(tempDir, 'media.mp4');
      await downloadHttpFile(sourceUrl, target, { onProgress });
      const info = await stat(target);
      onProgress({ percent: 100, stage: 'done' });
      return {
        path: target,
        directory: tempDir,
        ext: 'mp4',
        mime: 'video/mp4',
        size: info.size,
      };
    }

    const source = join(tempDir, 'source-media');
    await downloadHttpFile(sourceUrl, source, {
      onProgress: ({ percent }) =>
        onProgress({ percent: Math.min(80, Math.round((Number(percent) || 0) * 0.85)), stage: 'downloading' }),
    });
    onProgress({ percent: 85, stage: 'processing' });
    const target = join(tempDir, 'media.mp3');
    await transcodeToMp3(source, target);
    await rm(source, { force: true }).catch(() => {});
    const info = await stat(target);
    onProgress({ percent: 100, stage: 'done' });
    return {
      path: target,
      directory: tempDir,
      ext: 'mp3',
      mime: 'audio/mpeg',
      size: info.size,
    };
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw error instanceof YtDlpError
      ? error
      : new YtDlpError('The download failed. Please try again.', error.message);
  }
}

function pythonQuality(media, quality) {
  const exact = Number(quality) || 0;
  if (exact > 0) return exact;

  // Quality 0 means the "Source" row. Use its real short side so a 4K source
  // still downloads at 2160p instead of falling back to 720p.
  const sourceRow = (media.qualities || []).find(
    (row) => Number(row.height) === 0 && typeof row.resolution === 'string',
  );
  const match = /(\d+)\s*[×x]\s*(\d+)/.exec(sourceRow?.resolution || '');
  if (!match) return 0;
  return Math.min(Number(match[1]), Number(match[2])) || 0;
}

async function preparePythonDownload(media, { type, quality }, onProgress) {
  await mkdir(DOWNLOAD_ROOT, { recursive: true });
  const tempDir = await mkdtemp(join(DOWNLOAD_ROOT, 'job-'));

  const args = [
    '--url',
    media.sourceUrl,
    '--mode',
    type === 'audio' ? 'audio' : 'video',
    '--output-dir',
    tempDir,
  ];
  if (type !== 'audio') args.push('--quality', String(pythonQuality(media, quality)));

  try {
    const result = await runPythonFallback(args, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      onProgress,
    });
    return {
      path: result.path,
      directory: tempDir,
      ext: result.ext,
      mime: result.mime,
      size: result.size,
    };
  } catch (error) {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw error instanceof YtDlpError
      ? error
      : new YtDlpError('The YouTube download failed. Please try again.', error.message);
  }
}

/**
 * Download and (when needed) merge a stream into a temp file.
 * onProgress receives { percent, stage } updates from yt-dlp.
 */
export async function prepareDownload(media, { type, quality }, onProgress = () => {}) {
  if (media._pythonFallback) {
    return preparePythonDownload(media, { type, quality }, onProgress);
  }

  if (media._direct) {
    return prepareDirectDownload(media, { type, quality }, onProgress);
  }

  const binary = getYtDlp();
  await mkdir(DOWNLOAD_ROOT, { recursive: true });
  const tempDir = await mkdtemp(join(DOWNLOAD_ROOT, 'job-'));

  const args = [
    '--no-playlist',
    '--no-warnings',
    '--newline',
    '--no-colors',
    '--progress',
    '--socket-timeout',
    '30',
    '--retries',
    '5',
    '--fragment-retries',
    '10',
    '--concurrent-fragments',
    '4',
    '--output',
    join(tempDir, 'media.%(ext)s'),
  ];

  if (type === 'audio') {
    args.push(
      '--format',
      audioFormatSelector(media),
      '--extract-audio',
      '--audio-format',
      'mp3',
      '--audio-quality',
      '0',
    );
  } else {
    args.push('--format', videoFormatSelector(media, quality), '--merge-output-format', 'mp4');
  }

  if (process.env.YTDLP_COOKIES && existsSync(process.env.YTDLP_COOKIES)) {
    args.push('--cookies', process.env.YTDLP_COOKIES);
  }

  args.push(media.sourceUrl);

  const job = new Promise((resolve, reject) => {
    const child = spawn(binary.command, [...binary.prefix, '--ignore-config', ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });

    const stderr = [];
    let lineBuffer = '';
    let settled = false;
    let highestProgress = 0;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      if (!settled) {
        settled = true;
        reject(new YtDlpError('The download took too long. Try a lower quality.'));
      }
    }, DOWNLOAD_TIMEOUT_MS);
    timer.unref?.();

    const finish = async (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (error) {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        reject(error);
        return;
      }

      try {
        const files = (await readdir(tempDir)).filter(
          (name) => name.startsWith('media.') && !name.endsWith('.part') && !name.endsWith('.ytdl'),
        );
        if (!files.length) {
          throw new YtDlpError('The download finished without a media file. Please try again.');
        }

        const filePath = join(tempDir, files[0]);
        const info = await stat(filePath);
        const ext = filePath.split('.').pop().toLowerCase();
        onProgress({ percent: 100, stage: 'done' });
        resolve({
          path: filePath,
          directory: tempDir,
          ext,
          mime: mimeForExtension(ext),
          size: info.size,
        });
      } catch (fileError) {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
        reject(
          fileError instanceof YtDlpError
            ? fileError
            : new YtDlpError('Could not finalise the download. Please try again.', fileError.message),
        );
      }
    };

    const handleLine = (line) => {
      const progressMatch = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
      if (progressMatch) {
        const percent = Math.min(94, Math.max(0, Number(progressMatch[1]) * 0.94));
        if (percent >= highestProgress) {
          highestProgress = percent;
          onProgress({ percent: Math.round(percent), stage: 'downloading' });
        }
        return;
      }

      if (/\[(Merger|ExtractAudio|VideoConvertor|FixupM3u8|FixupM4a)\]/i.test(line)) {
        onProgress({ percent: 97, stage: 'processing' });
      }
    };

    child.stdout.on('data', (chunk) => {
      lineBuffer += chunk.toString('utf8');
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop() || '';
      for (const line of lines) handleLine(line);
    });

    child.stderr.on('data', (chunk) => {
      stderr.push(chunk);
      if (stderr.length > 200) stderr.shift();
    });

    child.on('error', (error) => {
      finish(new YtDlpError('The media engine could not be started. Run “npm run setup”.', error.message));
    });

    child.on('close', (code) => {
      if (lineBuffer) handleLine(lineBuffer);
      if (code !== 0) {
        const stderrText = Buffer.concat(stderr).toString('utf8');
        finish(
          new YtDlpError(
            friendlyExtractorError(stderrText, 'The download failed. Please try again.'),
            stderrText,
          ),
        );
        return;
      }
      finish();
    });
  });

  try {
    return await job;
  } catch (error) {
    if (media.platform !== 'youtube') throw error;

    // Metadata may come from yt-dlp while YouTube still blocks the media CDN.
    // Re-extract through pytubefix and download the same quality there.
    onProgress({ percent: 0, stage: 'starting' });
    return preparePythonDownload(media, { type, quality }, onProgress);
  }
}

export async function removeDownloadTemp(directory) {
  await rm(directory, { recursive: true, force: true });
}

export { DOWNLOAD_ROOT };
