import assert from 'node:assert/strict';
import test from 'node:test';
import { normaliseMedia, publicMedia, qualityForFormat, QUALITIES } from '../src/media.js';

const SOURCE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

function stream(overrides = {}) {
  return {
    url: 'https://cdn.example.com/video.mp4',
    ext: 'mp4',
    protocol: 'https',
    vcodec: 'avc1.640028',
    acodec: 'none',
    ...overrides,
  };
}

function sampleInfo() {
  return {
    title: '  Example video  ',
    description: 'A description',
    duration: 212,
    uploader: 'Example channel',
    upload_date: '20200101',
    webpage_url: SOURCE,
    thumbnail: 'http://img.example.com/thumb.jpg',
    formats: [
      stream({
        format_id: '137',
        width: 1920,
        height: 1080,
        tbr: 4000,
        filesize: 20_000,
      }),
      stream({
        format_id: '22',
        width: 1280,
        height: 720,
        tbr: 1500,
        acodec: 'mp4a.40.2',
        filesize: 12_000,
      }),
      stream({
        format_id: '136',
        width: 1280,
        height: 720,
        tbr: 2000,
        filesize: 10_000,
      }),
      stream({
        format_id: '140',
        url: 'https://cdn.example.com/audio.m4a',
        ext: 'm4a',
        vcodec: 'none',
        acodec: 'mp4a.40.2',
        abr: 128,
        filesize: 3_000,
      }),
    ],
  };
}

test('qualityForFormat maps common portrait and landscape sizes', () => {
  assert.equal(qualityForFormat({ width: 1920, height: 1080 }), 1080);
  assert.equal(qualityForFormat({ width: 1280, height: 720 }), 720);
  assert.equal(qualityForFormat({ width: 720, height: 1280 }), 720);
  assert.equal(qualityForFormat({ width: 854, height: 480 }), 480);
  assert.equal(qualityForFormat({ width: 640, height: 360 }), 360);
  assert.equal(qualityForFormat({ width: 426, height: 240 }), 240);
  assert.equal(qualityForFormat({ width: 256, height: 144 }), 144);
});

test('qualityForFormat ignores unknown or missing dimensions', () => {
  assert.equal(qualityForFormat({ width: 320, height: 180 }), null);
  assert.equal(qualityForFormat({ width: 0, height: 0 }), null);
  assert.equal(qualityForFormat({}), null);
});

test('normaliseMedia returns all standard quality rows', () => {
  const media = normaliseMedia(sampleInfo(), SOURCE);
  assert.deepEqual(
    media.qualities.map((quality) => quality.height),
    QUALITIES,
  );
  assert.equal(media.platform, 'youtube');
  assert.equal(media.title, 'Example video');
  assert.equal(media.description, 'A description');
  assert.equal(media.duration, 212);
  assert.equal(media.uploader, 'Example channel');
  assert.equal(media.uploadDate, '20200101');
  assert.equal(media.thumbnail, 'https://img.example.com/thumb.jpg');
});

test('normaliseMedia prefers progressive streams for the same quality', () => {
  const media = normaliseMedia(sampleInfo(), SOURCE);
  const q720 = media.qualities.find((quality) => quality.height === 720);
  const q1080 = media.qualities.find((quality) => quality.height === 1080);

  assert.equal(q720.available, true);
  assert.equal(q720.hasAudio, true);
  assert.equal(q720.resolution, '1280 × 720');
  assert.equal(q720.filesize, 12_000);
  assert.equal(q720.ext, 'mp4');

  assert.equal(q1080.available, true);
  assert.equal(q1080.hasAudio, false);
  // Video-only rows include the standalone audio track in their size estimate.
  assert.equal(q1080.filesize, 23_000);
});

test('normaliseMedia marks unsupported qualities unavailable', () => {
  const media = normaliseMedia(sampleInfo(), SOURCE);
  for (const height of [480, 360, 240, 144]) {
    const quality = media.qualities.find((item) => item.height === height);
    assert.equal(quality.available, false);
    assert.equal(quality.directUrl, null);
    assert.equal(quality.downloadable, false);
  }
});

test('normaliseMedia exposes standalone audio and private format IDs', () => {
  const media = normaliseMedia(sampleInfo(), SOURCE);
  assert.equal(media.audio.available, true);
  assert.equal(media.audio.directUrl, 'https://cdn.example.com/audio.m4a');
  assert.equal(media.audio.ext, 'm4a');
  assert.equal(media.audio.bitrate, 128);
  assert.equal(media.audio.filesize, 3_000);
  assert.equal(media.audio.downloadable, true);

  assert.deepEqual(media._qualityFormats, { 1080: '137', 720: '22' });
  assert.equal(media._bestAudioFormatId, '140');
  assert.equal(media._bestAudioOnlyFormatId, '140');
});

test('normaliseMedia rejects unsafe direct URLs', () => {
  const info = sampleInfo();
  info.formats = [
    stream({
      format_id: 'bad',
      width: 640,
      height: 360,
      url: 'javascript:alert(1)',
    }),
    stream({
      format_id: 'bad2',
      width: 1280,
      height: 720,
      url: 'data:video/mp4;base64,AAAA',
    }),
  ];

  const media = normaliseMedia(info, SOURCE);
  assert.ok(media.qualities.every((quality) => !quality.available));
  assert.equal(media.audio.available, false);
});

test('normaliseMedia adds a Source row when no standard quality exists', () => {
  const info = {
    title: 'Snapchat clip',
    duration: 61,
    formats: [
      {
        format_id: '0',
        url: 'https://cdn.example.com/clip.mp4',
        ext: 'mp4',
        protocol: 'https',
      },
    ],
  };

  const media = normaliseMedia(info, 'https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYtest');
  const source = media.qualities.at(-1);
  assert.equal(source.height, 0);
  assert.equal(source.label, 'Source');
  assert.equal(source.available, true);
  assert.equal(source.downloadable, true);
  assert.equal(source.hasAudio, true);
  assert.equal(media._qualityFormats[0], '0');

  // No standalone audio stream, but audio can still be extracted on download.
  assert.equal(media.audio.available, false);
  assert.equal(media.audio.directUrl, null);
  assert.equal(media.audio.downloadable, true);
});

test('normaliseMedia falls back to caption and default title', () => {
  const media = normaliseMedia(
    { caption: 'Instagram caption', formats: [] },
    'https://www.instagram.com/p/abc/',
  );
  assert.equal(media.title, 'Untitled media');
  assert.equal(media.description, 'Instagram caption');
  assert.equal(media.duration, 0);
  assert.equal(media.audio.available, false);
});

test('normaliseMedia rejects unsupported source URLs', () => {
  assert.throws(() => normaliseMedia(sampleInfo(), 'https://example.com/video'), /Use a link from/);
});

test('publicMedia removes server-only format fields', () => {
  const media = normaliseMedia(sampleInfo(), SOURCE);
  const safe = publicMedia(media);

  assert.ok(safe.qualities.every((quality) => !('_formatId' in quality)));
  assert.equal(safe._qualityFormats, undefined);
  assert.equal(safe._bestAudioFormatId, undefined);
  assert.equal(safe._bestAudioOnlyFormatId, undefined);
  assert.equal(safe.audio.directUrl, 'https://cdn.example.com/audio.m4a');
});
