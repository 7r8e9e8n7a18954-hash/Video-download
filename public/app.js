const PLATFORM_ICONS = {
  youtube:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.6" y="5.2" width="18.8" height="13.6" rx="4.2" fill="currentColor" opacity=".18"/><path d="m10 9 5.2 3-5.2 3V9Z" fill="currentColor"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.6" y="3.6" width="16.8" height="16.8" rx="5" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8"/><circle cx="17.2" cy="6.9" r="1.15" fill="currentColor"/></svg>',
  facebook:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.8 21v-8h2.8l.4-3.2h-3.2V7.9c0-.9.3-1.6 1.7-1.6h1.7V3.5c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.4v2h-2.9V13h2.9v8h3.6Z" fill="currentColor"/></svg>',
  tiktok:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.2 3.5c.4 2 1.7 3.3 3.8 3.5v3c-1.5 0-2.8-.4-3.9-1.2v5.6a5.2 5.2 0 1 1-4.5-5.2v3.1a2.2 2.2 0 1 0 1.5 2.1V3.5h3.1Z" fill="currentColor"/></svg>',
  snapchat:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.3c-2.9 0-5 2.2-5 5.1 0 .8.1 1.6.3 2.3-.4.2-.8.3-1.1.1-.5-.2-.9.1-.9.6 0 .6.5 1.1 1.4 1.5-.2.4-.6.8-1.2 1-.5.1-.6.5-.3.9.4.6 1.4 1 2.2 1.1.2.4.4.8.8.9.5.2 1.3-.2 2-.2.4 0 .7.4 1 .8.4.5.8.9 1.5.9s1.1-.4 1.5-.9c.3-.4.6-.8 1-.8.7 0 1.5.4 2 .2.4-.1.6-.5.8-.9.8-.1 1.8-.5 2.2-1.1.3-.4.2-.8-.3-.9-.6-.2-1-.6-1.2-1 .9-.4 1.4-.9 1.4-1.5 0-.5-.4-.8-.9-.6-.3.2-.7.1-1.1-.1.2-.7.3-1.5.3-2.3 0-2.9-2.1-5.1-5-5.1Z" fill="currentColor"/><circle cx="10" cy="8.5" r=".9" fill="#121720"/><circle cx="14" cy="8.5" r=".9" fill="#121720"/><path d="M10.4 11.2c.5.4 1 .6 1.6.6s1.1-.2 1.6-.6" stroke="#121720" stroke-width=".9" stroke-linecap="round"/></svg>',
  pinterest:
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12.2 3.5a8.6 8.6 0 0 0-3.1 16.6c-.1-1-.1-2.5.2-3.6l1-4.2s-.3-.5-.3-1.3c0-1.2.7-2.1 1.6-2.1.8 0 1.1.6 1.1 1.3 0 .8-.5 2-.8 3.1-.2 1 .5 1.7 1.4 1.7 1.7 0 3-1.8 3-4.4 0-2.3-1.6-3.9-4-3.9-2.7 0-4.3 2-4.3 4.1 0 .8.3 1.7.7 2.2.1.1.1.2.1.3l-.3 1.1c0 .2-.2.2-.4.1-1.1-.5-1.8-2.2-1.8-3.5 0-2.9 2.1-5.6 6.1-5.6 3.2 0 5.7 2.3 5.7 5.4 0 3.2-2 5.8-4.8 5.8-1 0-1.9-.5-2.2-1.1l-.6 2.3c-.2.8-.8 1.9-1.2 2.5a8.6 8.6 0 1 0 3.9-16.4Z" fill="currentColor"/></svg>',
};

const PLATFORM_META = [
  { key: 'youtube', label: 'YouTube' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'snapchat', label: 'Snapchat' },
  { key: 'pinterest', label: 'Pinterest' },
];

