import type { MediaFormat, MediaSelection, VideoMetadata, VideoQuality } from '../types.js';

const MAX_QUALITY_OPTIONS = 8;
const MAX_HEIGHT = 4320;
const KILO = 1000;
const BITS_PER_BYTE = 8;

export const INSTAGRAM_AUDIO_SELECTOR = 'bestaudio[ext=m4a]/bestaudio/best';
export const INSTAGRAM_DEFAULT_VIDEO_SELECTOR = 'bestvideo[ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]/best[ext=mp4]/best';

function isVideoOnly(format: MediaFormat): boolean {
  return !format.acodec || format.acodec === 'none';
}

function isAvc1(format: MediaFormat): boolean {
  return Boolean(format.vcodec?.startsWith('avc1'));
}

function isAudioOnly(format: MediaFormat): boolean {
  return format.vcodec === 'none' && format.acodec !== undefined && format.acodec !== 'none';
}

function isBetterInstagramFormat(candidate: MediaFormat, current: MediaFormat): boolean {
  const candidateAvc = isAvc1(candidate);
  const currentAvc = isAvc1(current);
  if (candidateAvc !== currentAvc) return candidateAvc;

  const candidateVideoOnly = isVideoOnly(candidate);
  const currentVideoOnly = isVideoOnly(current);
  if (candidateVideoOnly !== currentVideoOnly) return candidateVideoOnly;

  return (candidate.tbr ?? 0) > (current.tbr ?? 0);
}

interface ByteEstimate {
  bytes: number;
  source: 'reported' | 'bitrate';
}

function estimateFormatBytes(format: MediaFormat, durationSec: number | undefined): ByteEstimate | undefined {
  const reported = format.filesize ?? format.filesizeApprox;
  if (reported !== undefined) return { bytes: reported, source: 'reported' };
  if (durationSec === undefined || durationSec <= 0) return undefined;
  const kbps = format.tbr ?? format.abr;
  if (kbps === undefined || kbps <= 0) return undefined;
  return { bytes: Math.round(((kbps * KILO) / BITS_PER_BYTE) * durationSec), source: 'bitrate' };
}

/**
 * Собирает варианты качества для Instagram: в отличие от YouTube здесь часто
 * приходят VP9 (vp09) DASH-потоки без H.264, поэтому не отбрасываем их —
 * при необходимости слой скачивания переведёт поток в H.264.
 */
export function buildInstagramVideoQualities(metadata: VideoMetadata, uploadLimitBytes: number): VideoQuality[] {
  const bestAudio = metadata.formats
    .filter((format) => format.acodec !== undefined && format.acodec !== 'none' && (format.ext === 'm4a' || isAudioOnly(format)))
    .sort((left, right) => (right.abr ?? right.tbr ?? 0) - (left.abr ?? left.tbr ?? 0))[0];

  const byHeight = new Map<number, MediaFormat>();
  for (const format of metadata.formats) {
    if (format.ext !== 'mp4') continue;
    if (format.vcodec === 'none') continue;
    if (!format.height || format.height < 1 || format.height > MAX_HEIGHT) continue;
    const current = byHeight.get(format.height);
    if (!current || isBetterInstagramFormat(format, current)) {
      byHeight.set(format.height, format);
    }
  }

  const qualities: VideoQuality[] = [];
  for (const [height, format] of byHeight) {
    const videoOnly = isVideoOnly(format);
    const needsAudio = videoOnly && metadata.hasAudio;
    const videoBytes = estimateFormatBytes(format, metadata.durationSec);
    const audioBytes = needsAudio && bestAudio ? estimateFormatBytes(bestAudio, metadata.durationSec) : undefined;
    const estimatedBytes = videoBytes === undefined ? undefined : videoBytes.bytes + (audioBytes?.bytes ?? 0);
    const estimateSource =
      videoBytes === undefined
        ? undefined
        : videoBytes.source === 'reported' && (audioBytes === undefined || audioBytes.source === 'reported')
          ? 'reported'
          : 'bitrate';

    const selector = needsAudio
      ? [
          `${format.formatId}+${bestAudio?.formatId ?? 'bestaudio[ext=m4a]'}`,
          `${format.formatId}+bestaudio`,
          instagramFormatSelector({ kind: 'video', height }, true),
        ].join('/')
      : [format.formatId, instagramFormatSelector({ kind: 'video', height }, false)].join('/');

    qualities.push({
      height,
      ...(estimatedBytes !== undefined ? { estimatedBytes } : {}),
      ...(estimateSource !== undefined ? { estimateSource } : {}),
      selector,
      exceedsLimit: estimatedBytes !== undefined && estimatedBytes > uploadLimitBytes,
      needsAudio,
      ...(format.vcodec ? { vcodec: format.vcodec } : {}),
    });
  }

  return qualities.sort((left, right) => right.height - left.height).slice(0, MAX_QUALITY_OPTIONS);
}

/**
 * У прогрессивных форматов Instagram (1, 2, 3) yt-dlp часто не заполняет acodec/vcodec,
 * хотя внутри есть и H.264, и AAC — в этом случае тоже предлагаем MP3 и базовый MP4.
 */
function hasProgressiveUnknownMp4(metadata: VideoMetadata): boolean {
  return metadata.formats.some((format) => format.ext === 'mp4' && format.vcodec === undefined && format.acodec === undefined);
}

export function hasInstagramDownloadableAudio(metadata: VideoMetadata): boolean {
  return metadata.hasAudio || hasProgressiveUnknownMp4(metadata);
}

export function hasInstagramFallbackVideo(metadata: VideoMetadata): boolean {
  return metadata.formats.some((format) => format.ext === 'mp4' && format.vcodec !== 'none');
}

export function instagramFormatSelector(selection: MediaSelection, withAudio = true): string {
  if (selection.kind === 'audio') return INSTAGRAM_AUDIO_SELECTOR;
  if (selection.kind === 'video_default') return INSTAGRAM_DEFAULT_VIDEO_SELECTOR;
  if (!Number.isInteger(selection.height) || selection.height < 1 || selection.height > MAX_HEIGHT) {
    throw new Error('Некорректная высота видео');
  }
  const height = selection.height;
  if (!withAudio) {
    return [
      `bestvideo[height=${height}][ext=mp4]`,
      `best[height=${height}][ext=mp4]`,
      `best[height<=${height}][ext=mp4]`,
      'best[ext=mp4]/best',
    ].join('/');
  }
  return [
    `bestvideo[height=${height}][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]`,
    `bestvideo[height=${height}][ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo[height=${height}][ext=mp4]+bestaudio`,
    `best[height=${height}][ext=mp4]`,
    `best[height<=${height}][ext=mp4]`,
    'best[ext=mp4]/best',
  ].join('/');
}
