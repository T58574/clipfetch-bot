import { InputFile, type Api } from 'grammy';
import type { AppConfig } from '../config.js';
import { ProcessTimeoutError, TaskCancelledError, TelegramSendError, describeTelegramError } from '../errors.js';
import type { MediaSelection, VideoMetadata } from '../types.js';
import type { DownloadedFile } from '../ytdlp/download.js';
import { audioPerformer, audioTitle, buildMediaCaption, findVideoDimensions, mediaFileName } from './media-info.js';
import { toTelegramSignal } from './telegram-signal.js';

export interface SendMediaOptions {
  api: Api;
  chatId: number;
  file: DownloadedFile;
  metadata: VideoMetadata;
  selection: MediaSelection;
  config: Pick<AppConfig, 'uploadTimeoutMs'>;
  signal: AbortSignal;
}

/** Отправка через облачный Bot API: лимит 50 МиБ. */
export async function sendMedia(options: SendMediaOptions): Promise<void> {
  const { api, chatId, file, metadata, selection, signal } = options;
  const timeoutSignal = AbortSignal.timeout(options.config.uploadTimeoutMs);
  const combinedSignal = AbortSignal.any([signal, timeoutSignal]);
  const caption = buildMediaCaption(metadata, selection);
  const fileName = mediaFileName(metadata, file.extension);
  const input = new InputFile(file.path, fileName);
  const telegramSignal = toTelegramSignal(combinedSignal);

  const durationSec = file.durationSec ?? metadata.durationSec;

  try {
    if (selection.kind === 'audio') {
      const performer = audioPerformer(metadata);
      await api.sendAudio(
        chatId,
        input,
        {
          caption,
          parse_mode: 'HTML',
          title: audioTitle(metadata),
          ...(performer ? { performer } : {}),
          ...(durationSec !== undefined ? { duration: durationSec } : {}),
        },
        telegramSignal,
      );
      return;
    }

    const dimensions =
      file.width !== undefined && file.height !== undefined
        ? { width: file.width, height: file.height }
        : selection.kind === 'video'
          ? findVideoDimensions(metadata, selection.height)
          : {};
    await api.sendVideo(
      chatId,
      input,
      {
        caption,
        parse_mode: 'HTML',
        supports_streaming: true,
        ...dimensions,
        ...(durationSec !== undefined ? { duration: durationSec } : {}),
      },
      telegramSignal,
    );
  } catch (error) {
    if (signal.aborted) {
      throw signal.reason instanceof Error ? signal.reason : new TaskCancelledError();
    }
    if (timeoutSignal.aborted) throw new ProcessTimeoutError(options.config.uploadTimeoutMs);
    throw new TelegramSendError(describeTelegramError(error), error);
  }
}