const LINK_ICON =
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.4 13.6a3.7 3.7 0 0 0 5.2 0l2.7-2.7a3.7 3.7 0 0 0-5.2-5.2l-1.5 1.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M13.6 10.4a3.7 3.7 0 0 0-5.2 0l-2.7 2.7a3.7 3.7 0 0 0 5.2 5.2l1.5-1.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const DOWNLOAD_ICON =
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6.8 12.2 3.2 3.2 7.2-7.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ALERT_ICON =
  '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.8v5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.2" r="1" fill="currentColor"/></svg>';

const $ = (id) => document.getElementById(id);
const els = {
  form: $('lookup-form'),
  input: $('lookup-input'),
  paste: $('paste-button'),
  fetch: $('fetch-button'),
  fetchLabel: document.querySelector('.fetch-button-label'),
  inputPlatform: $('input-platform'),
  platformStrip: $('platform-strip'),
  status: $('status-region'),
  loading: $('loading-card'),
  error: $('error-card'),
  errorMessage: $('error-message'),
  errorRetry: $('error-retry'),
  result: $('result'),
  mediaThumb: $('media-thumb'),
  thumbnail: $('media-thumbnail'),
  sourcePill: $('source-pill'),
  durationPill: $('duration-pill'),
  uploader: $('uploader-text'),
  sourceLink: $('source-link'),
  title: $('title-text'),
  description: $('description-text'),
  copyTitle: $('copy-title'),
  copyDescription: $('copy-description'),
  descriptionToggle: $('description-toggle'),
  qualityList: $('quality-list'),
  qualityCount: $('quality-count'),
  audioMeta: $('audio-meta'),
  audioNote: $('audio-note'),
  audioDirect: $('audio-direct'),
  audioDownload: $('audio-download'),
  tray: $('download-tray'),
  trayTitle: $('tray-title'),
  trayStatus: $('tray-status'),
  trayIcon: $('tray-status-icon'),
  trayProgress: $('tray-progress'),
  traySave: $('tray-save'),
  trayClose: $('tray-close'),
  dialog: $('direct-dialog'),
  dialogKicker: $('direct-kicker'),
  dialogTitle: $('direct-title'),
  dialogNote: $('direct-note'),
  dialogUrl: $('direct-url'),
  dialogCopy: $('direct-copy'),
  dialogOpen: $('direct-open'),
  dialogWarning: $('direct-warning'),
  dialogClose: $('direct-close'),
  toast: $('toast'),
  engineStatus: $('engine-status'),
};

const state = {
  media: null,
  directUrl: '',
  directLabel: '',
  downloading: false,
  jobToken: 0,
  fetchController: null,
  toastTimer: null,
  trayTimer: null,
  descriptionExpanded: false,
};

function platformIcon(key) {
  return PLATFORM_ICONS[key] || LINK_ICON;
}

function detectPlatform(value) {
  if (!value) return null;
  let input = value.trim();
  if (!input) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) input = `https://${input}`;

  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const isHost = (domain) => host === domain || host.endsWith(`.${domain}`);

  if (isHost('youtube.com') || isHost('youtu.be') || isHost('youtube-nocookie.com')) return 'youtube';
  if (isHost('instagram.com') || isHost('instagr.am')) return 'instagram';
  if (isHost('facebook.com') || isHost('fb.watch') || isHost('fb.com')) return 'facebook';
  if (isHost('tiktok.com')) return 'tiktok';
  if (isHost('snapchat.com')) return 'snapchat';
  if (isHost('pinterest.com') || isHost('pin.it') || /(^|\.)pinterest\.[a-z]{2,3}(\.[a-z]{2})?$/i.test(host)) {
    return 'pinterest';
  }
  return null;
}

function updateInputPlatform() {
  const platform = detectPlatform(els.input.value);
  if (platform) {
    els.inputPlatform.innerHTML = platformIcon(platform);
    els.inputPlatform.dataset.platform = platform;
    els.inputPlatform.classList.add('is-detected');
    els.inputPlatform.setAttribute('title', PLATFORM_META.find((item) => item.key === platform)?.label || '');
  } else {
    els.inputPlatform.innerHTML = LINK_ICON;
    delete els.inputPlatform.dataset.platform;
    els.inputPlatform.classList.remove('is-detected');
    els.inputPlatform.removeAttribute('title');
  }
}

