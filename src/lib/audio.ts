import {
  ADTS,
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  type MetadataTags,
  MP3,
  MP4,
  Mp3OutputFormat,
  Mp4OutputFormat,
  MPEG_TS,
  Output,
} from "mediabunny";
import type { AudioTags } from "../../shared/types";
import { fetchMedia } from "./fetch-media";

/** What music players show about a file. */
export interface AudioDetails extends AudioTags {
  /** Link to where the sound is from. */
  comment?: string;
  /** A JPEG file. */
  cover?: Blob;
}

/** Copies the sound from a video or sound file into a file of its own. It isn't re-encoded, so it's fast and lossless. */
export async function extractAudio(file: Blob, details: AudioDetails): Promise<Blob> {
  using input = new Input({ source: new BlobSource(file), formats: [MP4, MPEG_TS, MP3, ADTS] });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error("This video has no sound.");
  const codec = await track.getCodec();
  if (!codec) throw new Error("This sound’s format isn’t supported.");

  // Few players expect MP3 sound inside an M4A file, so it stays an MP3 file.
  const isMp3 = codec === "mp3";
  const target = new BufferTarget();
  const format = isMp3 ? new Mp3OutputFormat() : new Mp4OutputFormat({ fastStart: "in-memory" });
  const output = new Output({ format, target });
  const source = new EncodedAudioPacketSource(codec);
  output.addAudioTrack(source);
  output.setMetadataTags(await toMetadata(details));
  await output.start();

  // Videos that were split into many files don't start at zero.
  const start = Math.max(0, await track.getFirstTimestamp());
  const decoderConfig = (await track.getDecoderConfig()) ?? undefined;
  for await (const packet of new EncodedPacketSink(track).packets()) {
    await source.add(start ? packet.clone({ timestamp: packet.timestamp - start }) : packet, { decoderConfig });
  }
  source.close();
  await output.finalize();
  return new Blob([target.buffer!], { type: isMp3 ? "audio/mpeg" : "audio/mp4" });
}

async function toMetadata({ title, artist, album, year, comment, cover }: AudioDetails): Promise<MetadataTags> {
  return {
    title,
    artist,
    album,
    date: year ? new Date(Date.UTC(year, 0)) : undefined,
    comment,
    images: cover && [{ data: new Uint8Array(await cover.arrayBuffer()), mimeType: cover.type, kind: "coverFront" }],
  };
}

/** Gets a picture as a JPEG, which every player can show. Returns nothing if it can't be loaded: files work without. */
export async function loadCover(url: string, isSquare: boolean, signal: AbortSignal): Promise<Blob | undefined> {
  try {
    const response = await fetchMedia(url, { signal });
    if (!response.ok) return;
    const picture = await createImageBitmap(await response.blob());
    const side = Math.min(picture.width, picture.height);
    const width = isSquare ? side : picture.width;
    const height = isSquare ? side : picture.height;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d")!.drawImage(picture, (width - picture.width) / 2, (height - picture.height) / 2);
    picture.close();
    return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? undefined), "image/jpeg", 0.9));
  } catch {
    signal.throwIfAborted();
  }
}
