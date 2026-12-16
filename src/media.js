import { parseSupportedUrl } from './platforms.js';

export const QUALITIES = [1080, 720, 480, 360, 240, 144];

const QUALITY_NAMES = {
  1080: 'Full HD',
  720: 'HD',
  480: 'SD',
  360: 'SD',
  240: 'Low',
  144: 'Data saver',
  0: 'Best available',
};

const PLAYABLE_VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v', 'mkv']);

function httpUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function numeric(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function shortSide(format) {
  const width = numeric(format.width);
  const height = numeric(format.height);
  if (width && height) return Math.min(width, height);
  return height || width;
}

export function qualityForFormat(format) {
  const side = shortSide(format);
  if (!side) return null;
  return QUALITIES.find((quality) => Math.abs(side - quality) <= 8) ?? null;
}

function hasVideo(format) {
  if (!format) return false;
  if (format.vcodec === 'none') return false;
  if (format.vcodec) return true;
  // A few extractors omit codec details. In that case a video container
  // extension is the most reliable signal that the stream has video.
  return PLAYABLE_VIDEO_EXTENSIONS.has(String(format.ext || '').toLowerCase());
}

function hasAudio(format) {
  if (!format) return false;
  if (format.acodec === 'none') return false;
  if (format.acodec) return true;
  // Some extractors (Snapchat, older Facebook posts) omit acodec entirely but
  // are progressive MP4s with audio. Explicit video-only streams normally have
  // acodec === 'none', which is handled above.
  if (!format.vcodec) {
    return PLAYABLE_VIDEO_EXTENSIONS.has(String(format.ext || '').toLowerCase());
  }
  return false;
}

function sizeOf(format) {
  if (!format) return null;
  return numeric(format.filesize) || numeric(format.filesize_approx) || null;
}

function resolutionOf(format) {
  if (!format) return null;
  const width = numeric(format.width);
  const height = numeric(format.height);
  if (!width || !height) return null;
  return `${width} × ${height}`;
}

function scoreVideoFormat(format) {
  const progressive = hasAudio(format);
  const ext = String(format.ext || '').toLowerCase();
  const protocol = String(format.protocol || '').toLowerCase();
  const directFile = !protocol.includes('m3u8') && !protocol.includes('dash');
  return (
    (progressive ? 1_000_000_000 : 0) +
    (ext === 'mp4' ? 100_000_000 : 0) +
    (directFile ? 10_000_000 : 0) +
    numeric(format.tbr) * 1_000 +
    numeric(format.height) * 10 +
    numeric(format.fps)
  );
}

function scoreAudioFormat(format) {
  const ext = String(format.ext || '').toLowerCase();
  const extPriority =
    ext === 'm4a' ? 4_000_000 : ext === 'mp3' ? 3_000_000 : ext === 'opus' ? 2_000_000 : 0;
  return extPriority + numeric(format.abr) * 1_000 + numeric(format.tbr) * 100;
}

function pickThumbnail(info) {
  const candidates = [info.thumbnail, ...(Array.isArray(info.thumbnails) ? info.thumbnails.map((item) => item?.url) : [])];
  for (const candidate of candidates) {
    const url = httpUrl(candidate);
    if (url) return url.replace(/^http:\/\//i, 'https://');
  }
  return null;
}

function selectAudioFormats(formats) {
  const audioOnly = formats
    .filter((format) => hasAudio(format) && !hasVideo(format) && httpUrl(format.url))
    .sort((a, b) => scoreAudioFormat(b) - scoreAudioFormat(a));

  const anyAudio = formats
    .filter((format) => hasAudio(format) && httpUrl(format.url))
    .sort((a, b) => scoreAudioFormat(b) - scoreAudioFormat(a));

  return {
    bestAudioOnly: audioOnly[0] ?? null,
    bestAudio: audioOnly[0] ?? anyAudio[0] ?? null,
    hasAudioOnly: audioOnly.length > 0,
  };
}

/**
 * Turn yt-dlp's verbose metadata into a small, predictable response for the UI.
 * Format IDs stay in private fields so the download endpoint can request the
 * exact same stream without guessing again.
 */
export function normaliseMedia(info, sourceUrl) {
  const parsed = parseSupportedUrl(sourceUrl);
  const formats = Array.isArray(info.formats) ? info.formats.filter(Boolean) : [];
  const { bestAudioOnly, bestAudio, hasAudioOnly } = selectAudioFormats(formats);

  const selectedByQuality = new Map();
  for (const quality of QUALITIES) {
    const candidates = formats
      .filter(
        (format) =>
          hasVideo(format) &&
          httpUrl(format.url) &&
          qualityForFormat(format) === quality &&
          PLAYABLE_VIDEO_EXTENSIONS.has(String(format.ext || '').toLowerCase()),
      )
      .sort((a, b) => scoreVideoFormat(b) - scoreVideoFormat(a));

    if (candidates.length) selectedByQuality.set(quality, candidates[0]);
  }

  const qualityEntries = QUALITIES.map((quality) => [quality, selectedByQuality.get(quality) ?? null]);

  // Some extractors expose extra streams whose resolution is between the
  // standard rows (for example TikTok's 576p H.264 backup). Offer the best one
  // as a "Source" row so users still have a broadly compatible option.
  const leftover = formats
    .filter(
      (format) =>
        hasVideo(format) &&
        httpUrl(format.url) &&
        qualityForFormat(format) == null &&
        PLAYABLE_VIDEO_EXTENSIONS.has(String(format.ext || '').toLowerCase()),
    )
    .sort((a, b) => scoreVideoFormat(b) - scoreVideoFormat(a))[0];

  if (leftover) {
    selectedByQuality.set(0, leftover);
    qualityEntries.push([0, leftover]);
  }

  const qualities = qualityEntries.map(([quality, format]) => {
    const isProgressive = Boolean(format && hasAudio(format));
    const ext = String(format?.ext || 'mp4').toLowerCase();
    const estimatedAudioSize = !isProgressive ? (sizeOf(bestAudio) ?? 0) : 0;
    const videoSize = sizeOf(format);
    const sizeBytes = videoSize ? videoSize + estimatedAudioSize : null;

    return {
      height: quality,
      label: quality ? `${quality}p` : 'Source',
      name: QUALITY_NAMES[quality],
      available: Boolean(format),
      directUrl: httpUrl(format?.url),
      ext: PLAYABLE_VIDEO_EXTENSIONS.has(ext) ? ext : 'mp4',
      fps: numeric(format?.fps) || null,
      hasAudio: isProgressive,
      resolution: resolutionOf(format),
      filesize: sizeBytes,
      formatNote: format?.format_note || null,
      downloadable: Boolean(format),
      _formatId: format?.format_id ?? null,
    };
  });

  const description =
    typeof info.description === 'string'
      ? info.description
      : typeof info.caption === 'string'
        ? info.caption
        : '';
  const duration = numeric(info.duration);
  const title = String(info.title || info.fulltitle || 'Untitled media').trim();

  const media = {
    sourceUrl: parsed.url,
    platform: parsed.platform,
    platformLabel: parsed.platformLabel,
    title,
    description: description.slice(0, 50_000),
    thumbnail: pickThumbnail(info),
    duration,
    uploader: String(info.uploader || info.channel || info.creator || '').trim(),
    uploadDate: info.upload_date || null,
    webpageUrl: httpUrl(info.webpage_url) || parsed.url,
    isLive: Boolean(info.is_live),
    qualities,
    audio: {
      available: hasAudioOnly,
      directUrl: httpUrl(bestAudioOnly?.url),
      ext: String(bestAudioOnly?.ext || 'mp3').toLowerCase(),
      bitrate: numeric(bestAudioOnly?.abr) || numeric(bestAudioOnly?.tbr) || null,
      filesize: sizeOf(bestAudioOnly),
      downloadable: Boolean(bestAudio),
      note: hasAudioOnly
        ? 'Original audio stream, no video.'
        : 'This source has no standalone audio stream. Audio can still be extracted when you download.',
    },
    _qualityFormats: Object.fromEntries(
      [...selectedByQuality.entries()].map(([quality, format]) => [quality, format.format_id]),
    ),
    _qualityUrls: info._direct
      ? Object.fromEntries(
          [...selectedByQuality.entries()].map(([quality, format]) => [quality, httpUrl(format.url)]),
        )
      : undefined,
    _direct: Boolean(info._direct),
    _pythonFallback: Boolean(info._pythonFallback),
    _directAudioUrl: httpUrl(info._directAudioUrl),
    _bestAudioFormatId: bestAudio?.format_id ?? null,
    _bestAudioOnlyFormatId: bestAudioOnly?.format_id ?? null,
  };

  return media;
}

/** Remove server-only fields before sending media to the browser. */
export function publicMedia(media) {
  return {
    ...media,
    qualities: media.qualities.map(({ _formatId, ...quality }) => quality),
    _qualityFormats: undefined,
    _qualityUrls: undefined,
    _direct: undefined,
    _pythonFallback: undefined,
    _directAudioUrl: undefined,
    _bestAudioFormatId: undefined,
    _bestAudioOnlyFormatId: undefined,
  };
}