function renderPlatformStrip() {
  const fragment = document.createDocumentFragment();
  for (const platform of PLATFORM_META) {
    const chip = document.createElement('span');
    chip.className = 'platform-chip';
    chip.dataset.platform = platform.key;

    const iconWrap = document.createElement('span');
    iconWrap.className = 'platform-color';
    iconWrap.innerHTML = platformIcon(platform.key);

    const label = document.createElement('span');
    label.textContent = platform.label;

    chip.append(iconWrap, label);
    fragment.append(chip);
  }
  els.platformStrip.append(fragment);
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (!total) return '';
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function makeButton(className, icon, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.innerHTML = icon;
  const span = document.createElement('span');
  span.textContent = label;
  button.append(span);
  return button;
}

function stopLoading() {
  els.fetch.disabled = false;
  els.fetch.classList.remove('is-loading');
  els.fetchLabel.textContent = 'Fetch media';
}

function setLoading() {
  els.status.hidden = false;
  els.loading.hidden = false;
  els.error.hidden = true;
  els.result.hidden = true;
  els.fetch.disabled = true;
  els.fetch.classList.add('is-loading');
  els.fetchLabel.textContent = 'Fetching…';
}

function showError(message) {
  stopLoading();
  els.status.hidden = false;
  els.loading.hidden = true;
  els.error.hidden = false;
  els.errorMessage.textContent = message || 'Please check the link and try again.';
  els.result.hidden = true;
  requestAnimationFrame(() => {
    els.status.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  state.toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2400);
}

function fallbackCopy(text) {
  const proxy = document.createElement('textarea');
  proxy.className = 'clipboard-proxy';
  proxy.value = text;
  proxy.setAttribute('readonly', '');
  document.body.append(proxy);
  proxy.select();
  proxy.setSelectionRange(0, proxy.value.length);
  const copied = document.execCommand('copy');
  proxy.remove();
  if (!copied) throw new Error('copy failed');
}

async function copyText(text, message, button) {
  if (!text) {
    showToast('Nothing to copy here.');
    return;
  }

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      fallbackCopy(text);
    }
    showToast(message || 'Copied to clipboard');
    if (button) {
      button.classList.add('is-copied');
      setTimeout(() => button.classList.remove('is-copied'), 1400);
    }
  } catch {
    try {
      fallbackCopy(text);
      showToast(message || 'Copied to clipboard');
    } catch {
      showToast('Could not copy automatically. Select the text and copy it manually.');
    }
  }
}

function resetDescription() {
  state.descriptionExpanded = false;
  els.description.classList.remove('is-expanded');
  els.descriptionToggle.textContent = 'Show more';
  els.descriptionToggle.hidden = true;
}

function renderDescription(description) {
  resetDescription();
  const hasDescription = Boolean(description && description.trim());
  els.description.textContent = hasDescription ? description : 'No description provided.';
  els.description.classList.toggle('is-empty', !hasDescription);
  els.copyDescription.disabled = !hasDescription;

  requestAnimationFrame(() => {
    const needsToggle =
      els.description.textContent.length > 320 ||
      els.description.scrollHeight > els.description.clientHeight + 3;
    els.descriptionToggle.hidden = !needsToggle;
  });
}

