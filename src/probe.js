import { spawn } from 'node:child_process';

const QUALITY_LEVELS = [1080, 720, 480, 360, 240, 144];
const PROBE_TIMEOUT_MS = 7_000;
const MAX_PROBES = 3;

function shortSide(format) {
  const width = Number(format.width);
  const height = Number(format.height);
  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    return Math.min(width, height);
  }
  return 0;
}

function hasStandardQuality(formats) {
  return formats.some((format) => {
    const side = shortSide(format);
    return QUALITY_LEVELS.some((quality) => Math.abs(side - quality) <= 8);
  });
}

function probe(url, headers) {
  const binary = process.env.FFPROBE_PATH || 'ffprobe';
  const args = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json'];

  const headerText = Object.entries(headers || {})
    .filter(([key, value]) => key && typeof value === 'string' && value)
    .map(([key, value]) => `${key}: ${value}\r\n`)
    .join('');
  if (headerText) args.push('-headers', headerText);

  args.push(url);

  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      resolve(null);
      return;
    }

    let output = '';
    let settled = false;
    let stderrBytes = 0;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, PROBE_TIMEOUT_MS);
    timer.unref?.();

    child.stdout.on('data', (chunk) => {
      output += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderrBytes += chunk.length;
      if (stderrBytes > 64 * 1024) child.kill('SIGKILL');
    });

    child.on('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(null);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(output);
        const stream = parsed?.streams?.[0];
        resolve(
          Number(stream?.width) > 0 && Number(stream?.height) > 0
            ? { width: Number(stream.width), height: Number(stream.height) }
            : null,
        );
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * Some extractors and direct-media fallbacks omit width/height from their
 * metadata. When there is no usable standard quality, ask ffprobe for the
 * dimensions so the UI can still present accurate quality choices.
 */
export async function probeMissingDimensions(info) {
  const formats = Array.isArray(info?.formats) ? info.formats : [];
  if (!formats.length || hasStandardQuality(formats)) return;

  const candidates = formats
    .filter(
      (format) =>
        typeof format?.url === 'string' &&
        /^https?:/i.test(format.url) &&
        !(Number(format.width) > 0) &&
        !(Number(format.height) > 0) &&
        format.vcodec !== 'none',
    )
    .slice(0, MAX_PROBES);

  if (!candidates.length) return;

  await Promise.allSettled(
    candidates.map(async (format) => {
      const dimensions = await probe(
        format.url,
        format.http_headers || info.http_headers || {},
      );
      if (dimensions) {
        format.width = dimensions.width;
        format.height = dimensions.height;
      }
    }),
  );
}
