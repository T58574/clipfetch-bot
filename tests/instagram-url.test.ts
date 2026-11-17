import { describe, expect, it } from 'vitest';
import {
  instagramRejectionMessage,
  isInstagramMediaUrl,
  looksLikeInstagramUrl,
  parseInstagramUrl,
} from '../src/instagram/url.js';

function ok(input: string) {
  const result = parseInstagramUrl(input);
  if (!result.ok) throw new Error(`Ожидался успех для ${input}, получено ${result.reason}`);
  return result.value;
}

function reason(input: string) {
  const result = parseInstagramUrl(input);
  if (result.ok) throw new Error(`Ожидался отказ для ${input}`);
  return result.reason;
}

describe('parseInstagramUrl', () => {
  it('разбирает ссылку на reel и убирает query/hash', () => {
    const value = ok('https://www.instagram.com/reel/De06up0tDDM/?igsh=MzRlODBiNWFlZA==#top');
    expect(value.shortcode).toBe('De06up0tDDM');
    expect(value.kind).toBe('reel');
    expect(value.canonicalUrl).toBe('https://www.instagram.com/reel/De06up0tDDM/');
  });

  it('поддерживает /reels/, /p/, /tv/, m.instagram.com и ссылки с именем автора', () => {
    expect(ok('https://instagram.com/reels/De06up0tDDM/').canonicalUrl).toBe(
      'https://www.instagram.com/reel/De06up0tDDM/',
    );
    expect(ok('https://m.instagram.com/p/De06up0tDDM').canonicalUrl).toBe(
      'https://www.instagram.com/p/De06up0tDDM/',
    );
    expect(ok('http://instagram.com/tv/De06up0tDDM/').canonicalUrl).toBe(
      'https://www.instagram.com/tv/De06up0tDDM/',
    );
    expect(ok('https://www.instagram.com/iamalcev/reel/De06up0tDDM/').canonicalUrl).toBe(
      'https://www.instagram.com/reel/De06up0tDDM/',
    );
    expect(ok('https://www.instagram.com/share/reel/De06up0tDDM/').canonicalUrl).toBe(
      'https://www.instagram.com/reel/De06up0tDDM/',
    );
  });

  it('обрезает пробелы вокруг ссылки', () => {
    expect(ok('  https://www.instagram.com/reel/De06up0tDDM/\n').shortcode).toBe('De06up0tDDM');
  });

  it('отклоняет пустую строку, мусор и слишком длинный ввод', () => {
    expect(reason('   ')).toBe('empty');
    expect(reason('привет')).toBe('invalid_url');
    expect(reason(`https://www.instagram.com/reel/${'a'.repeat(3000)}/`)).toBe('too_long');
  });

  it('отклоняет неподдерживаемые схемы, чужие хосты и логин/пароль', () => {
    expect(reason('ftp://www.instagram.com/reel/De06up0tDDM/')).toBe('unsupported_scheme');
    expect(reason('https://example.com/reel/De06up0tDDM/')).toBe('unsupported_host');
    expect(reason('https://instagram.com.evil.tld/reel/De06up0tDDM/')).toBe('unsupported_host');
    expect(reason('https://user:pass@www.instagram.com/reel/De06up0tDDM/')).toBe('invalid_url');
  });

  it('отклоняет профили, stories, audio и неполные share-ссылки', () => {
    expect(reason('https://www.instagram.com/iamalcev/')).toBe('unsupported_path');
    expect(reason('https://www.instagram.com/explore/')).toBe('unsupported_path');
    expect(reason('https://www.instagram.com/reels/audio/123456789/')).toBe('unsupported_path');
    expect(reason('https://www.instagram.com/iamalcev/reels/audio/123456789/')).toBe('unsupported_path');
    expect(reason('https://www.instagram.com/reel/De06up0tDDM/extra')).toBe('unsupported_path');
    expect(reason('https://www.instagram.com/stories/iamalcev/1234567890/')).toBe('stories_unsupported');
    expect(reason('https://www.instagram.com/share/BA123456789/')).toBe('share_unresolved');
  });

  it('отдаёт понятное сообщение для каждого типа отказа', () => {
    const reasons = [
      'empty',
      'too_long',
      'invalid_url',
      'unsupported_scheme',
      'unsupported_host',
      'unsupported_path',
      'stories_unsupported',
      'share_unresolved',
    ] as const;
    for (const item of reasons) {
      const message = instagramRejectionMessage(item);
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toContain('undefined');
    }
  });
});

describe('определение Instagram', () => {
  it('узнаёт хосты Instagram', () => {
    expect(looksLikeInstagramUrl('https://www.instagram.com/reel/De06up0tDDM/')).toBe(true);
    expect(looksLikeInstagramUrl('https://instagram.com/p/De06up0tDDM/')).toBe(true);
    expect(looksLikeInstagramUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(false);
    expect(looksLikeInstagramUrl('не url')).toBe(false);
  });

  it('проверяет URL перед передачей в yt-dlp', () => {
    expect(isInstagramMediaUrl('https://www.instagram.com/reel/De06up0tDDM/')).toBe(true);
    expect(isInstagramMediaUrl('https://youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false);
    expect(isInstagramMediaUrl('file:///etc/passwd')).toBe(false);
  });
});