function renderMedia(media) {
  state.media = media;

  if (media.thumbnail) {
    els.mediaThumb.classList.remove('is-fallback');
    els.thumbnail.alt = `Thumbnail for ${media.title}`;
    els.thumbnail.src = media.thumbnail;
  } else {
    els.mediaThumb.classList.add('is-fallback');
    els.thumbnail.removeAttribute('src');
    els.thumbnail.alt = '';
  }

  els.sourcePill.dataset.platform = media.platform;
  els.sourcePill.innerHTML = `${platformIcon(media.platform)}<span></span>`;
  els.sourcePill.querySelector('span').textContent = media.platformLabel;

  const duration = formatDuration(media.duration);
  if (media.isLive) {
    els.durationPill.textContent = 'LIVE';
    els.durationPill.hidden = false;
  } else if (duration) {
    els.durationPill.textContent = duration;
    els.durationPill.hidden = false;
  } else {
    els.durationPill.hidden = true;
  }

  els.uploader.textContent = media.uploader || `${media.platformLabel} public media`;
  els.sourceLink.href = media.webpageUrl;
  els.title.textContent = media.title;
  renderDescription(media.description);
  renderQualities(media);
  renderAudio(media);

  els.status.hidden = true;
  els.error.hidden = true;
  els.loading.hidden = true;
  els.result.hidden = false;
  stopLoading();

  requestAnimationFrame(() => {
    els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function renderQualities(media) {
  els.qualityList.replaceChildren();
  let availableCount = 0;

  for (const quality of media.qualities) {
    const row = document.createElement('div');
    row.className = `quality-row${quality.available ? '' : ' is-unavailable'}`;
    if (!quality.available) row.setAttribute('aria-disabled', 'true');

    const ident = document.createElement('div');
    ident.className = 'quality-ident';

    const badge = document.createElement('span');
    badge.className = 'quality-badge';
    badge.textContent = quality.label;

    const text = document.createElement('span');
    const name = document.createElement('span');
    name.className = 'quality-name';
    name.textContent = quality.name;

    const sub = document.createElement('span');
    sub.className = 'quality-sub';
    if (quality.available) {
      const parts = [];
      if (quality.resolution) parts.push(quality.resolution);
      parts.push(quality.ext.toUpperCase());
      if (quality.fps) parts.push(`${quality.fps} fps`);
      sub.textContent = parts.join(' · ');
    } else {
      sub.textContent = 'Not available in this source';
    }

    text.append(name, sub);
    ident.append(badge, text);
    row.append(ident);

    const file = document.createElement('div');
    file.className = 'quality-file';
    if (quality.available) {
      availableCount += 1;
      const badges = document.createElement('div');
      badges.className = 'quality-badges';

      const audioBadge = document.createElement('span');
      audioBadge.className = `mini-badge${quality.hasAudio ? ' mini-badge--audio' : ''}`;
      audioBadge.textContent = quality.hasAudio ? 'Video + audio' : 'Video only';
      badges.append(audioBadge);

      const size = document.createElement('span');
      size.className = 'quality-size';
      const formattedSize = formatBytes(quality.filesize);
      size.textContent = formattedSize ? `~${formattedSize}${quality.hasAudio ? '' : ' + audio'}` : 'Size varies';

      file.append(badges, size);
    } else {
      const unavailable = document.createElement('span');
      unavailable.className = 'quality-size';
      unavailable.textContent = '—';
      file.append(unavailable);
    }
    row.append(file);

    const actions = document.createElement('div');
    actions.className = 'quality-actions';

    if (quality.available) {
      const directButton = makeButton('button button--ghost', LINK_ICON, 'Direct URL');
      directButton.setAttribute('aria-label', `Show direct URL for ${quality.label}`);
      directButton.addEventListener('click', () => openDirectDialog(quality));

      const downloadButton = makeButton('button button--solid', DOWNLOAD_ICON, 'Download');
      downloadButton.setAttribute('aria-label', `Download ${quality.label} video`);
      downloadButton.addEventListener('click', () => queueDownload('video', quality.height));

      actions.append(directButton, downloadButton);
    } else {
      const unavailable = document.createElement('span');
      unavailable.className = 'unavailable-label';
      unavailable.textContent = 'Not offered';
      actions.append(unavailable);
    }

    row.append(actions);
    els.qualityList.append(row);
  }

  els.qualityCount.textContent = `${availableCount} of ${media.qualities.length} available`;

  if (!availableCount) {
    const empty = document.createElement('p');
    empty.className = 'empty-quality';
    empty.textContent = 'No video quality could be prepared. Try fetching the link again or use the audio option.';
    els.qualityList.append(empty);
  }
}

function renderAudio(media) {
  const audio = media.audio;
  const parts = [];

  if (audio.available) {
    parts.push(audio.ext ? audio.ext.toUpperCase() : 'AUDIO');
    if (audio.bitrate) parts.push(`${Math.round(audio.bitrate)} kbps`);
    const size = formatBytes(audio.filesize);
    if (size) parts.push(`~${size}`);
  } else if (audio.downloadable) {
    parts.push('Audio can be extracted as MP3');
  } else {
    parts.push('No audio stream found');
  }

  els.audioMeta.textContent = parts.join(' · ');
  els.audioNote.textContent = audio.note || '';
  els.audioDirect.disabled = !audio.directUrl;
  els.audioDownload.disabled = !audio.downloadable;
  els.audioDirect.title = audio.directUrl ? 'Show the raw audio stream URL' : 'No standalone audio stream for this source';
  els.audioDownload.title = audio.downloadable ? 'Download this audio as an MP3' : 'No audio is available';
}

function openDirectDialog(quality) {
  state.directUrl = quality.directUrl;
  state.directLabel = `${quality.label} video`;

  els.dialogKicker.textContent = 'Direct video stream';
  els.dialogTitle.textContent = `${quality.label} direct URL`;
  els.dialogNote.textContent =
    'This is the raw stream link from the platform. Paste it anywhere that accepts a media URL.';
  els.dialogWarning.textContent = quality.hasAudio
    ? 'This link already contains audio. It can expire after a few hours, so use it soon.'
    : 'Heads up: this quality is a video-only stream. The Download button merges audio into a playable file automatically.';
  els.dialogUrl.value = quality.directUrl;
  els.dialogOpen.href = quality.directUrl;

  if (typeof els.dialog.showModal === 'function') {
    els.dialog.showModal();
  } else {
    els.dialog.setAttribute('open', '');
  }

  setTimeout(() => {
    els.dialogUrl.focus();
    els.dialogUrl.select();
  }, 60);
}

function openAudioDialog() {
  if (!state.media?.audio?.directUrl) return;
  state.directUrl = state.media.audio.directUrl;
  state.directLabel = 'Audio';

  els.dialogKicker.textContent = 'Direct audio stream';
  els.dialogTitle.textContent = 'Audio direct URL';
  els.dialogNote.textContent =
    'This is the original audio-only stream. Use the download button if you need an MP3.';
  els.dialogWarning.textContent =
    'Direct stream links are temporary and may expire after a few hours.';
  els.dialogUrl.value = state.directUrl;
  els.dialogOpen.href = state.directUrl;

  if (typeof els.dialog.showModal === 'function') {
    els.dialog.showModal();
  } else {
    els.dialog.setAttribute('open', '');
  }

  setTimeout(() => {
    els.dialogUrl.focus();
    els.dialogUrl.select();
  }, 60);
}

function closeDirectDialog() {
  if (typeof els.dialog.close === 'function') {
    els.dialog.close();
  } else {
    els.dialog.removeAttribute('open');
  }
}

function trayStageText(job, label) {
  if (job.status === 'error') return job.error || 'Something went wrong.';
  if (job.status === 'ready') return 'Saved to your device.';

  if (job.stage === 'processing') {
    return job.type === 'audio' ? 'Converting the audio to MP3…' : 'Merging video and audio…';
  }
  if (job.stage === 'downloading') {
    return job.progress > 0
      ? `Downloading streams · ${job.progress}%`
      : 'Downloading streams from the platform…';
  }
  return `Contacting the platform · ${label}`;
}

function setTrayIcon(kind) {
  const icons = {
    spinner: '<span class="mini-spinner"></span>',
    check: CHECK_ICON,
    error: ALERT_ICON,
  };
  els.trayIcon.innerHTML = icons[kind] || icons.spinner;
}

function showTray(label) {
  clearTimeout(state.trayTimer);
  els.tray.hidden = false;
  els.tray.classList.remove('is-error', 'is-done');
  els.trayTitle.textContent = `Preparing ${label}`;
  els.trayStatus.textContent = 'Contacting the platform…';
  els.trayProgress.value = 0;
  els.traySave.hidden = true;
  els.traySave.removeAttribute('href');
  els.traySave.removeAttribute('download');
  setTrayIcon('spinner');
}

function updateTray(job, label) {
  els.trayProgress.value = Math.max(0, Math.min(100, Number(job.progress) || 0));
  els.trayStatus.textContent = trayStageText(job, label);
}

function triggerBrowserDownload(url, filename) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename || '';
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

function finishJob(job, label, token) {
  if (token !== state.jobToken) return;
  state.downloading = false;
  els.tray.classList.remove('is-error');
  els.tray.classList.add('is-done');
  els.trayTitle.textContent = `${label} is ready`;
  els.trayStatus.textContent = job.size
    ? `${formatBytes(job.size)} · download started`
    : 'Download started';
  els.trayProgress.value = 100;
  setTrayIcon('check');

  els.traySave.href = `/api/downloads/${job.id}/file`;
  els.traySave.download = job.filename || '';
  els.traySave.hidden = false;

  triggerBrowserDownload(els.traySave.href, job.filename);
  showToast('Download started. Use “Save file” if your browser blocked it.');

  clearTimeout(state.trayTimer);
  state.trayTimer = setTimeout(() => {
    if (token === state.jobToken) hideTray();
  }, 15_000);
}

function failJob(error, token) {
  if (token !== state.jobToken) return;
  state.downloading = false;
  els.tray.classList.remove('is-done');
  els.tray.classList.add('is-error');
  els.trayTitle.textContent = 'Download failed';
  els.trayStatus.textContent = error?.message || 'Please try again.';
  els.trayProgress.value = 0;
  els.traySave.hidden = true;
  setTrayIcon('error');
}

function hideTray() {
  state.jobToken += 1;
  state.downloading = false;
  clearTimeout(state.trayTimer);
  els.tray.hidden = true;
  els.traySave.hidden = true;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollJob(jobId, label, token) {
  const deadline = Date.now() + 25 * 60_000;

  while (token === state.jobToken) {
    if (Date.now() > deadline) {
      throw new Error('The download is taking too long. Try a lower quality.');
    }

    const response = await fetch(`/api/downloads/${encodeURIComponent(jobId)}`, {
      cache: 'no-store',
    });
    const data = await readJson(response);
    if (!response.ok || !data.job) {
      throw new Error(data.error || 'This download job expired. Please prepare it again.');
    }

    const job = data.job;
    updateTray(job, label);

    if (job.status === 'ready') {
      finishJob(job, label, token);
      return;
    }
    if (job.status === 'error') {
      throw new Error(job.error || 'The download failed. Please try again.');
    }

    await delay(900);
  }
}

async function queueDownload(type, quality) {
  if (state.downloading) {
    showToast('A download is already being prepared.');
    return;
  }

  const label = type === 'audio' ? 'MP3 audio' : quality ? `${quality}p video` : 'source video';
  state.downloading = true;
  state.jobToken += 1;
  const token = state.jobToken;
  showTray(label);

  try {
    const response = await fetch('/api/downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: state.media.sourceUrl,
        type,
        quality: type === 'video' ? Number(quality) : undefined,
      }),
    });
    const data = await readJson(response);
    if (!response.ok || !data.job) {
      throw new Error(data.error || 'The download could not be prepared.');
    }

    updateTray(data.job, label);
    await pollJob(data.job.id, label, token);
  } catch (error) {
    if (token === state.jobToken) failJob(error, token);
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

async function handleLookup(event) {
  event.preventDefault();
  const value = els.input.value.trim();

  if (!value) {
    showError('Paste a video link first — then we can fetch it for you.');
    els.input.focus();
    return;
  }

  if (state.fetchController) state.fetchController.abort();
  const controller = new AbortController();
  state.fetchController = controller;
  setLoading();

  try {
    const response = await fetch('/api/info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: value }),
      signal: controller.signal,
    });
    const data = await readJson(response);
    if (!response.ok) {
      throw new Error(data.error || 'That link could not be read. Make sure it is public.');
    }
    if (!data.media) throw new Error('No downloadable media was found at this link.');
    renderMedia(data.media);
  } catch (error) {
    if (error.name !== 'AbortError') {
      showError(error.message || 'That link could not be read. Please try again.');
    }
  } finally {
    if (state.fetchController === controller) state.fetchController = null;
    if (!controller.signal.aborted) stopLoading();
  }
}

async function pasteFromClipboard() {
  if (!navigator.clipboard?.readText) {
    showToast('Clipboard access is unavailable. Long-press the field to paste.');
    els.input.focus();
    return;
  }

  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showToast('Your clipboard is empty.');
      return;
    }
    els.input.value = text.trim();
    updateInputPlatform();
    els.input.focus();
    showToast('Link pasted.');
  } catch {
    showToast('Clipboard permission was blocked. Long-press the field to paste.');
    els.input.focus();
  }
}

