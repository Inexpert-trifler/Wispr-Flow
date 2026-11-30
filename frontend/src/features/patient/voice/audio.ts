// Decode the browser's native recording format and send a bounded mono PCM clip.
const rate = 16000;
export async function speechWav(clip: Blob): Promise<Blob> {
  if (!clip.size || clip.size > 16 * 1024 * 1024) throw new Error('Choose a short recording of up to one minute.');
  const context = new OfflineAudioContext(1, 1, rate);
  const decoded = await context.decodeAudioData(await clip.arrayBuffer());
  if (decoded.duration < 0.25 || decoded.duration > 61) throw new Error('Please record between one second and one minute.');
  const length = Math.min(decoded.length, rate * 60);
  const wave = new ArrayBuffer(44 + length * 2);
  const header = new DataView(wave);
  function label(offset: number, text: string) {
    for (let i = 0; i < text.length; i++) header.setUint8(offset + i, text.charCodeAt(i));
  }
  label(0, 'RIFF'); header.setUint32(4, wave.byteLength - 8, true);
  label(8, 'WAVE'); label(12, 'fmt '); header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); header.setUint16(22, 1, true);
  header.setUint32(24, rate, true); header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true); header.setUint16(34, 16, true);
  label(36, 'data'); header.setUint32(40, length * 2, true);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, n) => decoded.getChannelData(n));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    let sample = 0;
    for (const channel of channels) sample += channel[i];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    peak = Math.max(peak, Math.abs(sample));
    header.setInt16(44 + 2 * i, Math.round(sample * 32767), true);
  }
  if (peak < 0.002) throw new Error('The microphone picked up silence. Check the selected microphone and try again.');
  return new Blob([wave], { type: 'audio/wav' });
}
