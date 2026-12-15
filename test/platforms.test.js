import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSupportedUrl, PLATFORMS } from '../src/platforms.js';

test('recognises every supported platform', () => {
  const cases = [
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'youtube'],
    ['https://www.instagram.com/reel/Chunk8-jurw/', 'instagram'],
    ['https://instagr.am/p/abc/', 'instagram'],
    ['https://www.facebook.com/watch/?v=10153231379946729', 'facebook'],
    ['https://fb.watch/abc123/', 'facebook'],
    ['https://fb.com/abc123', 'facebook'],
    ['https://www.tiktok.com/@user/video/123', 'tiktok'],
    ['https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYtest', 'snapchat'],
    ['https://snapchat.com/@user/spotlight/W7_EDlXWTBiXAEEniNoMPwAAYtest', 'snapchat'],
    ['https://www.pinterest.com/pin/123/', 'pinterest'],
    ['https://pin.it/abc123', 'pinterest'],
    ['https://pinterest.co.uk/pin/123/', 'pinterest'],
  ];

  for (const [input, expected] of cases) {
    assert.equal(parseSupportedUrl(input).platform, expected, input);
  }
});

test('returns a friendly platform label', () => {
  assert.equal(parseSupportedUrl('https://youtu.be/abc').platformLabel, 'YouTube');
  assert.deepEqual(
    PLATFORMS.map((platform) => platform.key),
    ['youtube', 'instagram', 'facebook', 'tiktok', 'snapchat', 'pinterest'],
  );
});

test('adds a scheme to bare links and strips fragments', () => {
  const parsed = parseSupportedUrl('  WWW.YouTube.com/watch?v=abc#t=30  ');
  assert.equal(parsed.platform, 'youtube');
  assert.equal(parsed.url, 'https://www.youtube.com/watch?v=abc');
});

test('accepts subdomains of supported hosts', () => {
  assert.equal(parseSupportedUrl('https://m.youtube.com/watch?v=abc').platform, 'youtube');
  assert.equal(parseSupportedUrl('https://music.youtube.com/watch?v=abc').platform, 'youtube');
});

test('rejects empty and non-string input', () => {
  assert.throws(() => parseSupportedUrl(''), /Paste a video link/);
  assert.throws(() => parseSupportedUrl('   '), /Paste a video link/);
  assert.throws(() => parseSupportedUrl(null), /Paste a video link/);
  assert.throws(() => parseSupportedUrl(123), /Paste a video link/);
});

test('rejects unsupported and spoofed hosts', () => {
  for (const input of [
    'https://example.com/watch?v=abc',
    'https://youtube.com.evil.example/watch?v=abc',
    'https://evil-youtube.com/watch?v=abc',
    'https://notpinterest.com/pin/123',
  ]) {
    assert.throws(() => parseSupportedUrl(input), /Use a link from/, input);
  }
});

test('rejects non-http protocols and embedded credentials', () => {
  assert.throws(() => parseSupportedUrl('file:///etc/passwd'), /Only http and https/);
  assert.throws(() => parseSupportedUrl('ftp://youtube.com/watch?v=abc'), /Only http and https/);
  assert.throws(() => parseSupportedUrl('javascript:alert(1)'), /valid link|Only http/);
  assert.throws(
    () => parseSupportedUrl('https://user:pass@youtube.com/watch?v=abc'),
    /usernames or passwords/,
  );
});

test('rejects malformed and oversized links', () => {
  assert.throws(() => parseSupportedUrl('https://not a url'), /valid link/);
  assert.throws(() => parseSupportedUrl(`https://youtube.com/${'a'.repeat(2048)}`), /too long/);
});