function setupEvents() {
  els.form.addEventListener('submit', handleLookup);
  els.input.addEventListener('input', updateInputPlatform);
  els.input.addEventListener('paste', () => setTimeout(updateInputPlatform, 0));
  els.paste.addEventListener('click', pasteFromClipboard);

  els.copyTitle.addEventListener('click', () => {
    if (state.media) copyText(state.media.title, 'Title copied', els.copyTitle);
  });
  els.copyDescription.addEventListener('click', () => {
    if (state.media) copyText(state.media.description, 'Description copied', els.copyDescription);
  });

  els.descriptionToggle.addEventListener('click', () => {
    state.descriptionExpanded = !state.descriptionExpanded;
    els.description.classList.toggle('is-expanded', state.descriptionExpanded);
    els.descriptionToggle.textContent = state.descriptionExpanded ? 'Show less' : 'Show more';
  });

  els.audioDirect.addEventListener('click', openAudioDialog);
  els.audioDownload.addEventListener('click', () => queueDownload('audio', null));

  els.thumbnail.addEventListener('error', () => {
    els.mediaThumb.classList.add('is-fallback');
  });

  els.errorRetry.addEventListener('click', () => {
    els.status.hidden = true;
    els.input.focus();
    els.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  els.dialogCopy.addEventListener('click', () => {
    copyText(state.directUrl, `${state.directLabel} URL copied`, els.dialogCopy);
  });
  els.dialogClose.addEventListener('click', closeDirectDialog);
  els.dialog.addEventListener('click', (event) => {
    if (event.target === els.dialog) closeDirectDialog();
  });

  els.trayClose.addEventListener('click', hideTray);
  els.traySave.addEventListener('click', () => {
    showToast('Saving your file…');
  });

  els.dialogUrl.addEventListener('focus', () => els.dialogUrl.select());
}

async function loadEngineStatus() {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    const data = await readJson(response);
    if (data.engine?.available) {
      els.engineStatus.textContent = `yt-dlp ${data.engine.version}`;
    } else {
      els.engineStatus.textContent = 'Engine offline';
      els.engineStatus.classList.add('is-bad');
    }
  } catch {
    els.engineStatus.textContent = 'Engine offline';
    els.engineStatus.classList.add('is-bad');
  }
}

renderPlatformStrip();
updateInputPlatform();
setupEvents();
loadEngineStatus();
