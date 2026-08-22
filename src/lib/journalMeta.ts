/**
 * "15 min read · 12 min listen" for journal entries.
 *
 * Both numbers are worked out at build time, so they can appear on the
 * index and tag pages too — not just on a post where the <audio> element
 * exists and could report its own duration to the browser.
 *
 * Reading time comes from the markdown body. Listen time comes from the
 * audio file itself: the container header is parsed directly (no
 * dependency, no ffmpeg) for the formats this site actually serves.
 * Anything unparseable returns null and the label is simply left off.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Unhurried, reflective prose — not skimming speed. */
const WORDS_PER_MINUTE = 200;

const AUDIO_DIR = path.join(process.cwd(), 'public', 'journal-audio');

/** Word count of a markdown body, ignoring syntax that isn't read aloud. */
export function countWords(markdown: string): number {
  const text = (markdown ?? '')
    .replace(/```[\s\S]*?```/g, ' ') // fenced code
    .replace(/`[^`]*`/g, ' ') // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links → their text
    .replace(/<[^>]+>/g, ' ') // raw html
    .replace(/^[>#\-*+\s]+/gm, ' '); // list bullets, headings, quotes
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return words ? words.length : 0;
}

export function readingMinutes(body: string | undefined): number {
  return Math.max(1, Math.round(countWords(body ?? '') / WORDS_PER_MINUTE));
}

/* ---------- audio duration, straight out of the container ---------- */

/** MPEG-4 family (.m4a/.mp4/.m4b): the mvhd atom carries timescale + duration. */
function mp4Seconds(buf: Buffer): number | null {
  const i = buf.indexOf('mvhd', 0, 'latin1');
  if (i < 0) return null;
  const version = buf[i + 4];
  try {
    if (version === 1) {
      const timescale = buf.readUInt32BE(i + 24);
      const duration = Number(buf.readBigUInt64BE(i + 28));
      return timescale ? duration / timescale : null;
    }
    const timescale = buf.readUInt32BE(i + 16);
    const duration = buf.readUInt32BE(i + 20);
    return timescale ? duration / timescale : null;
  } catch {
    return null;
  }
}

const MPEG_BITRATES_V1_L3 = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
];
const MPEG_BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const SAMPLE_RATES: Record<number, number[]> = {
  3: [44100, 48000, 32000], // MPEG-1
  2: [22050, 24000, 16000], // MPEG-2
  0: [11025, 12000, 8000], // MPEG-2.5
};

/** .mp3: prefer the Xing/Info frame count, fall back to a CBR estimate. */
function mp3Seconds(buf: Buffer): number | null {
  let start = 0;
  if (buf.slice(0, 3).toString('latin1') === 'ID3') {
    // ID3v2 size is synchsafe: 7 bits per byte
    start =
      10 + ((buf[6] & 0x7f) << 21) + ((buf[7] & 0x7f) << 14) + ((buf[8] & 0x7f) << 7) + (buf[9] & 0x7f);
  }
  for (let i = start; i < Math.min(buf.length - 4, start + 200000); i++) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) continue;
    const versionBits = (buf[i + 1] >> 3) & 0x03;
    const layerBits = (buf[i + 1] >> 1) & 0x03;
    if (layerBits !== 0x01) continue; // layer III only
    const bitrateIdx = (buf[i + 2] >> 4) & 0x0f;
    const rateIdx = (buf[i + 2] >> 2) & 0x03;
    const rates = SAMPLE_RATES[versionBits];
    if (!rates || rateIdx === 3 || bitrateIdx === 0 || bitrateIdx === 15) continue;
    const sampleRate = rates[rateIdx];
    const kbps = (versionBits === 3 ? MPEG_BITRATES_V1_L3 : MPEG_BITRATES_V2_L3)[bitrateIdx];
    if (!sampleRate || !kbps) continue;
    const samplesPerFrame = versionBits === 3 ? 1152 : 576;

    // Xing/Info sits inside the first frame and gives an exact frame count,
    // which is the only reliable answer for a variable-bitrate file.
    const tagAt = buf.indexOf('Xing', i, 'latin1');
    const infoAt = buf.indexOf('Info', i, 'latin1');
    const xing = [tagAt, infoAt].filter((x) => x > 0 && x < i + 200).sort((a, b) => a - b)[0];
    if (xing) {
      const flags = buf.readUInt32BE(xing + 4);
      if (flags & 0x01) {
        const frames = buf.readUInt32BE(xing + 8);
        return (frames * samplesPerFrame) / sampleRate;
      }
    }
    return ((buf.length - i) * 8) / (kbps * 1000);
  }
  return null;
}

/** .wav: data chunk size ÷ byte rate. */
function wavSeconds(buf: Buffer): number | null {
  const fmt = buf.indexOf('fmt ', 0, 'latin1');
  const data = buf.indexOf('data', 0, 'latin1');
  if (fmt < 0 || data < 0) return null;
  try {
    const byteRate = buf.readUInt32BE ? buf.readUInt32LE(fmt + 16) : 0;
    const dataSize = buf.readUInt32LE(data + 4);
    return byteRate ? dataSize / byteRate : null;
  } catch {
    return null;
  }
}

/** Duration in seconds of a file in public/journal-audio/, or null. */
export function audioSeconds(file: string | undefined): number | null {
  if (!file) return null;
  let buf: Buffer;
  try {
    buf = fs.readFileSync(path.join(AUDIO_DIR, file));
  } catch {
    return null; // file not there yet — just don't advertise a listen time
  }
  const ext = path.extname(file).toLowerCase();
  const seconds =
    ext === '.mp3'
      ? mp3Seconds(buf)
      : ext === '.wav'
        ? wavSeconds(buf)
        : ext === '.m4a' || ext === '.mp4' || ext === '.m4b' || ext === '.aac'
          ? mp4Seconds(buf)
          : null;
  return seconds && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export interface JournalMeta {
  /** e.g. "15 min read" */
  read: string;
  /** e.g. "12 min listen", or null when the entry has no voice note */
  listen: string | null;
}

/** The one call the pages make. */
export function journalMeta(body: string | undefined, audio?: string): JournalMeta {
  const secs = audioSeconds(audio);
  return {
    read: `${readingMinutes(body)} min read`,
    listen: secs ? `${Math.max(1, Math.round(secs / 60))} min listen` : null,
  };
}
