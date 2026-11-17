import type { MediaSelection } from '../types.js';

export type CallbackAction =
  | { kind: 'format'; videoId: string; selection: MediaSelection }
  | { kind: 'instagram_format'; shortcode: string; selection: MediaSelection }
  | { kind: 'cancel'; taskId: string };

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const INSTAGRAM_SHORTCODE_PATTERN = /^[A-Za-z0-9_-]{5,48}$/;
const TASK_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FORMAT_PREFIX = 'fmt:';
const INSTAGRAM_PREFIX = 'ig:';
const CANCEL_PREFIX = 'cancel:';
const MAX_HEIGHT = 4320;

export function formatCallbackData(
  mediaId: string,
  selection: MediaSelection,
  provider: 'youtube' | 'instagram' = 'youtube',
): string {
  const prefix = provider === 'instagram' ? INSTAGRAM_PREFIX : FORMAT_PREFIX;
  if (selection.kind === 'audio') return `${prefix}${mediaId}:a`;
  if (selection.kind === 'video_default') return `${prefix}${mediaId}:v`;
  return `${prefix}${mediaId}:v:${selection.height}`;
}

export function cancelCallbackData(taskId: string): string {
  return `${CANCEL_PREFIX}${taskId}`;
}

function parseHeight(rawHeight: string | undefined): number | null {
  if (!rawHeight || !/^\d{1,4}$/.test(rawHeight)) return null;
  const height = Number(rawHeight);
  if (height < 1 || height > MAX_HEIGHT) return null;
  return height;
}

export function parseCallbackData(data: string): CallbackAction | null {
  if (data.startsWith(FORMAT_PREFIX)) {
    const parts = data.slice(FORMAT_PREFIX.length).split(':');
    const videoId = parts[0] ?? '';
    if (!VIDEO_ID_PATTERN.test(videoId)) return null;
    if (parts.length === 2 && parts[1] === 'a') {
      return { kind: 'format', videoId, selection: { kind: 'audio' } };
    }
    if (parts.length === 3 && parts[1] === 'v') {
      const height = parseHeight(parts[2]);
      if (height === null) return null;
      return { kind: 'format', videoId, selection: { kind: 'video', height } };
    }
    return null;
  }

  if (data.startsWith(INSTAGRAM_PREFIX)) {
    const parts = data.slice(INSTAGRAM_PREFIX.length).split(':');
    const shortcode = parts[0] ?? '';
    if (!INSTAGRAM_SHORTCODE_PATTERN.test(shortcode)) return null;
    if (parts.length === 2 && parts[1] === 'a') {
      return { kind: 'instagram_format', shortcode, selection: { kind: 'audio' } };
    }
    if (parts.length === 2 && parts[1] === 'v') {
      return { kind: 'instagram_format', shortcode, selection: { kind: 'video_default' } };
    }
    if (parts.length === 3 && parts[1] === 'v') {
      const height = parseHeight(parts[2]);
      if (height === null) return null;
      return { kind: 'instagram_format', shortcode, selection: { kind: 'video', height } };
    }
    return null;
  }

  if (data.startsWith(CANCEL_PREFIX)) {
    const taskId = data.slice(CANCEL_PREFIX.length);
    if (!TASK_ID_PATTERN.test(taskId)) return null;
    return { kind: 'cancel', taskId };
  }

  return null;
}
