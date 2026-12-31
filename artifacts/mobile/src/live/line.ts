/**
 * A sound line that listens and speaks at once, with the phone's own echo removal, so the agent can be talked over.
 * Only a built app has it; Expo Go, and Android before 12, take turns instead (voice.ts).
 */
import { Platform, TurboModuleRegistry } from 'react-native';
import type * as AudioApi from 'react-native-audio-api';

const RATE = 16000;
const api: typeof AudioApi | null = (() => {
  if (Platform.OS === 'web' || (Platform.OS === 'android' && Number(Platform.Version) < 31) || !TurboModuleRegistry.get('AudioAPIModule')) return null;
  try {
    return require('react-native-audio-api') as typeof AudioApi;
  } catch {
    return null;
  }
})();
/** Whether this phone can hear the person while the agent speaks. */
export const TALK_OVER = api !== null;

/** Samples from -1 to 1 as 16-bit sound. */
function toBytes(samples: Float32Array): Uint8Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i]!)) * 32767;
  return new Uint8Array(out.buffer);
}

export class VoiceLine {
  private recorder?: AudioApi.AudioRecorder;
  private sound?: AudioApi.AudioContext;
  private calls?: { remove: () => void };
  private playing = new Set<AudioApi.AudioBufferSourceNode>();
  private waiting: Uint8Array[] = [];
  private clock = 0;
  /** `spoke`: whether it is being heard now. */
  constructor(private spoke: (now: boolean) => void) {}
  get audible() {
    return this.playing.size > 0;
  }

  /** `lost`: a phone call, or another app, took the sound. */
  async open(hear: (sound: Uint8Array) => void, lost: () => void) {
    const { AudioManager, AudioContext, AudioRecorder } = api!;
    const wired = Platform.OS === 'android' && (await AudioManager.getDevicesInfo()).availableOutputs.some((x) => /Wired|USB Headset/.test(x.category));
    AudioManager.setSystemOptions({
      ios: { category: 'playAndRecord', mode: 'voiceChat', options: ['defaultToSpeaker', 'allowBluetoothHFP'], notifyOthersOnDeactivation: true },
      android: { mode: 'inCommunication', communicationDevice: wired ? 'systemDefault' : 'speaker' },
    });
    await AudioManager.setAudioSessionActivity(true);
    if (Platform.OS === 'ios') AudioManager.observeAudioInterruptions(true);
    this.calls = AudioManager.addSystemEventListener('interruption', (e) => {
      if (e.type === 'began') lost();
    });
    const sound = new AudioContext({ sampleRate: RATE, androidOutputProfile: 'voiceCommunication' });
    this.sound = sound;
    const recorder = (this.recorder = new AudioRecorder({ androidInputPreset: 'voiceCommunication', iosVoiceProcessing: true }));
    recorder.onError(lost);
    const heard = recorder.onAudioReady({ sampleRate: RATE, bufferLength: RATE / 10, channelCount: 1 }, ({ buffer }) => hear(toBytes(buffer.getChannelData(0))));
    if (heard.status === 'error') throw new Error(heard.message);
    const started = await recorder.start();
    if (started.status === 'error') throw new Error(started.message);
    await sound.resume();
    for (const part of this.waiting.splice(0)) this.play(part);
  }

  /** The next piece of 16-bit sound, right after the one before. */
  play(part: Uint8Array) {
    const sound = this.sound;
    if (!sound || sound.state !== 'running') {
      this.waiting.push(part);
      return;
    }
    const samples = Float32Array.from(new Int16Array(part.buffer, part.byteOffset, part.byteLength >> 1), (n) => n / 32768);
    if (!samples.length) return;
    const buffer = sound.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    const source = sound.createBufferSource();
    source.buffer = buffer;
    source.connect(sound.destination);
    const at = Math.max(sound.currentTime + 0.03, this.clock);
    this.clock = at + samples.length / RATE;
    if (!this.playing.size) this.spoke(true);
    this.playing.add(source);
    source.onended = () => {
      this.playing.delete(source);
      if (!this.playing.size) this.spoke(false);
    };
    source.start(at);
  }

  /** Silent at once. */
  hush() {
    this.waiting = [];
    this.clock = 0;
    for (const source of this.playing) {
      source.onended = null;
      source.stop();
    }
    this.playing.clear();
  }

  async close() {
    const { recorder, sound } = this;
    this.recorder = undefined;
    this.sound = undefined;
    this.calls?.remove();
    this.calls = undefined;
    // Each part is let go even when another fails, or the phone would keep its microphone on.
    const parts: (() => unknown)[] = [
      () => this.hush(),
      () => recorder?.clearOnAudioReady(),
      () => recorder?.clearOnError(),
      () => recorder?.stop(),
      () => sound?.close(),
      () => api!.AudioManager.observeAudioInterruptions(false),
      () => api!.AudioManager.setAudioSessionActivity(false),
    ];
    for (const part of parts) {
      try {
        await part();
      } catch {
        // Already closed.
      }
    }
  }
}
