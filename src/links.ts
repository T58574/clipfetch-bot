import type { ParsedInstagramUrl, ParsedYouTubeUrl } from './types.js';
import {
  instagramRejectionMessage,
  looksLikeInstagramUrl,
  parseInstagramUrl,
} from './instagram/url.js';
import {
  looksLikeSoundCloudUrl,
  parseSoundCloudUrl,
  soundCloudRejectionMessage,
  type ParsedSoundCloudTrack,
} from './soundcloud/url.js';
import { parseYouTubeUrl, urlRejectionMessage } from './youtube/url.js';

export type ParsedLink =
  | { provider: 'youtube'; youtube: ParsedYouTubeUrl }
  | { provider: 'soundcloud'; soundcloud: ParsedSoundCloudTrack }
  | { provider: 'instagram'; instagram: ParsedInstagramUrl };

export type LinkParseResult =
  | { ok: true; value: ParsedLink }
  | { ok: false; message: string };

/**
 * Разбирает ссылку YouTube, SoundCloud или Instagram. Провайдер выбирается
 * по хосту, чтобы сообщение об ошибке было про тот сервис, ссылку на который прислали.
 */
export function parseMediaLink(input: string): LinkParseResult {
  if (looksLikeSoundCloudUrl(input)) {
    const parsed = parseSoundCloudUrl(input);
    if (!parsed.ok) return { ok: false, message: soundCloudRejectionMessage(parsed.reason) };
    return { ok: true, value: { provider: 'soundcloud', soundcloud: parsed.value } };
  }

  if (looksLikeInstagramUrl(input)) {
    const parsed = parseInstagramUrl(input);
    if (!parsed.ok) return { ok: false, message: instagramRejectionMessage(parsed.reason) };
    return { ok: true, value: { provider: 'instagram', instagram: parsed.value } };
  }

  const parsed = parseYouTubeUrl(input);
  if (!parsed.ok) return { ok: false, message: urlRejectionMessage(parsed.reason) };
  return { ok: true, value: { provider: 'youtube', youtube: parsed.value } };
}
