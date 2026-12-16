import { expect, test } from "bun:test";
import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import { extractAudio } from "./audio";

const SOUND = [1, 2, 3].map((value) => new Uint8Array([0x21, value, value, value]));

/** A video that can't be played, but is put together like a real one. */
async function makeVideo({ hasSound }: { hasSound: boolean }): Promise<Blob> {
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const video = new EncodedVideoPacketSource("vp9");
  const audio = new EncodedAudioPacketSource("aac");
  output.addVideoTrack(video);
  if (hasSound) output.addAudioTrack(audio);
  await output.start();
  await video.add(new EncodedPacket(new Uint8Array(500), "key", 0, 1), {
    decoderConfig: { codec: "vp09.00.10.08", codedWidth: 16, codedHeight: 16 },
  });
  for (const [i, data] of hasSound ? SOUND.entries() : []) {
    await audio.add(new EncodedPacket(data, "key", i * 0.02, 0.02), {
      decoderConfig: { codec: "mp4a.40.2", numberOfChannels: 2, sampleRate: 48000, description: new Uint8Array([0x11, 0x90]) },
    });
  }
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/mp4" });
}

test("keeps only the sound, exactly as it was, with details about it", async () => {
  const file = await extractAudio(await makeVideo({ hasSound: true }), {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
    year: 2001,
    comment: "https://example.com/1",
  });
  expect(file.type).toBe("audio/mp4");

  using input = new Input({ source: new BlobSource(file), formats: [MP4] });
  expect(await input.getPrimaryVideoTrack()).toBeNull();
  const packets = new EncodedPacketSink((await input.getPrimaryAudioTrack())!).packets();
  expect((await Array.fromAsync(packets)).map(({ data }) => data)).toEqual(SOUND);

  const { title, artist, album, date, comment } = await input.getMetadataTags();
  expect({ title, artist, album, comment }).toEqual({
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
    comment: "https://example.com/1",
  });
  expect(date?.getUTCFullYear()).toBe(2001);
});

test("says so when a video is silent", async () => {
  expect(extractAudio(await makeVideo({ hasSound: false }), {})).rejects.toThrow("no sound");
});
