/**
 * The voice of the Live Agent and the Assistant on a phone: the microphone to words, and its answers spoken. It can only listen and speak;
 * what a reply means, and every change, stays with the screen. A phone cannot record while it plays, so the
 * microphone rests while the agent talks.
 */
import { createAudioPlayer, getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream, type AudioPlayer, type AudioStream, type AudioStreamBuffer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { action } from '@/src/api/live';

export type Phase = 'off' | 'connecting' | 'listening' | 'speaking' | 'hearing' | 'muted';
/** `allowed`: it was refused the microphone, and has it now. */
export type StopReason = 'off' | 'unavailable' | 'denied' | 'allowed' | 'idle' | 'limit' | 'hidden';
/** The task on screen. `key` is empty while nothing may be answered; `receive` gets what was said. */
export type Turn = { key: string; taskId: string; receive: (words: string) => void; pause: () => void };

/** The app's own page in the phone's settings, where a refused microphone is allowed. */
export const openPhoneSettings = () => void Linking.openSettings().catch(() => undefined);

const RATE = 16000;
const IDLE_MS = 90_000;
const LIMIT_MS = 600_000;
const CONNECT_MS = 25_000;
const SILENCE_MS = 250;
const SPOKEN_MAX = 550;
/** The voice the web's Live Agent speaks with. */
const VOICE = 'EXAVITQu4vr4xnSDxMaL';

const toBase64 = (bytes: Uint8Array) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (x) => x.charCodeAt(0));
/** Some phones only record at their own speed. */
function atRate(data: ArrayBuffer, rate: number): Uint8Array {
  if (rate === RATE) return new Uint8Array(data);
  const from = new Int16Array(data);
  const to = new Int16Array(Math.floor((from.length * RATE) / rate));
  for (let i = 0; i < to.length; i++) to[i] = from[Math.floor((i * rate) / RATE)]!;
  return new Uint8Array(to.buffer);
}
function wav(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((n, x) => n + x.length, 0);
  const out = new Uint8Array(44 + size);
  const view = new DataView(out.buffer);
  const word = (at: number, s: string) => [...s].forEach((x, i) => view.setUint8(at + i, x.charCodeAt(0)));
  word(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, size, true);
  let at = 44;
  for (const x of chunks) {
    out.set(x, at);
    at += x.length;
  }
  return out;
}

type Events = { token: (stream: 'listen' | 'speak') => Promise<string>; turn: () => string; phase: (p: Phase) => void; caption: (s: string) => void; reply: (s: string) => void; closed: (why: StopReason) => void };

class Session {
  private input?: WebSocket;
  private output?: WebSocket;
  private player?: AudioPlayer;
  private file?: File;
  private connected = false;
  /** The phone's own microphone question is on screen. */
  asking = false;
  private disposed = false;
  private wantMic = false;
  private micOn = false;
  private muted = false;
  private micWork: Promise<void> = Promise.resolve();
  /** The turn that was on screen when the person began to talk. */
  private heard: string | null = null;
  private speech = 0;
  private pending = '';
  private idle?: ReturnType<typeof setTimeout>;
  private life?: ReturnType<typeof setTimeout>;
  private speaking?: ReturnType<typeof setTimeout>;
  private silence?: ReturnType<typeof setInterval>;
  constructor(
    private mic: AudioStream,
    private on: Events,
  ) {}

  /** Android reports the app as in the background while its permission question is up, so it is asked only when needed. */
  private async allowed() {
    if ((await getRecordingPermissionsAsync()).granted) return true;
    if (this.disposed) return false;
    this.asking = true;
    try {
      return (await requestRecordingPermissionsAsync()).granted;
    } finally {
      this.asking = false;
    }
  }

