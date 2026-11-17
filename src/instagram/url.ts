import type { ParsedInstagramUrl } from '../types.js';

export type InstagramRejectionReason =
  | 'empty'
  | 'too_long'
  | 'invalid_url'
  | 'unsupported_scheme'
  | 'unsupported_host'
  | 'unsupported_path'
  | 'stories_unsupported'
  | 'share_unresolved';

export type InstagramParseResult =
  | { ok: true; value: ParsedInstagramUrl }
  | { ok: false; reason: InstagramRejectionReason };

const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);
const MAX_INPUT_LENGTH = 2048;
const SHORTCODE_PATTERN = /^[A-Za-z0-9_-]{5,48}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._]{1,64}$/;
const MEDIA_KINDS = new Set(['reel', 'reels', 'p', 'tv']);
const RESERVED_USER_SEGMENTS = new Set([
  'accounts',
  'api',
  'ar',
  'challenge',
  'developer',
  'direct',
  'explore',
  'graphql',
  'legal',
  'oauth',
  'p',
  'reel',
  'reels',
  'share',
  'stories',
  'tv',
]);

function reject(reason: InstagramRejectionReason): InstagramParseResult {
  return { ok: false, reason };
}

function normalizedHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, '');
}

export function isInstagramHost(hostname: string): boolean {
  return INSTAGRAM_HOSTS.has(normalizedHost(hostname));
}

/** Быстрая проверка до разбора: иначе невалидный URL уйдёт в YouTube-парсер. */
export function looksLikeInstagramUrl(input: string): boolean {
  try {
    return isInstagramHost(new URL(input.trim()).hostname);
  } catch {
    return false;
  }
}

function toCanonicalKind(segment: string): ParsedInstagramUrl['kind'] {
  if (segment === 'p') return 'p';
  if (segment === 'tv') return 'tv';
  return 'reel';
}

function buildResult(rawKind: string, rawShortcode: string | undefined): InstagramParseResult {
  if (!rawShortcode || !SHORTCODE_PATTERN.test(rawShortcode)) {
    return reject('unsupported_path');
  }
  const kind = toCanonicalKind(rawKind.toLowerCase());
  return {
    ok: true,
    value: {
      shortcode: rawShortcode,
      kind,
      canonicalUrl: `https://www.instagram.com/${kind}/${rawShortcode}/`,
    },
  };
}

export function parseInstagramUrl(input: string): InstagramParseResult {
  const trimmed = input.trim();
  if (!trimmed) return reject('empty');
  if (trimmed.length > MAX_INPUT_LENGTH) return reject('too_long');

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return reject('invalid_url');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return reject('unsupported_scheme');
  if (url.username || url.password) return reject('invalid_url');
  if (!isInstagramHost(url.hostname)) return reject('unsupported_host');

  const segments = url.pathname.split('/').filter(Boolean);
  const first = segments[0]?.toLowerCase();
  const second = segments[1]?.toLowerCase();

  if (!first) return reject('unsupported_path');
  if (first === 'stories') return reject('stories_unsupported');

  if (first === 'share') {
    if (segments.length >= 3 && second && MEDIA_KINDS.has(second)) {
      if (second === 'reels' && segments[2]?.toLowerCase() === 'audio') {
        return reject('unsupported_path');
      }
      return buildResult(second, segments[2]);
    }
    return reject('share_unresolved');
  }

  if (MEDIA_KINDS.has(first)) {
    if (first === 'reels' && second === 'audio') return reject('unsupported_path');
    if (segments.length !== 2) return reject('unsupported_path');
    return buildResult(first, segments[1]);
  }

  if (
    segments.length === 3 &&
    segments[0] &&
    !RESERVED_USER_SEGMENTS.has(first) &&
    USERNAME_PATTERN.test(segments[0]) &&
    second &&
    MEDIA_KINDS.has(second)
  ) {
    if (second === 'reels' && segments[2]?.toLowerCase() === 'audio') {
      return reject('unsupported_path');
    }
    return buildResult(second, segments[2]);
  }

  return reject('unsupported_path');
}

/** Защита для слоя yt-dlp: туда должен попадать только URL Instagram. */
export function isInstagramMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (url.username || url.password) return false;
    return isInstagramHost(url.hostname);
  } catch {
    return false;
  }
}

export function instagramRejectionMessage(reason: InstagramRejectionReason): string {
  switch (reason) {
    case 'empty':
      return 'Пришлите ссылку на Reels или видеопост Instagram.';
    case 'too_long':
      return 'Ссылка слишком длинная.';
    case 'invalid_url':
      return 'Это не похоже на корректную ссылку. Пришлите ссылку вида https://www.instagram.com/reel/…';
    case 'unsupported_scheme':
      return 'Поддерживаются только обычные http/https-ссылки.';
    case 'unsupported_host':
      return 'Поддерживаются только ссылки instagram.com.';
    case 'unsupported_path':
      return 'Это не ссылка на отдельное видео Instagram. Пришлите /reel/…, /p/… или /tv/…';
    case 'stories_unsupported':
      return 'Stories Instagram не поддерживаются. Пришлите ссылку на Reels (/reel/…), пост (/p/…) или /tv/…';
    case 'share_unresolved':
      return 'Короткие ссылки /share/… без /reel/ или /p/ не поддерживаются. Откройте ролик в браузере и скопируйте полную ссылку /reel/… или /p/…';
  }
}
