import lamejs from "lamejs";

/**
 * Web Audio API helpers for playing and downloading 24kHz PCM 16-bit audio from Gemini TTS
 */

/**
 * Convert raw base64-encoded PCM (16-bit, mono, little-endian) to an MP3 Blob using lamejs.
 */
export function pcmToMp3Blob(base64: string, sampleRate = 24000): Blob {
  try {
    const binary = atob(base64);
    const len = binary.length;
    
    // Each 16-bit sample is 2 bytes
    const numSamples = len / 2;
    const int16Samples = new Int16Array(numSamples);
    
    // We parse the raw bytes into a standard 16-bit Int16Array
    const buffer = new ArrayBuffer(len);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    
    for (let i = 0; i < numSamples; i++) {
      int16Samples[i] = view.getInt16(i * 2, true);
    }
    
    // Support nested exports defensively
    const Mp3Encoder = (lamejs as any).Mp3Encoder || (lamejs as any).default?.Mp3Encoder;
    if (!Mp3Encoder) {
      throw new Error("Mp3Encoder not found in lamejs module imports.");
    }
    
    // Mono channels = 1, sampleRate, compression bitrate = 128 kbps
    const mp3encoder = new Mp3Encoder(1, sampleRate, 128);
    const mp3Chunks: any[] = [];
    
    // lamejs expects raw Int16Array for mono encoding
    const mp3Chunk = mp3encoder.encodeBuffer(int16Samples);
    if (mp3Chunk && mp3Chunk.length > 0) {
      mp3Chunks.push(mp3Chunk);
    }
    
    // Flush remaining buffer
    const mp3Flush = mp3encoder.flush();
    if (mp3Flush && mp3Flush.length > 0) {
      mp3Chunks.push(mp3Flush);
    }
    
    return new Blob(mp3Chunks, { type: "audio/mp3" });
  } catch (error) {
    console.error("MP3 encoding failed, falling back to WAV converter:", error);
    // Graceful fallback to WAV if MP3 encoder has any issues
    return pcmToWavBlob(base64, sampleRate);
  }
}

/**
 * Triggers a browser download for an MP3 file.
 */
export function downloadMp3File(base64: string, filename: string, sampleRate = 24000) {
  try {
    const blob = pcmToMp3Blob(base64, sampleRate);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("MP3 download trigger failed:", error);
  }
}

/**
 * Play a raw, base64-encoded 16-bit little-endian PCM stream in the browser.
 */

/**
 * Play a raw, base64-encoded 16-bit little-endian PCM stream in the browser.
 */
export function playPcmBase64(
  base64: string, 
  sampleRate = 24000,
  onEnded?: () => void
): { stop: () => void; context: AudioContext } | null {
  try {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    
    // Each 16-bit sample is 2 bytes
    const numSamples = len / 2;
    const floatSamples = new Float32Array(numSamples);
    const view = new DataView(bytes.buffer);
    
    for (let i = 0; i < numSamples; i++) {
      // getInt16(byteOffset, littleEndian = true)
      floatSamples[i] = view.getInt16(i * 2, true) / 32768.0;
    }
    
    const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtxClass) {
      console.error("AudioContext not supported in this browser.");
      return null;
    }
    
    const audioCtx = new AudioCtxClass();
    const audioBuffer = audioCtx.createBuffer(1, numSamples, sampleRate);
    audioBuffer.copyToChannel(floatSamples, 0);
    
    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioCtx.destination);
    
    if (onEnded) {
      source.onended = () => {
        onEnded();
      };
    }
    
    source.start(0);
    
    return {
      stop: () => {
        try {
          source.stop();
          audioCtx.close();
        } catch (e) {
          // already stopped or closed
        }
      },
      context: audioCtx
    };
  } catch (err) {
    console.error("PCM playback failed:", err);
    return null;
  }
}

/**
 * Convert raw base64-encoded PCM (16-bit, mono, little-endian) to a standard WAV Blob.
 */
export function pcmToWavBlob(base64: string, sampleRate = 24000): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const buffer = new ArrayBuffer(44 + len);
  const view = new DataView(buffer);
  
  const writeString = (view: DataView, offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };
  
  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + len, true);
  /* WAVE identifier */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (1 = PCM) */
  view.setUint16(20, 1, true);
  /* channel count (1 = Mono) */
  view.setUint16(22, 1, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * 2, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, 2, true);
  /* bits per sample */
  view.setUint16(34, 16, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk length */
  view.setUint32(40, len, true);
  
  // Copy PCM samples
  for (let i = 0; i < len; i++) {
    view.setUint8(44 + i, binary.charCodeAt(i));
  }
  
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Triggers a browser download for a WAV blob.
 */
export function downloadWavFile(base64: string, filename: string, sampleRate = 24000) {
  try {
    const blob = pcmToWavBlob(base64, sampleRate);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("WAV download trigger failed:", error);
  }
}
