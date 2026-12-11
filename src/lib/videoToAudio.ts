/**
 * Pulls the audio track out of a video, entirely in the browser.
 *
 * The track is copied (not re-encoded) whenever the container allows it, so it
 * is fast and lossless. The video's own timeline is kept (`trim.start: 0`), so
 * transcript timestamps made from this audio also line up with the video.
 */
export async function extractAudio(
  video: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<File> {
  // Loaded on demand so people who never upload video don't download it.
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    WebMOutputFormat,
  } = await import('mediabunny');

  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(video) });
  try {
    const track = await input.getPrimaryAudioTrack().catch(() => {
      throw new Error('No se pudo leer ese vídeo. Prueba con un MP4 o WebM.');
    });
    if (!track) throw new Error('Ese vídeo no tiene sonido, así que no hay nada que transcribir.');

    // Opus and Vorbis belong in WebM; everything else goes to M4A.
    const codec = await track.getCodec();
    const webm = codec === 'opus' || codec === 'vorbis';
    const target = new BufferTarget();
    const output = new Output({
      format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(),
      target,
    });
    const conversion = await Conversion.init({
      input,
      output,
      video: { discard: true },
      trim: { start: 0 },
    });
    if (!conversion.isValid) {
      throw new Error('Este navegador no puede sacar el audio de ese vídeo.');
    }
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const cancel = () => void conversion.cancel();
    signal?.addEventListener('abort', cancel);
    conversion.onProgress = (p) => onProgress?.(p);
    try {
      await conversion.execute();
    } finally {
      signal?.removeEventListener('abort', cancel);
    }

    if (!target.buffer) throw new Error('No se pudo extraer el audio.');
    const name = video.name.replace(/\.[^.]+$/, '');
    return new File([target.buffer], `${name}.${webm ? 'webm' : 'm4a'}`, {
      type: webm ? 'audio/webm' : 'audio/mp4',
    });
  } finally {
    input.dispose();
  }
}
