import { rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runProcess } from './process.js';

const PROBE_TIMEOUT_MS = 15_000;
const PROBE_MAX_STDOUT_BYTES = 1024 * 1024;

export interface ProbedMedia {
  durationSec?: number;
  width?: number;
  height?: number;
  vcodec?: string;
  acodec?: string;
}

interface RawProbeOutput {
  streams?: Array<{
    codec_type?: unknown;
    codec_name?: unknown;
    width?: unknown;
    height?: unknown;
  }>;
  format?: {
    duration?: unknown;
  };
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.round(value);
  return undefined;
}

function durationFromRaw(value: unknown): number | undefined {
  const num = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num);
}

/** Считывает реальные кодеки, размеры и длительность готового файла через ffprobe. */
export async function probeMediaFile(
  ffprobeBin: string,
  filePath: string,
  cwd: string,
  signal?: AbortSignal,
): Promise<ProbedMedia> {
  const result = await runProcess({
    bin: ffprobeBin,
    args: [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,width,height',
      '-show_entries',
      'format=duration',
      '-of',
      'json',
      filePath,
    ],
    cwd,
    timeoutMs: PROBE_TIMEOUT_MS,
    ...(signal ? { signal } : {}),
    maxStdoutBytes: PROBE_MAX_STDOUT_BYTES,
  });

  const parsed = JSON.parse(result.stdout) as RawProbeOutput;
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const video = streams.find((stream) => stream.codec_type === 'video');
  const audio = streams.find((stream) => stream.codec_type === 'audio');

  const durationSec = durationFromRaw(parsed.format?.duration);
  const width = positiveInt(video?.width);
  const height = positiveInt(video?.height);
  const vcodec = typeof video?.codec_name === 'string' ? video.codec_name : undefined;
  const acodec = typeof audio?.codec_name === 'string' ? audio.codec_name : undefined;

  return {
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(vcodec ? { vcodec } : {}),
    ...(acodec ? { acodec } : {}),
  };
}

export interface TranscodeH264Options {
  ffmpegBin: string;
  inputPath: string;
  cwd: string;
  timeoutMs: number;
  acodec?: string;
  signal?: AbortSignal;
}

/**
 * Переводит видеопоток (например, VP9/AV1 из Instagram) в H.264/AAC,
 * чтобы ролик воспроизводился во встроенном плеере Telegram на всех клиентах (включая iOS).
 */
export async function transcodeToH264(options: TranscodeH264Options): Promise<void> {
  const tempOutput = join(dirname(options.inputPath), `h264-${Date.now()}.mp4`);
  const audioArgs = !options.acodec
    ? ['-an']
    : options.acodec === 'aac'
      ? ['-c:a', 'copy']
      : ['-c:a', 'aac', '-b:a', '128k'];

  await runProcess({
    bin: options.ffmpegBin,
    args: [
      '-y',
      '-i',
      options.inputPath,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      ...audioArgs,
      '-movflags',
      '+faststart',
      tempOutput,
    ],
    cwd: options.cwd,
    timeoutMs: options.timeoutMs,
    ...(options.signal ? { signal: options.signal } : {}),
    maxStdoutBytes: 1024 * 1024,
  });

  await rename(tempOutput, options.inputPath);
}
