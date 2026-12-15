const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function numeric(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function httpUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Snapchat pages are rendered by Next.js, but still expose schema.org JSON-LD. */
function readJsonLd(html) {
  const objects = [];
  const pattern = /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = pattern.exec(html))) {
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed)) objects.push(...parsed);
      else if (parsed) objects.push(parsed);
    } catch {
      // Some pages include unrelated or malformed blocks; ignore those.
    }
  }
  return objects;
}

function decodeHtml(value) {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function readMetaTags(html) {
  const tags = {};
  const tagPattern = /<meta\b[^>]*>/gi;
  const attributePattern = /([\w:-]+)\s*=\s*"([^"]*)"/g;
  for (const tag of html.match(tagPattern) || []) {
    const attributes = {};
    let match;
    while ((match = attributePattern.exec(tag))) {
      attributes[match[1].toLowerCase()] = decodeHtml(match[2]);
    }
    const key = (attributes.property || attributes.name || '').toLowerCase();
    if (key && attributes.content != null && !(key in tags)) tags[key] = attributes.content;
  }
  return tags;
}

function parseIsoDuration(value) {
  const match = /^P(?:([\d.]+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?)?$/i.exec(
    String(value || ''),
  );
  if (!match) return 0;
  const [, days, hours, minutes, seconds] = match;
  return (
    numeric(days) * 86_400 +
    numeric(hours) * 3_600 +
    numeric(minutes) * 60 +
    numeric(seconds)
  );
}

function snapchatIdFromUrl(value) {
  try {
    const url = new URL(value);
    const match = /\/spotlight\/([A-Za-z0-9_-]+)/.exec(url.pathname);
    return match ? match[1] : url.pathname.split('/').filter(Boolean).pop() || '';
  } catch {
    return '';
  }
}

/**
 * Snapchat Spotlight links resolve to an SEO page with schema.org VideoObject
 * metadata. Reading it directly avoids the interactive/mobile-only API.
 */
export async function extractSnapchat(url) {
  let response;
  try {
    response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(25_000),
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
  } catch (error) {
    throw new Error(`Snapchat could not be reached (${error.message}).`);
  }

  if (!response.ok) {
    throw new Error(`Snapchat returned HTTP ${response.status}. The link may be private or removed.`);
  }

  const html = await response.text();
  const objects = readJsonLd(html);
  const videoObject = objects.find((item) => item?.['@type'] === 'VideoObject');
  const postObject = objects.find((item) => item?.['@type'] === 'SocialMediaPosting');
  const meta = readMetaTags(html);

  const videoUrl = httpUrl(
    videoObject?.contentUrl || meta['og:video'] || meta['og:video:secure_url'],
  );
  if (!videoUrl) {
    throw new Error('Snapchat did not return a downloadable video for this link.');
  }

  const width = numeric(videoObject?.width) || numeric(meta['og:video:width']);
  const height = numeric(videoObject?.height) || numeric(meta['og:video:height']);
  const title =
    String(videoObject?.name || postObject?.headline || meta['og:title'] || 'Snapchat video')
      .replace(/\s*\|\s*[^|]*$/, '')
      .replace(/\s+on Snapchat$/i, '')
      .trim() || 'Snapchat video';
  const description = String(
    videoObject?.description || postObject?.description || meta['og:description'] || '',
  ).trim();
  const creator = videoObject?.creator || postObject?.author || {};
  const finalUrl = response.url || url;

  return {
    _type: 'video',
    _direct: true,
    id: snapchatIdFromUrl(finalUrl),
    title,
    description,
    thumbnail: httpUrl(videoObject?.thumbnailUrl || meta['og:image'] || creator.image),
    duration: parseIsoDuration(videoObject?.duration),
    uploader: String(creator.name || creator.alternateName || '').trim(),
    webpage_url: finalUrl,
    timestamp: videoObject?.uploadDate || null,
    formats: [
      {
        format_id: 'snapchat-direct',
        url: videoUrl,
        ext: 'mp4',
        protocol: 'https',
        vcodec: 'h264',
        acodec: 'aac',
        width,
        height,
        format_note: 'Snapchat',
      },
    ],
  };
}

function tiktokPageUrl(value) {
  try {
    const url = new URL(value);
    url.hash = '';
    return url.toString();
  } catch {
    return value;
  }
}

/**
 * TikTok's own API frequently answers datacenter IPs with a browser check.
 * tikwm.com mirrors the public post JSON, including unwatermarked MP4 links.
 * The returned object is shaped like yt-dlp's metadata so the rest of the app
 * does not need a special case.
 */
export async function extractTikTok(url) {
  const endpoint = new URL('https://www.tikwm.com/api/');
  endpoint.searchParams.set('url', tiktokPageUrl(url));
  endpoint.searchParams.set('hd', '1');

  let response;
  try {
    response = await fetch(endpoint, {
      signal: AbortSignal.timeout(25_000),
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json, text/plain, */*',
        Referer: 'https://www.tikwm.com/',
      },
    });
  } catch (error) {
    throw new Error(`TikTok could not be reached (${error.message}).`);
  }

  if (!response.ok) {
    throw new Error(`TikTok returned HTTP ${response.status}. Please try again.`);
  }

  const payload = await response.json().catch(() => null);
  if (!payload || payload.code !== 0 || !payload.data) {
    throw new Error(
      payload?.msg
        ? `TikTok could not read this link: ${payload.msg}`
        : 'TikTok could not read this link. Make sure the post is public.',
    );
  }

  const data = payload.data;
  const formats = [];
  const addFormat = (formatId, directUrl, size, note) => {
    const safeUrl = httpUrl(directUrl);
    if (!safeUrl) return;
    formats.push({
      format_id: formatId,
      url: safeUrl,
      ext: 'mp4',
      protocol: 'https',
      vcodec: 'h264',
      acodec: 'aac',
      filesize: numeric(size) || null,
      format_note: note,
      http_headers: { 'User-Agent': BROWSER_UA, Referer: 'https://www.tiktok.com/' },
    });
  };

  addFormat('tiktok-hd', data.hdplay, data.hd_size, 'HD, no watermark');
  addFormat('tiktok-sd', data.play, data.size, 'No watermark');
  addFormat('tiktok-watermark', data.wmplay, data.wm_size, 'Watermarked');

  if (!formats.length) {
    throw new Error('TikTok did not return a downloadable video for this post.');
  }

  const author = data.author || {};
  const title = String(data.title || '').trim() || 'TikTok video';

  return {
    _type: 'video',
    _direct: true,
    id: String(data.id || ''),
    title,
    description: typeof data.content_desc === 'string' ? data.content_desc : title,
    thumbnail: httpUrl(data.origin_cover || data.cover),
    duration: numeric(data.duration),
    uploader: String(author.unique_id || author.nickname || author.name || '').trim(),
    webpage_url: tiktokPageUrl(url),
    timestamp: numeric(data.create_time) || null,
    http_headers: { 'User-Agent': BROWSER_UA, Referer: 'https://www.tiktok.com/' },
    formats,
  };
}
