import { escapeHtml, formatDuration, truncate } from '../format.js';
import type { MediaSelection, VideoMetadata } from '../types.js';
import { selectionLabel } from './render.js';

const CAPTION_ESCAPED_LIMIT = 900;
const ATTRIBUTE_TITLE_LIMIT = 64;

/** Обрезает текст так, чтобы его HTML-экранированная длина укладывалась в лимит. */
export function safeEscapedText(value: string, maxEscapedLength: number): string {
  let length = Math.min(value.length, maxEscapedLength);
  while (length > 0) {
    const escaped = escapeHtml(value.slice(0, length));
    if (escaped.length <= maxEscapedLength) return escaped;
    length = Math.floor(length * 0.8);
  }
  return '';
}

/** Подпись к файлу: одинаковая для Bot API и MTProto. */
export function buildMediaCaption(metadata: VideoMetadata, selection: MediaSelection): string {
  const title = safeEscapedText(metadata.title, CAPTION_ESCAPED_LIMIT - 60);
  const duration = formatDuration(metadata.durationSec);
  return `<b>${title}</b>\n${escapeHtml(selectionLabel(selection))} · ${duration}`;
}

/** Размеры кадра по данным метаданных: undefined, если формат не найден. */
export function findVideoDimensions(metadata: VideoMetadata, height: number): { width?: number; height?: number } {
  const mp4Formats = metadata.formats.filter(
    (format) => format.ext === 'mp4' && format.vcodec !== 'none' && format.height === height,
  );
  const avcFormats = mp4Formats.filter((format) => format.vcodec?.startsWith('avc1'));
  const candidates = avcFormats.length > 0 ? avcFormats : mp4Formats;
  const chosen = candidates.find((format) => !format.acodec || format.acodec === 'none') ?? candidates[0];
  return {
    ...(chosen?.width !== undefined ? { width: chosen.width } : {}),
    ...(chosen?.height !== undefined ? { height: chosen.height } : {}),
  };
}

/** Размеры кадра для DocumentAttributeVideo: Telegram показывает превью по этим числам. */
export function videoDimensions(metadata: VideoMetadata, height: number): { width: number; height: number } {
  const found = findVideoDimensions(metadata, height);
  return {
    width: found.width ?? Math.round((height * 16) / 9),
    height: found.height ?? height,
  };
}

/** Очищает строку для безопасного имени файла (без запрещённых ОС символов). */
export function sanitizeFileName(name: string, fallback: string, maxLen = 120): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[:|]/g, ' - ')
    .replace(/[/\\*?"<>]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen).trim().replace(/^[.\s]+|[.\s]+$/g, '') || fallback;
}

/** Название файла, которое увидит пользователь в Telegram при скачивании. */
export function mediaFileName(metadata: VideoMetadata, extension: string): string {
  let base: string;
  if (extension === 'mp3') {
    const performer = metadata.artist ?? metadata.uploader;
    const track = metadata.track;
    if (performer && track && !metadata.title.toLowerCase().startsWith(performer.toLowerCase())) {
      base = `${performer} - ${track}`;
    } else {
      base = metadata.title;
    }
  } else {
    base = metadata.title;
  }
  const sanitized = sanitizeFileName(base, metadata.id, 120);
  return `${sanitized}.${extension}`;
}

/** Название трека для DocumentAttributeAudio и Bot API sendAudio. */
export function audioTitle(metadata: VideoMetadata): string {
  const candidate = metadata.track ?? metadata.title;
  return truncate(candidate, ATTRIBUTE_TITLE_LIMIT);
}

/** Исполнитель для DocumentAttributeAudio и Bot API sendAudio. */
export function audioPerformer(metadata: VideoMetadata): string | undefined {
  const performer = metadata.artist ?? metadata.uploader;
  return performer ? truncate(performer, ATTRIBUTE_TITLE_LIMIT) : undefined;
}
