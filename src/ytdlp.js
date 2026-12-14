import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probeMissingDimensions } from './probe.js';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DOWNLOAD_ROOT = process.env.DOWNLOAD_DIR || join(tmpdir(), 'clipnest-downloads');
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

function metadataArgs(url) {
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

  if (process.env.YTDLP_COOKIES && existsSync(process.env.YTDLP_COOKIES)) {
    args.push('--cookies', process.env.YTDLP_COOKIES);
  }

  args.push(url);
  return args;
}

export async function extractInfo(url) {
  const { stdout, stderr } = await runYtDlp(metadataArgs(url));

  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new YtDlpError('The media engine returned an unreadable response. Please try again.', stderr);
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
      friendlyExtractorError(stderr, 'No downloadable media was found at this link.'),
      stderr,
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

/**
 * Download and (when needed) merge a stream into a temp file.
 * onProgress receives { percent, stage } updates from yt-dlp.
 */
export async function prepareDownload(media, { type, quality }, onProgress = () => {}) {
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

  return new Promise((resolve, reject) => {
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
}

export async function removeDownloadTemp(directory) {
  await rm(directory, { recursive: true, force: true });
}

export { DOWNLOAD_ROOT };
