/**
 * The voice of the Live Agent and the Assistant on a phone: the microphone to words, and its answers spoken. It can only listen and speak;
 * what a reply means, and every change, stays with the screen. In a built app it goes on listening while it speaks, so it
 * can be talked over; where the phone cannot do both, the microphone rests while the agent talks.
 */
import { createAudioPlayer, getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream, type AudioPlayer, type AudioStream, type AudioStreamBuffer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { action } from '@/src/api/live';
import { TALK_OVER, VoiceLine } from './line';
import { isEcho, onlyListening, onlyStop, restOf, SILENCE_SECS, takesFloor, unfinished, UNFINISHED_MS } from './turns';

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

/** One text on its way to the voice. `question`: what it answers, while that is being worked out. */
type Talk = { question: string; filler: string; words: string; queue: string[]; held: Uint8Array[]; full: boolean; ended: boolean; open: boolean; closed: boolean; complete: boolean; alive: boolean };
const newTalk = (question: string): Talk => ({ question, filler: '', words: '', queue: [], held: [], full: false, ended: false, open: false, closed: false, complete: false, alive: true });
export type SpokenAnswer = {
  /** The next sentence. */
  add: (words: string) => void;
  /** Something short to say while the answer takes long; not part of it. */
  fill: (words: string) => void;
  /** The whole answer: what was not said yet is. */
  end: (full: string) => void;
};

class Session {
  private input?: WebSocket;
  private output?: WebSocket;
  private player?: AudioPlayer;
  private file?: File;
  /** Listens while it speaks; without it the microphone rests while the agent talks. */
  private line = TALK_OVER ? new VoiceLine((now) => this.spoke(now)) : null;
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
  /** A sentence that stopped halfway, waited for. */
  private fragment?: { text: string; turn: string; timer: ReturnType<typeof setTimeout> };
  /** Began over the agent's last words, and whether it stopped the agent. */
  private late = '';
  private cut = false;
  private speech = 0;
  private talk?: Talk;
  /** An answer already spoken while it was written, so it is not said a second time. */
  private told = '';
  private last = '';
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
      const query = `token=${encodeURIComponent(token)}&model_id=scribe_v2_realtime&audio_format=pcm_16000&commit_strategy=vad&vad_silence_threshold_secs=${SILENCE_SECS}`;
      const input = (this.input = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${query}`));
      input.onclose = input.onerror = () => this.close('unavailable');
      input.onmessage = (e) => this.words(String(e.data));
    } catch {
      this.close('unavailable');
    }
  }

  /** The person can be heard now. */
  private get listens() {
    return this.wantMic && !this.muted;
  }
  private get audible() {
    return !!this.player || !!this.line?.audible;
  }

  private words(raw: string) {
    if (this.disposed) return;
    let message: { message_type?: string; text?: string };
    try {
      message = JSON.parse(raw) as typeof message;
    } catch {
      return this.close('unavailable');
    }
    const said = message.text?.trim() ?? '';
    switch (message.message_type) {
      case 'session_started':
        if (this.connected) return;
        this.connected = true;
        this.touch();
        this.life = setTimeout(() => this.close('limit'), LIMIT_MS);
        // The line closes when nothing comes in, so it hears silence while the microphone rests.
        this.silence = setInterval(() => {
          if (!this.micOn || this.muted) this.send(new Uint8Array((RATE * 2 * SILENCE_MS) / 1000));
        }, SILENCE_MS);
        this.listen();
        if (this.talk) void this.speak(this.talk, this.speech);
        return;
      case 'partial_transcript':
        // Words that were still on their way when the agent began to talk are not an answer to it.
        if (!said || !this.listens) return;
        if (this.heard === null) {
          const turn = this.on.turn();
          if (!turn) return;
          if (this.audible) {
            if (!takesFloor(said, `${this.talk?.filler ?? ''} ${this.talk?.words ?? ''}`)) {
              this.late = turn;
              return;
            }
            // Before the answer itself began, the words still belong to the question.
            if (this.talk?.words) {
              this.quiet();
              this.cut = true;
            } else this.line?.hush();
          }
          this.late = '';
          clearTimeout(this.fragment?.timer);
          this.heard = turn;
        }
        this.touch();
        this.on.phase('hearing');
        this.on.caption(this.fragment ? `${this.fragment.text} ${said}` : said);
        return;
      case 'committed_transcript':
        return this.finished(said);
      default:
        this.close('unavailable');
    }
  }
  /** The person stopped talking. */
  private finished(said: string) {
    // Begun over the agent's last words and finished after them ("yes"): a turn like any other.
    if (this.heard === null) {
      const late = this.late;
      this.late = '';
      if (!said || !late || this.audible || isEcho(said, this.talk?.words ?? this.last)) return;
      this.heard = late;
    }
    const turn = this.heard;
    const { talk, cut } = this;
    this.heard = null;
    this.cut = false;
    this.on.caption('');
    this.on.phase(this.muted ? 'muted' : 'listening');
    const valid = this.listens && turn === this.on.turn();
    const before = this.fragment?.turn === turn ? this.fragment.text : '';
    this.fragment = undefined;
    const working = !!talk?.question && !(talk.words && this.audible);
    // "Stop" over the agent's words only stops it.
    if (!valid || !said || (cut && onlyStop(said)) || (!before && working && onlyListening(said))) {
      if (valid && before) this.on.reply(before);
      else this.pump();
      return;
    }
    const words = [working ? talk!.question : '', before, said].filter(Boolean).join(' ');
    // The answer on its way was to half a question.
    if (talk) this.quiet();
    if (!unfinished(words)) return this.on.reply(words);
    const text = words.replace(/[-–—…,]+$/, '').trim();
    this.on.caption(text);
    this.on.phase('hearing');
    const timer = setTimeout(() => {
      this.fragment = undefined;
      if (this.disposed) return;
      this.on.caption('');
      this.on.phase(this.muted ? 'muted' : 'listening');
      if (text && turn === this.on.turn()) this.on.reply(text);
    }, UNFINISHED_MS);
    this.fragment = { text, turn, timer };
  }

  hear({ data, sampleRate }: AudioStreamBuffer) {
    if (this.wantMic) this.send(atRate(data, sampleRate));
  }
  private send(audio: Uint8Array) {
    if (!this.connected || this.disposed || this.input?.readyState !== 1) return;
    this.input.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: toBase64(audio), sample_rate: RATE, commit: false }));
  }
  private async startMic() {
    const line = this.line;
    if (!line) return this.mic.start();
    try {
      await line.open(
        (sound) => {
          if (this.listens) this.send(sound);
        },
        () => this.close('hidden'),
      );
    } catch {
      // This phone refused it: take turns instead.
      this.line = null;
      await line.close();
      await this.mic.start();
    }
  }
  /** One at a time: a microphone still starting must not be stopped halfway. */
  private setMic(on: boolean): Promise<void> {
    this.wantMic = on;
    this.micWork = this.micWork.then(async () => {
      if (this.wantMic === this.micOn) return;
      if (this.wantMic) {
        await this.startMic();
        this.micOn = true;
        if (!this.disposed) return;
      }
      this.micOn = false;
      if (this.line) await this.line.close();
      else this.mic.stop();
    }).catch(() => {
      this.micOn = false;
      if (this.wantMic) this.close('unavailable');
    });
    return this.micWork;
  }
  private listen() {
    if (this.disposed || !this.connected) return;
    this.on.phase(this.muted ? 'muted' : 'listening');
    void this.setMic(!!this.line || !this.muted);
  }
  /** The microphone off, with the line kept open: it can still speak, and hears again at once. */
  mute(on: boolean) {
    this.muted = on;
    this.heard = null;
    this.late = '';
    clearTimeout(this.fragment?.timer);
    this.fragment = undefined;
    this.on.caption('');
    this.touch();
    if (!this.audible) this.listen();
    this.pump();
  }

  touch() {
    if (!this.connected || this.disposed) return;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close('idle'), IDLE_MS);
  }
  private endPlayer() {
    this.player?.remove();
    this.player = undefined;
    try {
      if (this.file?.exists) this.file.delete();
    } catch {
      // A leftover sound file is in the phone's own cache, which it clears.
    }
    this.file = undefined;
  }
  /** Nothing more of this answer is said. */
  private quiet() {
    this.speech++;
    if (this.talk) {
      this.talk.alive = false;
      this.last = this.talk.words;
    }
    this.talk = undefined;
    this.told = '';
    clearTimeout(this.speaking);
    if (this.output) {
      this.output.onclose = this.output.onerror = this.output.onmessage = this.output.onopen = null;
      this.output.close();
      this.output = undefined;
    }
    this.line?.hush();
    this.endPlayer();
  }
  interrupt() {
    this.quiet();
    this.heard = null;
    this.late = '';
    this.cut = false;
    clearTimeout(this.fragment?.timer);
    this.fragment = undefined;
    this.on.caption('');
    this.listen();
  }

  say(text: string) {
    if (text && this.told === text) {
      this.told = '';
      return;
    }
    if (this.disposed || !text || this.heard !== null || this.fragment) return;
    this.quiet();
    const talk = (this.talk = newTalk(''));
    talk.words = text.slice(0, SPOKEN_MAX);
    talk.queue = [talk.words];
    talk.ended = true;
    if (this.connected) void this.speak(talk, this.speech);
  }

  /** The answer to `question`, spoken while it is still being written. New words before it starts belong to the question. */
  answer(question: string): SpokenAnswer {
    this.quiet();
    const talk = (this.talk = newTalk(question));
    if (this.connected && !this.disposed) void this.speak(talk, this.speech);
    const add = (words: string) => {
      if (!talk.alive || talk.ended || talk.full) return;
      if (talk.words.length + words.length > SPOKEN_MAX) {
        talk.full = true;
        return;
      }
      talk.words += `${talk.words ? ' ' : ''}${words}`;
      talk.queue.push(words);
      this.pump();
    };
    return {
      add,
      fill: (words) => {
        // Taking turns, it would close the microphone while the answer is still worked out.
        if (!this.line || !talk.alive || talk.words || talk.filler) return;
        talk.filler = words;
        talk.queue.push(words);
        this.pump();
      },
      end: (full) => {
        this.told = full;
        if (!talk.alive || talk.ended) return;
        const rest = restOf(full, talk.words);
        if (rest) add(rest.slice(0, SPOKEN_MAX - talk.words.length));
        talk.ended = true;
        this.pump();
      },
    };
  }

  /** Sends what waits to be spoken, and plays what has come, unless the person is talking. */
  private pump() {
    const talk = this.talk;
    if (!talk || this.disposed || this.heard !== null || this.fragment) return;
    const mine = this.speech;
    if (this.line) for (const part of talk.held.splice(0)) this.line.play(part);
    else if (talk.complete && talk.held.length) {
      const sound = talk.held.splice(0);
      this.on.phase('speaking');
      void this.setMic(false).then(() => this.play(sound, mine)).catch(() => {
        if (mine === this.speech) this.close('unavailable');
      });
    }
    const output = this.output;
    if (!output || !talk.open || talk.closed) return;
    for (const text of talk.queue.splice(0)) output.send(JSON.stringify({ text: `${text} `, flush: true }));
    if (!talk.ended) return;
    talk.closed = true;
    output.send(JSON.stringify({ text: '' }));
    this.speaking = setTimeout(() => {
      if (mine === this.speech) this.close('unavailable');
    }, CONNECT_MS);
  }

  private async speak(talk: Talk, mine: number) {
    const failed = () => {
      if (mine === this.speech) this.close('unavailable');
    };
    this.speaking = setTimeout(failed, CONNECT_MS);
    try {
      const token = await this.on.token('speak');
      if (mine !== this.speech || this.disposed) return;
      const socket = (this.output = new WebSocket(`wss://api.elevenlabs.io/v1/text-to-speech/${VOICE}/stream-input?single_use_token=${encodeURIComponent(token)}&model_id=eleven_flash_v2_5&output_format=pcm_16000&inactivity_timeout=180`));
      socket.onopen = () => {
        clearTimeout(this.speaking);
        socket.send(JSON.stringify({ text: ' ' }));
        talk.open = true;
        this.pump();
      };
      socket.onclose = socket.onerror = () => {
        if (talk.complete || mine !== this.speech) return;
        if (talk.words || talk.filler || !talk.open) return failed();
        // Nothing came to be said in time: the conversation goes on without this voice.
        this.output = undefined;
        this.talk = undefined;
      };
      socket.onmessage = (e) => {
        if (mine !== this.speech) return;
        try {
          const message = JSON.parse(String(e.data)) as { audio?: string; isFinal?: boolean; error?: unknown };
          if (message.error) return failed();
          if (message.audio) talk.held.push(fromBase64(message.audio));
          if (message.isFinal) {
            talk.complete = true;
            clearTimeout(this.speaking);
            socket.close();
            this.output = undefined;
          }
          this.pump();
          this.rest();
        } catch {
          failed();
        }
      };
    } catch {
      failed();
    }
  }
  /** Everything was said. */
  private rest() {
    if (!this.talk?.complete || this.talk.held.length || this.audible || !this.line) return;
    this.last = this.talk.words;
    this.talk = undefined;
  }
  private spoke(now: boolean) {
    if (this.disposed) return;
    if (now) return this.on.phase('speaking');
    this.touch();
    this.on.phase(this.muted ? 'muted' : 'listening');
    this.rest();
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
      const { told } = this;
      this.quiet();
      this.told = told;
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
    clearTimeout(this.fragment?.timer);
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
  /** Speaks the answer to `question` as it is written; null while the voice is off. */
  const answer = useCallback((question: string) => link.current?.answer(question) ?? null, []);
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
  return { turn, phase, caption, reason, start, stop, interrupt, mute, say, answer };
}
export type Voice = ReturnType<typeof useVoice>;
