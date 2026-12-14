const PLATFORMS = [
  {
    key: 'youtube',
    label: 'YouTube',
    hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  },
  {
    key: 'instagram',
    label: 'Instagram',
    hosts: ['instagram.com', 'instagr.am'],
  },
  {
    key: 'facebook',
    label: 'Facebook',
    hosts: ['facebook.com', 'fb.watch', 'fb.com'],
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    hosts: ['tiktok.com'],
  },
  {
    key: 'telegram',
    label: 'Telegram',
    hosts: ['t.me', 'telegram.me', 'telegram.dog'],
  },
  {
    key: 'pinterest',
    label: 'Pinterest',
    hosts: ['pinterest.com', 'pin.it'],
    hostPattern: /(^|\.)pinterest\.[a-z]{2,3}(\.[a-z]{2})?$/i,
  },
];

function isDomainOrSubdomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/**
 * Validate an untrusted URL and identify its platform.
 * Only public URLs from the supported platforms are accepted. This also
 * prevents the extractor from being pointed at local or internal services.
 */
export function parseSupportedUrl(value) {
  if (typeof value !== 'string') {
    throw new Error('Paste a video link to get started.');
  }

  let input = value.trim();
  if (!input) throw new Error('Paste a video link to get started.');
  if (input.length > 2048) throw new Error('That link is too long.');

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
    input = `https://${input}`;
  }

  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('That does not look like a valid link.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https links are supported.');
  }
  if (url.username || url.password) {
    throw new Error('Links with usernames or passwords are not supported.');
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  const platform = PLATFORMS.find(
    (item) =>
      item.hosts.some((host) => isDomainOrSubdomain(hostname, host)) ||
      (item.hostPattern && item.hostPattern.test(hostname)),
  );

  if (!platform) {
    throw new Error(
      'Use a link from YouTube, Instagram, Facebook, TikTok, Telegram, or Pinterest.',
    );
  }

  // Keep the normalised URL but drop fragments, which are never needed by
  // the extractor and can contain arbitrary client-side data.
  url.hash = '';
  return { url: url.toString(), platform: platform.key, platformLabel: platform.label };
}

export { PLATFORMS };