  async open() {
    this.on.phase('connecting');
    this.idle = setTimeout(() => this.close('unavailable'), CONNECT_MS);
    try {
      if (!(await this.allowed())) return this.close('denied');
      if (this.disposed) return;
      const token = await this.on.token('listen');
      if (this.disposed) return;
      const query = `token=${encodeURIComponent(token)}&model_id=scribe_v2_realtime&audio_format=pcm_16000&commit_strategy=vad&vad_silence_threshold_secs=1.2`;
      const input = (this.input = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${query}`));
      input.onclose = input.onerror = () => this.close('unavailable');
      input.onmessage = (e) => this.words(String(e.data));
    } catch {
      this.close('unavailable');
    }
  }

  private words(raw: string) {
    if (this.disposed) return;
    let message: { message_type?: string; text?: string };
    try {
      message = JSON.parse(raw) as typeof message;
    } catch {
      return this.close('unavailable');
    }
    const said = message.text?.trim();
    switch (message.message_type) {
      case 'session_started':
        if (this.connected) return;
        this.connected = true;
        this.touch();
        this.life = setTimeout(() => this.close('limit'), LIMIT_MS);
        // The line closes when nothing comes in, so it hears silence while the microphone rests.
        this.silence = setInterval(() => {
          if (!this.micOn) this.send(new Uint8Array((RATE * 2 * SILENCE_MS) / 1000));
        }, SILENCE_MS);
        if (this.pending) this.say(this.pending);
        else this.listen();
        return;
      case 'partial_transcript':
        // Words that were still on their way when the agent began to talk are not an answer to it.
        // While an answer is being worked out, sounds in the room are not one either.
        if (!said || !this.wantMic || (this.heard === null && !this.on.turn())) return;
        this.heard ??= this.on.turn();
        this.touch();
        this.on.phase('hearing');
        this.on.caption(said);
        return;
      case 'committed_transcript': {
        const turn = this.heard;
        this.heard = null;
        this.on.caption('');
        if (!this.wantMic) return;
        this.on.phase('listening');
        if (said && turn && turn === this.on.turn()) this.on.reply(said);
        return;
      }
      default:
        this.close('unavailable');
    }
  }

  hear({ data, sampleRate }: AudioStreamBuffer) {
    if (this.wantMic) this.send(atRate(data, sampleRate));
  }
  private send(audio: Uint8Array) {
    if (!this.connected || this.disposed || this.input?.readyState !== 1) return;
    this.input.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: toBase64(audio), sample_rate: RATE, commit: false }));
  }
  /** One at a time: a microphone still starting must not be stopped halfway. */
  private setMic(on: boolean): Promise<void> {
    this.wantMic = on;
    this.micWork = this.micWork.then(async () => {
      if (this.wantMic === this.micOn) return;
      if (this.wantMic) {
        await this.mic.start();
        this.micOn = true;
        if (!this.disposed) return;
      }
      this.micOn = false;
      this.mic.stop();
    }).catch(() => {
      this.micOn = false;
      if (this.wantMic) this.close('unavailable');
    });
    return this.micWork;
  }
  private listen() {
    if (this.disposed || !this.connected) return;
    this.on.phase(this.muted ? 'muted' : 'listening');
    void this.setMic(!this.muted);
  }
  /** The microphone off, with the line kept open: it can still speak, and hears again at once. */
  mute(on: boolean) {
    this.muted = on;
    this.heard = null;
    this.on.caption('');
    this.touch();
    if (!this.output && !this.player) this.listen();
  }

  touch() {
    if (!this.connected || this.disposed) return;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close('idle'), IDLE_MS);
  }
  private quiet() {
    this.speech++;
    this.pending = '';
    clearTimeout(this.speaking);
    if (this.output) {
      this.output.onclose = this.output.onerror = this.output.onmessage = null;
      this.output.close();
      this.output = undefined;
    }
    this.player?.remove();
    this.player = undefined;
    try {
      if (this.file?.exists) this.file.delete();
    } catch {
      // A leftover sound file is in the phone's own cache, which it clears.
    }
    this.file = undefined;
  }
  interrupt() {
    this.quiet();
    this.heard = null;
    this.on.caption('');
    this.listen();
  }

  say(text: string) {
    if (this.disposed || !text || this.heard !== null) return;
    this.quiet();
    if (!this.connected) {
      this.pending = text;
      return;
    }
    const mine = this.speech;
    const failed = () => {
      if (mine === this.speech) this.close('unavailable');
    };
    this.on.phase('speaking');
    this.speaking = setTimeout(failed, CONNECT_MS);
    const resting = this.setMic(false);
    void (async () => {
      const token = await this.on.token('speak');
      if (mine !== this.speech) return;
      const socket = (this.output = new WebSocket(`wss://api.elevenlabs.io/v1/text-to-speech/${VOICE}/stream-input?single_use_token=${encodeURIComponent(token)}&model_id=eleven_flash_v2_5&output_format=pcm_16000`));
      const sound: Uint8Array[] = [];
      let whole = false;
      socket.onopen = () => {
        for (const part of [' ', text.slice(0, SPOKEN_MAX) + ' ', '']) socket.send(JSON.stringify({ text: part }));
      };
      socket.onclose = socket.onerror = () => {
        if (!whole) failed();
      };
      socket.onmessage = (e) => {
        if (mine !== this.speech) return;
        try {
          const message = JSON.parse(String(e.data)) as { audio?: string; isFinal?: boolean; error?: unknown };
          if (message.error) return failed();
          if (message.audio) sound.push(fromBase64(message.audio));
          if (!message.isFinal) return;
          whole = true;
          clearTimeout(this.speaking);
          socket.close();
          void resting.then(() => this.play(sound, mine)).catch(failed);
        } catch {
          failed();
        }
      };
    })().catch(failed);
  }
  private async play(sound: Uint8Array[], mine: number) {
    if (mine !== this.speech) return;
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'doNotMix' });
    if (mine !== this.speech) return;
    const file = (this.file = new File(Paths.cache, `live-agent-${Date.now()}.wav`));
    file.create({ overwrite: true });
    file.write(wav(sound));
    const player = (this.player = createAudioPlayer({ uri: file.uri }));
    player.addListener('playbackStatusUpdate', (status) => {
      if (mine !== this.speech || !status.didJustFinish) return;
      this.quiet();
      this.touch();
      this.listen();
    });
    player.play();
  }

  close(why: StopReason = 'off') {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.idle);
    clearTimeout(this.life);
    clearInterval(this.silence);
    this.quiet();
    if (this.input) {
      this.input.onclose = this.input.onerror = this.input.onmessage = null;
      this.input.close();
    }
    void this.setMic(false);
    this.on.closed(why);
  }
}

