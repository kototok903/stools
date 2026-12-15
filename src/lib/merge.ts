import {
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
} from "mediabunny";

/** Puts separate video and audio files into one MP4. Nothing is re-encoded, so it's fast and lossless. */
export async function mergeTracks(videoFile: Blob, audioFile?: Blob): Promise<Blob> {
  using videoInput = open(videoFile);
  using audioInput = audioFile && open(audioFile);
  const video = await videoInput.getPrimaryVideoTrack();
  const audio = await audioInput?.getPrimaryAudioTrack();
  const videoCodec = await video?.getCodec();
  const audioCodec = await audio?.getCodec();
  if (!video || !videoCodec || (audioFile && !audioCodec)) throw new Error("This video’s format isn’t supported.");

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
      await videoSource.add(packet, { decoderConfig });
    }
    videoSource.close();
  }

  async function copyAudio() {
    if (!audio || !audioSource) return;
    const decoderConfig = (await audio.getDecoderConfig()) ?? undefined;
    for await (const packet of new EncodedPacketSink(audio).packets()) {
      await audioSource.add(packet, { decoderConfig });
    }
    audioSource.close();
  }

  await Promise.all([copyVideo(), copyAudio()]);
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/mp4" });
}

function open(file: Blob): Input {
  return new Input({ source: new BlobSource(file), formats: [MP4] });
}
