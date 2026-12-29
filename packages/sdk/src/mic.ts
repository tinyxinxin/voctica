export async function createMicRecorder(onChunk: (chunk: ArrayBuffer) => void): Promise<{ stop: () => Promise<Blob>; cancel: () => void }> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("microphone_not_supported");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
  const recorder = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) {
      chunks.push(e.data);
      void e.data.arrayBuffer().then(onChunk);
    }
  };
  recorder.start();
  return {
    async stop() {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
      stream.getTracks().forEach((t) => t.stop());
      return new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
    },
    cancel() {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
      stream.getTracks().forEach((t) => t.stop());
    }
  };
}
