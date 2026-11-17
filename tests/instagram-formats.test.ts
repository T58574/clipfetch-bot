import { describe, expect, it } from 'vitest';
import {
  buildInstagramVideoQualities,
  hasInstagramDownloadableAudio,
  hasInstagramFallbackVideo,
  instagramFormatSelector,
} from '../src/instagram/formats.js';
import type { MediaFormat, VideoMetadata } from '../src/types.js';

const MIB = 1024 * 1024;

function format(partial: Partial<MediaFormat> & { formatId: string; ext: string }): MediaFormat {
  return partial;
}

function metadata(formats: MediaFormat[], durationSec?: number): VideoMetadata {
  return {
    id: 'De06up0tDDM',
    title: 'Video by iamalcev',
    ...(durationSec !== undefined ? { durationSec } : {}),
    formats,
    hasAudio: formats.some((entry) => entry.acodec !== undefined && entry.acodec !== 'none'),
  };
}

const dashAudio = format({
  formatId: 'dash-1105202882480192a',
  ext: 'm4a',
  vcodec: 'none',
  acodec: 'mp4a.40.5',
  abr: 48.91,
});

describe('buildInstagramVideoQualities', () => {
  it('собирает варианты качества для DASH VP9 потоков Instagram', () => {
    const qualities = buildInstagramVideoQualities(
      metadata([
        dashAudio,
        format({ formatId: '1', ext: 'mp4' }),
        format({ formatId: 'dash-1v', ext: 'mp4', width: 360, height: 640, vcodec: 'vp09.00.21', acodec: 'none', tbr: 253 }),
        format({ formatId: 'dash-2v', ext: 'mp4', width: 540, height: 960, vcodec: 'vp09.00.30', acodec: 'none', tbr: 621 }),
        format({ formatId: 'dash-3v', ext: 'mp4', width: 720, height: 1280, vcodec: 'vp09.00.31', acodec: 'none', tbr: 1220 }),
      ]),
      50 * MIB,
    );

    expect(qualities.map((entry) => entry.height)).toEqual([1280, 960, 640]);
    expect(qualities[0]?.selector).toContain('dash-3v+dash-1105202882480192a');
    expect(qualities[0]?.needsAudio).toBe(true);
    expect(qualities[0]?.estimatedBytes).toBeUndefined();
  });

  it('предпочитает H.264 (avc1) вместо VP9 на той же высоте', () => {
    const qualities = buildInstagramVideoQualities(
      metadata([
        dashAudio,
        format({ formatId: 'vp9-720', ext: 'mp4', width: 720, height: 1280, vcodec: 'vp09.00.31', acodec: 'none', tbr: 1500 }),
        format({ formatId: 'avc-720', ext: 'mp4', width: 720, height: 1280, vcodec: 'avc1.64001f', acodec: 'none', tbr: 1200 }),
      ]),
      50 * MIB,
    );

    expect(qualities).toHaveLength(1);
    expect(qualities[0]?.selector.startsWith('avc-720+')).toBe(true);
    expect(qualities[0]?.vcodec).toBe('avc1.64001f');
  });

  it('для немых видео без аудиодорожки не требует +bestaudio', () => {
    const qualities = buildInstagramVideoQualities(
      metadata([
        format({ formatId: 'dash-v', ext: 'mp4', width: 720, height: 1280, vcodec: 'vp09.00.31', acodec: 'none', tbr: 1000 }),
      ]),
      50 * MIB,
    );

    expect(qualities).toHaveLength(1);
    expect(qualities[0]?.needsAudio).toBe(false);
    expect(qualities[0]?.selector).not.toContain('+bestaudio');
    expect(qualities[0]?.selector.startsWith('dash-v/')).toBe(true);
  });

  it('оценивает размер, если есть durationSec и битрейт', () => {
    const qualities = buildInstagramVideoQualities(
      metadata(
        [
          dashAudio,
          format({ formatId: 'dash-v', ext: 'mp4', width: 720, height: 1280, vcodec: 'vp09.00.31', acodec: 'none', tbr: 1000 }),
        ],
        24,
      ),
      50 * MIB,
    );

    expect(qualities[0]?.estimateSource).toBe('bitrate');
    expect(qualities[0]?.estimatedBytes).toBeGreaterThan(3_000_000);
  });
});

describe('fallback форматы Instagram', () => {
  it('видит прогрессивные mp4 без метаданных кодека и высоты', () => {
    const prog = metadata([format({ formatId: '1', ext: 'mp4' })]);
    expect(buildInstagramVideoQualities(prog, 50 * MIB)).toEqual([]);
    expect(hasInstagramDownloadableAudio(prog)).toBe(true);
    expect(hasInstagramFallbackVideo(prog)).toBe(true);
  });

  it('поддерживает video_default и audio селекторы', () => {
    expect(instagramFormatSelector({ kind: 'audio' })).toBe('bestaudio[ext=m4a]/bestaudio/best');
    expect(instagramFormatSelector({ kind: 'video_default' })).toContain('best[ext=mp4]');
  });
});
