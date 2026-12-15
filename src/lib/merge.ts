import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  type EncodedPacket,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MP4,
  MPEG_TS,
  Mp4OutputFormat,
  Output,
} from "mediabunny";

/**
 * Puts separate video and audio files into one MP4. Without an audio file, sound comes from the video file. Nothing is re-encoded, so it's fast and lossless.
 */
export async function mergeTracks(videoFile: Blob, audioFile?: Blob): Promise<Blob> {
  using videoInput = open(videoFile);
  using audioInput = audioFile && open(audioFile);
  const video = await videoInput.getPrimaryVideoTrack();
  const audio = await (audioInput ?? videoInput).getPrimaryAudioTrack();
  const videoCodec = await video?.getCodec();
  const audioCodec = await audio?.getCodec();
  if (!video || !videoCodec || (audioFile && !audioCodec)) throw new Error("This video’s format isn’t supported.");

  // Videos that were split into many files don't start at zero, which would leave a blank moment at the start.
  const starts = await Promise.all([video.getFirstTimestamp(), audio?.getFirstTimestamp() ?? Infinity]);
  const start = Math.max(0, Math.min(...starts));
  const fromZero = (packet: EncodedPacket) =>
    start ? packet.clone({ timestamp: packet.timestamp - start }) : packet;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });

  const videoSource = new EncodedVideoPacketSource(videoCodec);
  output.addVideoTrack(videoSource, { rotation: await video.getRotation() });
  const audioSource = audioCodec && new EncodedAudioPacketSource(audioCodec);
  if (audioSource) output.addAudioTrack(audioSource);
  await output.start();

  async function copyVideo() {
    const decoderConfig = (await video!.getDecoderConfig()) ?? undefined;
    for await (const packet of new EncodedPacketSink(video!).packets()) {
      await videoSource.add(fromZero(packet), { decoderConfig });
    }
    videoSource.close();
  }

  async function copyAudio() {
    if (!audio || !audioSource) return;
    const decoderConfig = (await audio.getDecoderConfig()) ?? undefined;
    for await (const packet of new EncodedPacketSink(audio).packets()) {
      await audioSource.add(fromZero(packet), { decoderConfig });
    }
    audioSource.close();
  }

  await Promise.all([copyVideo(), copyAudio()]);
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/mp4" });
}

function open(file: Blob): Input {
  return new Input({ source: new BlobSource(file), formats: [MP4, MPEG_TS] });
}