/** One voice session, kept from task to task. `turn` is set by the screen; `offer` gives its tokens when it is not about a task. */
export function useVoice(offer?: (stream: 'listen' | 'speak') => Promise<string>) {
  const link = useRef<Session | null>(null);
  const turn = useRef<Turn | null>(null);
  const [phase, setPhase] = useState<Phase>('off');
  const [caption, setCaption] = useState('');
  const [reason, setReason] = useState<StopReason>('off');
  const { stream } = useAudioStream({ sampleRate: RATE, channels: 1, encoding: 'int16', onBuffer: (buffer) => link.current?.hear(buffer) });

  const stop = useCallback((why: StopReason = 'off') => link.current?.close(why), []);
  const interrupt = useCallback(() => {
    link.current?.touch();
    link.current?.interrupt();
  }, []);
  const mute = useCallback((on: boolean) => link.current?.mute(on), []);
  const say = useCallback((text: string) => link.current?.say(text), []);
  const start = useCallback(
    (first: string) => {
      const task = turn.current;
      if (link.current || !task) return;
      setReason('off');
      const session: Session = new Session(stream, {
        token: offer ?? (async (kind) => (await action<{ token: string }>('start_work_voice', { taskId: turn.current?.taskId ?? task.taskId, stream: kind })).token),
        turn: () => turn.current?.key ?? '',
        phase: setPhase,
        caption: setCaption,
        reply: (words) => turn.current?.receive(words),
        closed: (why) => {
          if (link.current !== session) return;
          link.current = null;
          setCaption('');
          setPhase('off');
          setReason(why);
        },
      });
      link.current = session;
      session.say(first);
      void session.open();
    },
    [stream, offer],
  );

  useEffect(() => {
    // A phone call, or another app, always turns the microphone off.
    const away = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || link.current?.asking) return;
      if (link.current) {
        link.current.close('hidden');
        turn.current?.pause();
      }
    });
    return () => {
      away.remove();
      link.current?.close();
      link.current = null;
    };
  }, []);
  // Back from the phone's settings with the microphone allowed: the message about it goes away.
  useEffect(() => {
    if (reason !== 'denied') return;
    const back = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      getRecordingPermissionsAsync()
        .then(({ granted }) => granted && setReason((now) => (now === 'denied' ? 'allowed' : now)))
        .catch(() => undefined);
    });
    return () => back.remove();
  }, [reason]);
  return { turn, phase, caption, reason, start, stop, interrupt, mute, say };
}
export type Voice = ReturnType<typeof useVoice>;
