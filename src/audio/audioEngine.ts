// DRONE — Audio Engine (v4: "Atelier")
//
// A calm, organic, ever-evolving generative ambient instrument built from
// SAMPLED instruments rather than raw oscillator stacks. Each instrument is a
// small set of hand-rendered organic samples (felt piano, Rhodes, warm pad,
// bowed strings, choir, glass, wind) played back by a Tone.Sampler — far
// lighter on the CPU than dozens of live oscillators (which caused the cracks),
// and far warmer/more natural than synth waveforms.
//
// The Evolving Chord Engine drives the harmony. Any combination of the seven
// instruments can be layered: sustained instruments hold the chord and slowly
// re-bloom so the bed never dies, while struck instruments (piano, Rhodes,
// glass) sprinkle generative notes on their own unsynced clocks. With several
// layers active, parts drift in and out and the music feels filled and alive.
//
// The master path is deliberately gentle: soft saturation, a warm tilt, a
// lush-but-affordable reverb and a slow chorus — no metallic shimmer feedback,
// no phaser, nothing that reads as "electric".

import * as Tone from 'tone';
import { ChordEngine } from './chordEngine';
import type { ChordEngineConfig, ChordEngineState } from './chordEngine';
import type { ScaleName } from './scales';

export interface SynthParams {
  flow: number;        // harmony pace / glide smoothness
  sparseness: number;  // note density (high = sparser)
  suspension: number;  // chord colour (triadic <-> sus/quartal)
  deviation: number;   // harmonic surprise
  warmth: number;      // tone tilt (soft <-> bright/airy)
  movement: number;    // modulation depth (everything moves)
  shimmer: number;     // sparkle layers (glass / upper octaves)
  space: number;       // reverb size + delay
  width: number;       // stereo width
  drive: number;       // gentle analog warmth
}

export type InstrumentId =
  | 'feltPiano' | 'rhodes' | 'warmPad' | 'strings' | 'choir' | 'glassDrone'
  | 'bells' | 'tinkers' | 'sparkles'
  | 'bubbles' | 'kalimba' | 'musicBox' | 'windChimes';

export interface InstrumentInfo {
  id: InstrumentId;
  name: string;
  role: 'sustain' | 'struck';
  enabled: boolean;
  level: number;   // current output level (0..1) for the volume control
  speed: number;   // current change rate (0..1) for the rate control
}

type VoiceMode = 'all' | 'lower' | 'upper' | 'mid';

interface InstrumentDef {
  id: InstrumentId;
  name: string;
  role: 'sustain' | 'struck';
  notes: string[];     // sample pitches available
  attack: number;      // sampler attack (s)
  release: number;     // sampler release (s)
  level: number;       // output gain when enabled
  rev: number;         // reverb-send blend 0..1
  del: number;         // delay-send blend 0..1
  dry: number;         // dry blend 0..1
  voiceMode: VoiceMode; // sustain: which chord tones to hold
  octave: number;      // semitone lift
  baseMs: number;      // struck: base trigger interval
  rateJitter: number;  // struck: 0..1 timing irregularity (low=steady pulse, high=loose/random)
  spread: number;      // struck: 0..1 stereo width (per-tick pan swing)
  speed: number;       // 0..1 change rate (struck: trigger tempo; sustain: re-bloom tempo). 0.5 = neutral.
  maxNotes: number;    // sustain: cap simultaneous held notes
  enabled: boolean;
}

interface Instrument {
  def: InstrumentDef;
  sampler: Tone.Sampler | Tone.PolySynth;
  panner: Tone.Panner;        // per-instrument stereo placement
  breath: Tone.Gain | null;   // sustain: slow LFO-driven amplitude swell ("breathing")
  out: Tone.Gain;
  held: Map<number, string>;  // midi -> note name currently sounding
  timer: number | null;       // struck scheduler handle
}

const INSTRUMENT_DEFS: InstrumentDef[] = [
  // ---- Sustain bed (auto-trimmed by updateSustainBalance so total bed energy
  //      stays constant — levels here are per-voice ceilings, not the final mix).
  { id: 'warmPad',   name: 'Warm Pad',     role: 'sustain', notes: ['C3','C4','C5','C6'],      attack: 1.2, release: 3.5, level: 0.50, rev: 0.8, del: 0.15, dry: 0.5,  voiceMode: 'all',   octave: 0,  baseMs: 0,    rateJitter: 0,    spread: 0,    speed: 0.5,  maxNotes: 4, enabled: true  },
  { id: 'strings',   name: 'Bowed Strings',role: 'sustain', notes: ['C3','C4','C5','C6'],      attack: 0.9, release: 3.0, level: 0.45, rev: 0.85,del: 0.1,  dry: 0.45, voiceMode: 'mid',   octave: 0,  baseMs: 0,    rateJitter: 0,    spread: 0,    speed: 0.5,  maxNotes: 4, enabled: true  },
  { id: 'choir',     name: 'Choir',        role: 'sustain', notes: ['C3','C4','C5','C6'],      attack: 1.1, release: 3.5, level: 0.42, rev: 0.95,del: 0.1,  dry: 0.3,  voiceMode: 'upper', octave: 0,  baseMs: 0,    rateJitter: 0,    spread: 0,    speed: 0.5,  maxNotes: 3, enabled: false },
  // Second drone: a complex, evolving glass/air drone an octave up — shimmering
  // and shrill on top of the Warm Pad, with slow FM modulation for movement.
  { id: 'glassDrone',name: 'Glass Drone',  role: 'sustain', notes: [],                         attack: 2.5, release: 5.0, level: 0.30, rev: 0.95,del: 0.15, dry: 0.4,  voiceMode: 'upper', octave: 12, baseMs: 0,    rateJitter: 0,    spread: 0,    speed: 0.55, maxNotes: 3, enabled: false },

  // ---- Tiny bright transient layers (kept loud + clear above the bed).
  //      RAPID family: short base interval, steady-ish pulse (low jitter), airy stereo spread.
  { id: 'tinkers',   name: 'Tinkers',      role: 'struck',  notes: [],                         attack: 0.001,release: 0.5, level: 0.50, rev: 0.85,del: 0.35, dry: 0.4,  voiceMode: 'upper', octave: 24, baseMs: 2000, rateJitter: 0.40, spread: 0.45, speed: 0.5,  maxNotes: 2, enabled: false },
  { id: 'bells',     name: 'Bells',        role: 'struck',  notes: [],                         attack: 0.005,release: 2.5, level: 0.50, rev: 0.85,del: 0.3,  dry: 0.5,  voiceMode: 'upper', octave: 12, baseMs: 2800, rateJitter: 0.45, spread: 0.35, speed: 0.5,  maxNotes: 2, enabled: false },
  { id: 'sparkles',  name: 'Sparkles',     role: 'struck',  notes: [],                         attack: 0.001,release: 0.3, level: 0.50, rev: 0.95,del: 0.4,  dry: 0.3,  voiceMode: 'upper', octave: 36, baseMs: 1700, rateJitter: 0.35, spread: 0.55, speed: 0.5,  maxNotes: 3, enabled: false },

  // ---- Mid / heavy struck keys.
  //      HEAVY family: long base interval, loose/random spacing (high jitter), broad stereo width.
  { id: 'feltPiano', name: 'Felt Piano',   role: 'struck',  notes: ['C3','C4','C5','C6'],      attack: 0.01,release: 1.2, level: 0.50, rev: 0.7, del: 0.3,  dry: 0.7,  voiceMode: 'all',   octave: 0,  baseMs: 4600, rateJitter: 0.80, spread: 0.55, speed: 0.5,  maxNotes: 1, enabled: true  },
  { id: 'rhodes',    name: 'Rhodes',       role: 'struck',  notes: ['C3','C4','C5','C6'],      attack: 0.01,release: 1.5, level: 0.48, rev: 0.7, del: 0.3,  dry: 0.6,  voiceMode: 'all',   octave: 0,  baseMs: 6200, rateJitter: 0.85, spread: 0.70, speed: 0.5,  maxNotes: 3, enabled: false },

  // ---- New organic FM layers (real-time, zero hiss, no samples).
  { id: 'bubbles',   name: 'Bubbles',      role: 'struck',  notes: [],                         attack: 0.001,release: 0.25,level: 0.50, rev: 0.6, del: 0.45, dry: 0.55, voiceMode: 'upper', octave: 12, baseMs: 1900, rateJitter: 0.40, spread: 0.40, speed: 0.5,  maxNotes: 3, enabled: false },
  { id: 'kalimba',   name: 'Kalimba',      role: 'struck',  notes: [],                         attack: 0.003,release: 0.8, level: 0.48, rev: 0.55,del: 0.25, dry: 0.7,  voiceMode: 'all',   octave: 0,  baseMs: 5200, rateJitter: 0.80, spread: 0.60, speed: 0.5,  maxNotes: 2, enabled: false },
  { id: 'musicBox',  name: 'Music Box',    role: 'struck',  notes: [],                         attack: 0.001,release: 0.6, level: 0.46, rev: 0.75,del: 0.3,  dry: 0.5,  voiceMode: 'upper', octave: 24, baseMs: 3000, rateJitter: 0.45, spread: 0.40, speed: 0.5,  maxNotes: 2, enabled: false },
  { id: 'windChimes',name: 'Wind Chimes',  role: 'struck',  notes: [],                         attack: 0.001,release: 1.2, level: 0.48, rev: 0.85,del: 0.35, dry: 0.4,  voiceMode: 'upper', octave: 24, baseMs: 2400, rateJitter: 0.55, spread: 0.60, speed: 0.5,  maxNotes: 4, enabled: false },
];

export class AudioEngine {
  private isStarted = false;

  private params: SynthParams = {
    flow: 0.82,
    sparseness: 0.45,
    suspension: 0.42,
    deviation: 0.16,
    warmth: 0.6,
    movement: 0.4,
    shimmer: 0.45,
    space: 0.85,
    width: 0.82,
    drive: 0.1,
  };

  private chordEngine!: ChordEngine;

  // Visualisation taps
  public analyserNode!: Tone.Analyser;
  public waveAnalyserNode!: Tone.Analyser;

  // Buses
  private dryGain!: Tone.Gain;
  private reverbSend!: Tone.Gain;
  private delaySend!: Tone.Gain;
  private mixBus!: Tone.Gain;       // single summing bus: every channel + return lands here
  private subHpf!: Tone.Filter;     // clears inaudible sub rumble
  private saturator!: Tone.WaveShaper;
  private postSat!: Tone.Gain;
  private chorus!: Tone.Chorus;
  private movementPanner!: Tone.Panner; // slow random stereo drift of the whole mix
  private widener!: Tone.StereoWidener;
  private lowShelf!: Tone.Filter;   // warm body tilt
  private harshCut!: Tone.Filter;   // tames 3-5kHz harshness from FM/glass layers
  private presence!: Tone.Filter;   // gentle vocal-presence lift
  private masterFilter!: Tone.Filter; // soft top roll-off (warmth)
  private airShelf!: Tone.Filter;   // gentle sky / sparkle (post roll-off)
  private glue!: Tone.Compressor;   // gentle bus glue
  private limiter!: Tone.Limiter;
  private masterVolume!: Tone.Volume;

  // Space
  private reverb!: Tone.Reverb;
  private reverbPre!: Tone.Filter;  // HPF on reverb input (keeps lows out of the tail)
  private reverbDamp!: Tone.Filter; // LPF on reverb output (natural, un-fizzy tail)
  private delay!: Tone.FeedbackDelay;
  private delayHpf!: Tone.Filter;   // HPF on delay repeats (clean echoes)

  // Instruments
  private instruments: Instrument[] = [];

  private currentNotes: (number | null)[] = [];

  // Notes the player has latched from the typing keyboard (FL-style). These
  // are held by the sustain bed, sparkled by the struck layers, and folded
  // into the re-bloom so every enabled layer follows what the player plays.
  private manualNotes = new Set<number>();

  // Movement / scheduling
  private ambientLfos: Tone.LFO[] = [];
  private evolveTimer: number | null = null;
  private movementTimer: number | null = null;
  private automating = false;
  private automateTimers: number[] = [];
  private evolving = false;

  private onState: (state: ChordEngineState) => void;
  private onParamDrift?: (params: SynthParams) => void;

  constructor(
    onState: (state: ChordEngineState) => void,
    onParamDrift?: (params: SynthParams) => void,
  ) {
    this.onState = onState;
    this.onParamDrift = onParamDrift;
    this.initGraph();
  }

  private noteName(midi: number): string {
    return Tone.Frequency(midi, 'midi').toNote();
  }

  private initGraph() {
    this.masterVolume = new Tone.Volume(-60).toDestination();
    this.analyserNode = new Tone.Analyser('fft', 512);
    this.waveAnalyserNode = new Tone.Analyser('waveform', 512);
    this.masterVolume.connect(this.analyserNode);
    this.masterVolume.connect(this.waveAnalyserNode);

    this.initBuses();
    this.initInstruments();
    this.initAmbientMovement();

    const initialConfig: ChordEngineConfig = {
      rootNote: 'C',
      scaleName: 'pentatonicMajor',
      customActiveNotes: Array(12).fill(true),
      flow: this.params.flow,
      sparseness: this.params.sparseness,
      suspension: this.params.suspension,
      deviation: this.params.deviation,
    };

    this.chordEngine = new ChordEngine(
      () => { /* samplers are driven from the chord state below, not per-voice */ },
      (state) => {
        // This fires every animation frame (for the UI progress bar), but the
        // audio bed only needs re-voicing when the actual notes change — i.e.
        // once per chord (~12-16s), not 60×/second. Re-voicing every frame built
        // new Sets/arrays and retriggered scheduling continuously, saturating the
        // main thread until the audio scheduler starved and the sound cut out.
        const notesChanged = !this.sameNotes(state.notes, this.currentNotes);
        this.currentNotes = state.notes;
        try {
          this.onState(state);
          if (notesChanged) this.updateChordLayers(state.notes);
        } catch (e) {
          // Never let a UI/voicing error propagate back and kill the engine loop.
          console.error('chord state handler error', e);
        }
      },
      initialConfig,
    );

    (Object.keys(this.params) as Array<keyof SynthParams>).forEach((k) =>
      this.updateParameter(k, this.params[k]),
    );
  }

  private initBuses() {
    this.dryGain = new Tone.Gain(0.9);
    this.reverbSend = new Tone.Gain(0.7);
    this.delaySend = new Tone.Gain(0.25);

    // ===== MIX BUS ============================================================
    // Every instrument channel (dry) and every aux return (reverb, delay) sums
    // here. This is the single point the whole instrument feeds through before
    // master processing — one bus to glue, EQ, image and limit as one record.
    this.mixBus = new Tone.Gain(1.0);

    // ---- Reverb (the atmosphere) -------------------------------------------
    // Studio hall: high-pass the INPUT so low energy never washes into the tail
    // (the classic cause of muddy ambient), let it bloom long, then damp the
    // extreme top of the OUTPUT so the tail sits behind the dry sound and reads
    // as air, not fizz. Decay is fixed so no IR rebuild = no stutter.
    this.reverbPre = new Tone.Filter({ type: 'highpass', frequency: 220, Q: 0.5 });
    this.reverb = new Tone.Reverb({ decay: 6.5, preDelay: 0.045, wet: 1.0 });
    this.reverbDamp = new Tone.Filter({ type: 'lowpass', frequency: 7200, Q: 0.4 });
    this.reverbSend.chain(this.reverbPre, this.reverb, this.reverbDamp, this.mixBus);

    // ---- Delay (soft tape echo) --------------------------------------------
    // Band-limited repeats: dark on top (lowpass) and cleaned underneath
    // (highpass) so echoes never build up into rumble or hiss.
    this.delay = new Tone.FeedbackDelay({ delayTime: 0.8, feedback: 0.35, wet: 1.0 });
    const delayLpf = new Tone.Filter({ type: 'lowpass', frequency: 2000, Q: 0.5 });
    this.delayHpf = new Tone.Filter({ type: 'highpass', frequency: 260, Q: 0.5 });
    this.delaySend.chain(this.delay, delayLpf, this.delayHpf, this.mixBus);

    this.dryGain.connect(this.mixBus);

    // ===== MASTER CHAIN (off the mix bus): warmth -> EQ -> space -> glue -> limit
    // Clear sub-audible rumble at the very front of the master path.
    this.subHpf = new Tone.Filter({ type: 'highpass', frequency: 30, Q: 0.5 });

    // Gentle analog warmth (soft-clip), driven by the Drive control.
    this.saturator = new Tone.WaveShaper((val) => {
      const k = this.params.drive * 1.6;
      return (1 + k) * val / (1 + k * Math.abs(val));
    });
    this.saturator.oversample = '2x';
    // Makeup gain: lifts the whole bus into a healthy level so it drives the
    // glue compressor and limiter (previously the mix was so low it never
    // reached them, and the output was barely audible).
    this.postSat = new Tone.Gain(1.8);

    // Slow, shallow chorus for width and life — kept subtle so it doesn't smear.
    this.chorus = new Tone.Chorus({ frequency: 0.3, delayTime: 5, depth: 0.5, wet: 0.28 }).start();

    // EQ curve, in order: warm the body, notch out harshness, a touch of mid
    // clarity, a controlled high roll-off (Warmth), then air on top of it all.
    this.lowShelf = new Tone.Filter({ type: 'lowshelf', frequency: 180, gain: 1.8, Q: 0.5 });
    this.harshCut = new Tone.Filter({ type: 'peaking', frequency: 4200, gain: -2.5, Q: 1.1 });
    this.presence = new Tone.Filter({ type: 'peaking', frequency: 2200, gain: 1.0, Q: 0.8 });
    this.masterFilter = new Tone.Filter({ type: 'lowpass', frequency: 11000, Q: 0.3 });
    // Air now sits AFTER the roll-off, so the sparkle survives (previously the
    // lowpass was cutting the very band the air shelf was boosting).
    this.airShelf = new Tone.Filter({ type: 'highshelf', frequency: 12000, gain: 1.5, Q: 0.5 });

    // ---- Spatial stage (the "movement" + image) ----------------------------
    // A whole-mix panner that drifts slowly and randomly (driven from start())
    // so the soundstage breathes left/right, then a stereo widener for depth.
    this.movementPanner = new Tone.Panner(0);
    this.widener = new Tone.StereoWidener(0.7);

    // Bus glue: slow, gentle, high-knee — binds the layers into one body
    // without audible pumping. Then a transparent ceiling for safety.
    this.glue = new Tone.Compressor({ threshold: -16, ratio: 2, knee: 8, attack: 0.05, release: 0.3 });
    this.limiter = new Tone.Limiter(-1.5);

    this.mixBus.chain(
      this.subHpf,
      this.saturator,
      this.postSat,
      this.chorus,
      this.lowShelf,
      this.harshCut,
      this.presence,
      this.masterFilter,
      this.airShelf,
      this.movementPanner,
      this.widener,
      this.glue,
      this.limiter,
      this.masterVolume,
    );
  }

  private initInstruments() {
    INSTRUMENT_DEFS.forEach((base) => {
      const def: InstrumentDef = { ...base };
      let sampler: Tone.Sampler | Tone.PolySynth;

      if (def.id === 'glassDrone') {
        // Sustaining glass/air drone: slow-evolving FM with a high sustain so it
        // holds like a pad, an inharmonic ratio for a complex shimmering body,
        // and a long modulation envelope so the timbre keeps morphing while held.
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 2.005,   // slightly detuned ratio = beating, glassy complexity
          modulationIndex: 7,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 1.5,
            sustain: 0.85,
            release: def.release,
          },
          modulation: { type: 'triangle' },
          modulationEnvelope: {
            attack: 2.5,
            decay: 3.0,
            sustain: 0.55,
            release: 4.0,
          },
        });
      } else if (def.id === 'bells') {
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 1.4,
          modulationIndex: 8,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 2.0,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.005,
            decay: 1.2,
            sustain: 0.0,
            release: 2.0
          }
        });
      } else if (def.id === 'tinkers') {
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3.14,
          modulationIndex: 15,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.35,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.1,
            sustain: 0.0,
            release: 0.3
          }
        });
      } else if (def.id === 'sparkles') {
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 4.0,
          modulationIndex: 20,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.15,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.08,
            sustain: 0.0,
            release: 0.2
          }
        });
      } else if (def.id === 'bubbles') {
        // Water-drop "blop": a quick pluck with a pitch that pings up then settles.
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 4.5,
          modulationIndex: 6,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.12,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.08,
            sustain: 0.0,
            release: 0.12
          }
        });
      } else if (def.id === 'kalimba') {
        // Woody thumb-piano tine: low harmonicity, soft index, warm decay.
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 2.0,
          modulationIndex: 3,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.6,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.002,
            decay: 0.25,
            sustain: 0.0,
            release: 0.4
          }
        });
      } else if (def.id === 'musicBox') {
        // Delicate comb-tine crank: bright, nostalgic ring.
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3.0,
          modulationIndex: 10,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.3,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'sine' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.15,
            sustain: 0.0,
            release: 0.4
          }
        });
      } else if (def.id === 'windChimes') {
        // Airy tube cluster: triangle modulation for a softer metallic ring.
        sampler = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 5.0,
          modulationIndex: 5,
          oscillator: { type: 'sine' },
          envelope: {
            attack: def.attack,
            decay: 0.5,
            sustain: 0.0,
            release: def.release
          },
          modulation: { type: 'triangle' },
          modulationEnvelope: {
            attack: 0.001,
            decay: 0.3,
            sustain: 0.0,
            release: 0.6
          }
        });
      } else {
        const urls: Record<string, string> = {};
        def.notes.forEach((n) => { urls[n] = `${n}.mp3`; });

        sampler = new Tone.Sampler({
          urls,
          baseUrl: `${import.meta.env.BASE_URL}samples/${def.id}/`,
          attack: def.attack,
          release: def.release,
          curve: 'linear',
        });
      }

      const out = new Tone.Gain(def.enabled ? def.level : 0);

      // Per-instrument tone shaping on the way to the output gain.
      //  - Sampled instruments get a hiss-reduction lowpass (clean, hiss-free).
      //  - Kalimba (FM) gets a woody lowpass so it reads organic, not metallic.
      //  - All other FM instruments pass through clean (they have zero noise floor).
      let finalAudioNode: Tone.ToneAudioNode = sampler;
      const isFm = def.id === 'glassDrone' || def.id === 'bells' || def.id === 'tinkers' ||
        def.id === 'sparkles' || def.id === 'bubbles' || def.id === 'kalimba' ||
        def.id === 'musicBox' || def.id === 'windChimes';
      if (!isFm) {
        const hissFilter = new Tone.Filter({
          type: 'lowpass',
          frequency: def.role === 'sustain' ? 3200 : 4800,
          Q: 0.5
        });
        sampler.connect(hissFilter);
        finalAudioNode = hissFilter;
      } else if (def.id === 'kalimba') {
        const woodFilter = new Tone.Filter({
          type: 'lowpass',
          frequency: 2600,
          Q: 1.0
        });
        sampler.connect(woodFilter);
        finalAudioNode = woodFilter;
      }
      // Per-instrument stereo placement. Struck layers swing this per tick
      // (by def.spread) so each one occupies its own space in the field;
      // heavy layers spread wide, the bed stays centred.
      const panner = new Tone.Panner(0);
      finalAudioNode.connect(panner);

      // Breathing: sustain drones get a slow, gentle amplitude swell driven by
      // their own LFO (each a different unhurried rate) so the pad rises and
      // falls like breath instead of sitting as a flat, continuous wall. Struck
      // layers pass straight through (breath = null).
      let breath: Tone.Gain | null = null;
      if (def.role === 'sustain') {
        // Base 0 so the LFO fully drives the gain (its 0.62–1.0 range is the
        // whole signal, regardless of sum-vs-override param semantics).
        breath = new Tone.Gain(0);
        panner.connect(breath);
        breath.connect(out);
        // 18–34s period — deep, slow, hypnotic breathing, each pad on its own
        // rate so they drift in and out of phase organically. Trough kept at
        // 0.78 so "breathing" is a gentle swell, not a big level drop.
        const period = 18 + Math.random() * 16;
        const lfo = new Tone.LFO({ frequency: 1 / period, min: 0.78, max: 1.0, type: 'sine' }).start();
        lfo.connect(breath.gain);
        this.ambientLfos.push(lfo);
      } else {
        panner.connect(out);
      }

      // Per-instrument blend into the shared dry / reverb / delay sends. The dry
      // path and both aux returns all converge on the single mix bus downstream.
      const dryAmt = new Tone.Gain(def.dry);
      const revAmt = new Tone.Gain(def.rev);
      const delAmt = new Tone.Gain(def.del);
      out.connect(dryAmt); dryAmt.connect(this.dryGain);
      out.connect(revAmt); revAmt.connect(this.reverbSend);
      out.connect(delAmt); delAmt.connect(this.delaySend);

      this.instruments.push({ def, sampler, panner, breath, out, held: new Map(), timer: null });
    });
  }

  // "Conflicting cycles": a few very slow LFOs at unrelated periods keep the
  // master colour and movement gently shifting so nothing sits still.
  private initAmbientMovement() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const make = (period: number, min: number, max: number, type: Tone.ToneOscillatorType, dest: any) => {
      const lfo = new Tone.LFO({ frequency: 1 / period, min, max, type }).start();
      lfo.connect(dest);
      this.ambientLfos.push(lfo);
    };
    make(29, 0.25, 0.45, 'sine', this.chorus.wet);
    make(43, 0.18, 0.4, 'triangle', this.chorus.frequency);
    make(67, 0.7, 0.9, 'sine', this.widener.width);
  }

  // ---- Chord-following (sustain) layers ------------------------------------

  private selectNotes(active: number[], mode: VoiceMode, octave: number, cap: number): number[] {
    if (active.length === 0) return [];
    let sel: number[];
    const half = Math.ceil(active.length / 2);
    switch (mode) {
      case 'lower': sel = active.slice(0, half); break;
      case 'upper': sel = active.slice(-half); break;
      case 'mid': {
        const start = Math.max(0, Math.floor((active.length - 3) / 2));
        sel = active.slice(start, start + 3);
        break;
      }
      default: sel = active;
    }
    sel = sel.map((m) => Math.min(100, m + octave));
    // de-dup and cap to avoid mud
    const uniq = Array.from(new Set(sel));
    return uniq.slice(0, cap);
  }

  // Cheap equality on the voice-note arrays so we only re-voice on real change.
  private sameNotes(a: (number | null)[], b: (number | null)[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  private updateChordLayers(notes: (number | null)[]) {
    const active = notes.filter((n): n is number => n !== null).sort((a, b) => a - b);
    const now = Tone.now();

    this.instruments.forEach((inst) => {
      if (inst.def.role !== 'sustain' || !inst.def.enabled) return;
      const sel = this.selectNotes(active, inst.def.voiceMode, inst.def.octave, inst.def.maxNotes);
      // Latched keyboard notes are always held (they bypass the chord-voicing
      // cap) so the player's drone never gets trimmed away by the auto-voicer.
      const manual = Array.from(this.manualNotes).map((m) => Math.min(100, m + inst.def.octave));
      const target = Array.from(new Set([...sel, ...manual]));
      const targetSet = new Set(target);

      // Release notes that left the chord.
      for (const [midi, name] of Array.from(inst.held.entries())) {
        if (!targetSet.has(midi)) {
          inst.sampler.triggerRelease(name, now);
          inst.held.delete(midi);
        }
      }
      // Attack notes that arrived (common tones keep ringing untouched). Gentle,
      // staggered so a fresh chord blooms softly rather than thumping in at once.
      const vel = 0.3 + this.params.shimmer * 0.1;
      target.forEach((midi, i) => {
        if (!inst.held.has(midi)) {
          const name = this.noteName(midi);
          inst.sampler.triggerAttack(name, now + i * 0.06, vel);
          inst.held.set(midi, name);
        }
      });
    });
  }

  // Re-bloom one sustaining instrument. Rather than stacking a fresh copy of the
  // sample on top of the old one (identical samples drifting out of phase = a
  // comb-filtered, ever-louder wall — the "continuous noise"), we CROSSFADE:
  // release the ageing voice as a new, slightly-varied one rises in its place.
  // The pad stays alive and evolving, but only ~1 voice per note is ever active.
  private rebloomInstrument(inst: Instrument) {
    if (!this.isStarted || inst.def.role !== 'sustain' || !inst.def.enabled) return;
    const now = Tone.now();
    let i = 0;
    for (const [, name] of inst.held) {
      const t = now + i * 0.18 + Math.random() * 0.25;
      inst.sampler.triggerRelease(name, t);           // ageing voice fades (sampler release)
      const vel = (0.24 + this.params.shimmer * 0.1) * (0.85 + Math.random() * 0.25 * (0.5 + this.params.movement));
      inst.sampler.triggerAttack(name, t + 0.04, vel); // fresh voice rises in its place
      i++;
    }
  }

  // Map a 0..1 "speed" control to an interval multiplier: 0.5 is neutral (1x),
  // higher is faster (shorter intervals), lower is slower. Per instrument, so
  // each layer can change at its own pace.
  private intervalMul(speed: number): number {
    return Math.pow(2, (0.5 - speed) * 2.4); // ~2.3x (slow) .. 1x .. ~0.43x (fast)
  }

  // Dispatch the right evolution clock for an instrument's role.
  private scheduleInstrument(inst: Instrument) {
    if (inst.def.role === 'struck') this.scheduleStruck(inst);
    else this.scheduleSustainBloom(inst);
  }

  // ---- Random stereo movement ----------------------------------------------
  // Slowly drifts the whole mix across the stereo field to random positions
  // with random glide times, so the soundstage keeps breathing and never sits
  // still. Depth scales with the Width control so it stays musical, not seasick.
  private scheduleMovement() {
    if (this.movementTimer !== null) { clearTimeout(this.movementTimer); this.movementTimer = null; }
    const step = () => {
      // Calm, slow drift: gentle depth, long glides, and a long rest at each
      // resting place so the soundstage breathes rather than sways quickly.
      const depth = 0.12 + this.params.width * 0.23;      // ~0.12..0.35
      const target = (Math.random() * 2 - 1) * depth;
      const glide = 9 + Math.random() * 9;                // 9..18s glide
      this.movementPanner.pan.rampTo(target, glide);
      this.movementTimer = window.setTimeout(step, (glide + 2 + Math.random() * 5) * 1000);
    };
    step();
  }

  // ---- Sustain (drone) re-bloom clock --------------------------------------
  // The pad samples are ~13s long, so the bed must re-bloom (crossfade) before
  // then or it falls silent. We aim slow — ~9-11s — so the drone evolves
  // gently, but cap under 13s so a slightly-late timer never opens a gap.
  private scheduleSustainBloom(inst: Instrument) {
    if (inst.timer !== null) clearTimeout(inst.timer);
    const run = () => {
      const base = 9500 * this.intervalMul(inst.def.speed);
      const jittered = base + (Math.random() - 0.5) * base * 0.2;
      const wait = Math.max(6000, Math.min(11500, jittered));
      inst.timer = window.setTimeout(() => {
        try { if (this.isStarted && inst.def.enabled) this.rebloomInstrument(inst); }
        catch (e) { console.error('rebloom error', e); }
        run(); // always keep the loop alive
      }, wait);
    };
    run();
  }

  // ---- Struck (generative) layers ------------------------------------------

  private scheduleStruck(inst: Instrument) {
    if (inst.timer !== null) clearTimeout(inst.timer);
    const run = () => {
      // Each instrument runs on its own clock: baseMs sets the tempo band
      // (bright layers short, heavy layers long), speed scales it (the per-
      // instrument Rate slider), and rateJitter sets how loose that clock is.
      const base = inst.def.baseMs * (0.8 + this.params.flow * 0.5) * this.intervalMul(inst.def.speed);
      const sparse = 1 + this.params.sparseness * 1.0;
      const jitter = (Math.random() - 0.5) * base * inst.def.rateJitter;
      const wait = Math.max(500, base * sparse + jitter);
      inst.timer = window.setTimeout(() => {
        try { if (this.isStarted && inst.def.enabled) this.struckTick(inst); }
        catch (e) { console.error('struckTick error', e); }
        run(); // always keep the loop alive
      }, wait);
    };
    run();
  }

  // The pool of pitches the struck layers may sparkle: the generative chord
  // plus any latched keyboard notes, so played notes also get sprinkled.
  private activeChordNotes(): number[] {
    const set = new Set<number>();
    for (const n of this.currentNotes) if (n !== null) set.add(n);
    for (const m of this.manualNotes) set.add(m);
    return Array.from(set).sort((a, b) => a - b);
  }

  private struckTick(inst: Instrument) {
    const active = this.activeChordNotes();
    if (active.length === 0) return;

    // Density gate so layers thin/fill with the rest of the mix.
    const playProb = 0.9 - this.params.sparseness * 0.5;
    if (Math.random() > Math.max(0.25, playProb)) return;

    const pool = this.selectNotes(active, inst.def.voiceMode, inst.def.octave, 6);
    if (pool.length === 0) return;
    const now = Tone.now();

    // Re-place this layer in the stereo field for this gesture. Heavy layers
    // (large spread) swing wide; tight layers stay near centre. Smoothed so the
    // move is a glide into position, not a click.
    if (inst.def.spread > 0) {
      const pan = (Math.random() * 2 - 1) * inst.def.spread;
      inst.panner.pan.rampTo(pan, 0.08);
    }

    // Per-instrument note counts:
    //   sparkles / windChimes: cascading flurries (3-5 / 2-4 notes)
    //   bubbles: quick double/triple blops (1-3)
    //   rhodes: occasional soft 2-3 note chord
    //   everything else: a single tone.
    const count = inst.def.id === 'sparkles'   ? 3 + Math.floor(Math.random() * 2) :
                  inst.def.id === 'windChimes' ? 2 + Math.floor(Math.random() * 2) :
                  inst.def.id === 'bubbles'    ? 1 + Math.floor(Math.random() * 2) :
                  inst.def.id === 'rhodes'     ? 1 + Math.floor(Math.random() * 3) :
                  inst.def.id === 'musicBox'   ? 1 + (Math.random() < 0.4 ? 1 : 0) :
                  1;
    const chosen = new Set<number>();
    for (let c = 0; c < count; c++) {
      let midi = pool[Math.floor(Math.random() * pool.length)];
      if (inst.def.id === 'bells' && Math.random() < 0.3) midi = Math.min(100, midi + 12);
      if (chosen.has(midi)) continue;
      chosen.add(midi);

      // Tiny bright transient layers get a higher velocity floor so they poke
      // through the reverb tail and the sustained bed instead of hiding.
      const tiny = inst.def.id === 'tinkers' || inst.def.id === 'sparkles' ||
        inst.def.id === 'bubbles' || inst.def.id === 'musicBox' || inst.def.id === 'windChimes';
      const velFloor = tiny ? 0.34 : 0.3;
      const vel = velFloor + Math.random() * 0.18 + this.params.shimmer * 0.08;
      const dur = inst.def.role === 'struck' ? 1.5 + Math.random() * 2.5 : 4;
      // Cascade instruments space their notes out more for an arpeggiated feel.
      const cascade = inst.def.id === 'sparkles' || inst.def.id === 'windChimes' ||
        inst.def.id === 'bubbles' || inst.def.id === 'musicBox';
      const delayScale = cascade ? 0.12 : 0.06;
      inst.sampler.triggerAttackRelease(this.noteName(midi), dur, now + c * delayScale, vel);
    }
  }

  // ---- Public instrument API -----------------------------------------------

  public getInstruments(): InstrumentInfo[] {
    return this.instruments.map((i) => ({
      id: i.def.id, name: i.def.name, role: i.def.role, enabled: i.def.enabled, level: i.def.level, speed: i.def.speed,
    }));
  }

  /** Set how fast a single instrument changes (0..1). Reschedules its clock. */
  public setInstrumentRate(id: InstrumentId, speed: number) {
    const inst = this.instruments.find((i) => i.def.id === id);
    if (!inst) return;
    inst.def.speed = Math.max(0, Math.min(1, speed));
    if (this.isStarted && inst.def.enabled) this.scheduleInstrument(inst);
  }

  // ---- One-button auto-mixer (calm / ambient) ------------------------------
  // Each enabled instrument drifts its own VOLUME and RATE on its OWN slow,
  // random clock — every layer changes at a different, unhurried pace. Volume
  // glides over several seconds (never jumps), rate drifts gently, and each
  // step waits a long random interval, so the mix evolves like slow weather
  // rather than flickering. The UI mirrors values by polling getInstruments().
  public isAutomating(): boolean {
    return this.automating;
  }

  public setAutomate(on: boolean) {
    // Clear any running per-instrument automation clocks.
    this.automateTimers.forEach((t) => clearTimeout(t));
    this.automateTimers = [];
    this.automating = on;
    if (!on) return;
    this.instruments.forEach((inst) => this.scheduleAuto(inst));
  }

  private scheduleAuto(inst: Instrument) {
    const step = () => {
      if (!this.automating) return;
      if (inst.def.enabled) {
        // Gentle new targets, reached over a long glide so nothing lurches.
        const glide = 4 + Math.random() * 8;                 // 4..12s volume glide
        this.setInstrumentVolume(inst.def.id, 0.4 + Math.random() * 0.55, glide);
        // Rate drifts toward a new random value (small step, stays calm) and is
        // picked up on the layer's next natural cycle (no reschedule).
        const driftTarget = Math.random();
        inst.def.speed = inst.def.speed + (driftTarget - inst.def.speed) * 0.5;
      }
      // Each layer's next change lands after its own long random rest, so the
      // layers never move together — "random slowness, but slow".
      const wait = (7 + Math.random() * 13) * 1000;          // 7..20s between moves
      this.automateTimers.push(window.setTimeout(step, wait));
    };
    // Stagger the first move so layers don't all change at once.
    this.automateTimers.push(window.setTimeout(step, 1000 + Math.random() * 6000));
  }

  /** Set a single instrument's output level (0..1). `ramp` is the glide time in
   *  seconds (short for manual moves, long/slow for calm auto-mixing). */
  public setInstrumentVolume(id: InstrumentId, level: number, ramp = 0.15) {
    const inst = this.instruments.find((i) => i.def.id === id);
    if (!inst) return;
    inst.def.level = Math.max(0, Math.min(1, level));
    if (inst.def.role === 'sustain') {
      // Feeds the auto-balancer as this voice's ceiling weight.
      this.updateSustainBalance(ramp);
    } else if (inst.def.enabled) {
      inst.out.gain.rampTo(inst.def.level, ramp);
    }
  }

  public setInstrumentEnabled(id: InstrumentId, on: boolean) {
    const inst = this.instruments.find((i) => i.def.id === id);
    if (!inst) return;
    inst.def.enabled = on;

    if (inst.def.role === 'sustain') {
      // Sustain levels are governed collectively by the auto-balancer so the
      // bed energy stays constant no matter how many pads are active.
      if (!on) inst.out.gain.rampTo(0, 0.8);
      this.updateSustainBalance();
    } else {
      // Struck layers keep their own fixed ceiling.
      inst.out.gain.rampTo(on ? inst.def.level : 0, 0.8);
    }

    if (on) {
      if (inst.def.role === 'sustain') {
        // Bloom onto the current chord immediately, then run its evolve clock.
        this.updateChordLayers(this.currentNotes);
      }
      if (this.isStarted && inst.timer === null) this.scheduleInstrument(inst);
    } else {
      const now = Tone.now();
      if (inst.def.role === 'sustain') {
        for (const [, name] of inst.held) inst.sampler.triggerRelease(name, now);
        inst.held.clear();
      }
      if (inst.timer !== null) { clearTimeout(inst.timer); inst.timer = null; }
    }
  }

  // Self-balancing sustain bed: split a fixed target energy across the active
  // sustain instruments (weighted by each one's voicing ceiling), so adding a
  // second or third pad never buries the sparkles — total bed energy is steady
  // whether one pad or three are playing.
  private updateSustainBalance(ramp = 0.8) {
    const TARGET = 1.0; // fixed total sustain-bed energy (headroom handled by the master limiter)
    const active = this.instruments.filter(
      (i) => i.def.role === 'sustain' && i.def.enabled,
    );
    if (active.length === 0) return;
    const weightSum = active.reduce((s, i) => s + i.def.level, 0);
    active.forEach((inst) => {
      // Proportional share of the target, capped at the voice's own ceiling.
      const share = TARGET * (inst.def.level / weightSum);
      inst.out.gain.rampTo(Math.min(inst.def.level, share), ramp);
    });
  }

  // ---- Manual (keyboard) note control --------------------------------------

  /** Toggle a latched keyboard note. Latched notes are droned by the sustain
   *  bed and sparkled by the struck layers — every ENABLED instrument follows
   *  the played pitch, each through its own register/patch. Returns the new
   *  latched state of that note (true = now sounding). */
  public toggleManualNote(midi: number): boolean {
    const on = !this.manualNotes.has(midi);
    if (on) this.manualNotes.add(midi);
    else this.manualNotes.delete(midi);

    // Re-voice the sustain bed to hold / release this note.
    this.updateChordLayers(this.currentNotes);

    // On press, fire the struck layers once for an immediate response (they
    // also keep sparkling it via the struck scheduler while it's latched).
    if (on) {
      const now = Tone.now();
      this.instruments.forEach((inst) => {
        if (inst.def.role !== 'struck' || !inst.def.enabled) return;
        const note = Math.min(100, midi + inst.def.octave);
        const vel = 0.34 + this.params.shimmer * 0.1;
        const dur = 1.5 + Math.random() * 2.0;
        inst.sampler.triggerAttackRelease(this.noteName(note), dur, now, vel);
      });
    }
    return on;
  }

  /** Release every latched keyboard note. */
  public clearManualNotes() {
    if (this.manualNotes.size === 0) return;
    this.manualNotes.clear();
    this.updateChordLayers(this.currentNotes);
  }

  public getManualNotes(): number[] {
    return Array.from(this.manualNotes).sort((a, b) => a - b);
  }

  // ---- Transport -----------------------------------------------------------

  // Resolve after `ms`, used to race the loading awaits so a slow/failed sample
  // fetch or IR build can never hang the engine in silence.
  private timeout(ms: number): Promise<void> {
    return new Promise((res) => setTimeout(res, ms));
  }

  // Guarantee the AudioContext is running. If a suspended context slips through
  // (browsers sometimes ignore the first resume), attach a one-shot listener so
  // the very next user interaction resumes it — otherwise Tone.now() is frozen
  // and every scheduled note is queued but never heard (total silence).
  private ensureContextRunning() {
    const ctx = Tone.getContext();
    if (ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    const kick = () => { Tone.getContext().resume().catch(() => {}); };
    window.addEventListener('pointerdown', kick, { once: true });
    window.addEventListener('keydown', kick, { once: true });
  }

  public async start() {
    if (this.isStarted) return;

    // Resume the audio context (must happen inside the user gesture). Guarded so
    // a single failure can't abort the whole start and leave us silent.
    try { await Tone.start(); } catch (e) { console.error('Tone.start failed', e); }
    this.ensureContextRunning();

    // Wait for samples + reverb IR, but never block playback on them: if loading
    // is slow or a buffer errors, we still start (samplers fill in as they load).
    try { await Promise.race([Tone.loaded(), this.timeout(4000)]); }
    catch (e) { console.error('sample load issue (continuing)', e); }
    try { await Promise.race([this.reverb.ready, this.timeout(4000)]); }
    catch (e) { console.error('reverb IR issue (continuing)', e); }

    // Re-check after the awaits — the context can re-suspend while awaiting.
    this.ensureContextRunning();

    const now = Tone.now();
    this.masterVolume.volume.cancelScheduledValues(now);
    this.masterVolume.volume.setValueAtTime(-60, now);
    // Fade up to near-unity; the limiter (−1.5 dBFS) is the real ceiling, so the
    // master fader shouldn't be throwing away another 9 dB underneath it.
    this.masterVolume.volume.linearRampToValueAtTime(-1.5, now + 3.0);

    this.isStarted = true;
    this.chordEngine.start();

    // Balance the sustain bed for whatever pads are enabled at launch.
    this.updateSustainBalance(0.1);

    // Every enabled instrument runs on its own evolution clock (struck layers
    // re-trigger, sustain drones re-bloom) at its own per-instrument rate.
    this.instruments.forEach((inst) => {
      if (inst.def.enabled) this.scheduleInstrument(inst);
    });

    // Start the slow random stereo drift of the whole mix.
    this.scheduleMovement();
  }

  public stop() {
    if (!this.isStarted) return;
    this.manualNotes.clear();
    const now = Tone.now();
    this.masterVolume.volume.cancelScheduledValues(now);
    this.masterVolume.volume.linearRampToValueAtTime(-60, now + 2.5);

    this.instruments.forEach((inst) => {
      if (inst.timer !== null) { clearTimeout(inst.timer); inst.timer = null; }
    });
    if (this.movementTimer !== null) { clearTimeout(this.movementTimer); this.movementTimer = null; }
    this.automating = false;
    this.automateTimers.forEach((t) => clearTimeout(t));
    this.automateTimers = [];
    this.movementPanner.pan.rampTo(0, 1.5);

    setTimeout(() => {
      this.chordEngine.stop();
      const t = Tone.now();
      this.instruments.forEach((inst) => {
        inst.sampler.releaseAll(t);
        inst.held.clear();
      });
      this.isStarted = false;
    }, 2600);
  }

  public regenerate() {
    this.chordEngine.regenerate();
  }

  public setEvolve(on: boolean) {
    this.evolving = on;
    if (this.evolveTimer !== null) { clearInterval(this.evolveTimer); this.evolveTimer = null; }
    if (on) this.evolveTimer = window.setInterval(() => this.evolveStep(), 6000);
  }

  public isEvolving() {
    return this.evolving;
  }

  private evolveStep() {
    if (!this.isStarted) return;
    const drift = (v: number, amt: number) => Math.max(0, Math.min(1, v + (Math.random() - 0.5) * amt));
    const next: Partial<SynthParams> = {
      sparseness: drift(this.params.sparseness, 0.12),
      suspension: drift(this.params.suspension, 0.12),
      deviation: drift(this.params.deviation, 0.1),
      shimmer: drift(this.params.shimmer, 0.12),
      space: drift(this.params.space, 0.1),
      movement: drift(this.params.movement, 0.1),
      warmth: drift(this.params.warmth, 0.1),
    };
    (Object.keys(next) as Array<keyof SynthParams>).forEach((k) => this.updateParameter(k, next[k]!));
    if (Math.random() < 0.3) this.chordEngine.regenerate();
    if (this.onParamDrift) this.onParamDrift({ ...this.params });
  }

  public updateParameter(name: keyof SynthParams, value: number) {
    this.params[name] = value;

    switch (name) {
      case 'flow':
        this.chordEngine.setConfig({ flow: value });
        break;
      case 'sparseness':
        this.chordEngine.setConfig({ sparseness: value });
        break;
      case 'suspension':
        this.chordEngine.setConfig({ suspension: value });
        break;
      case 'deviation':
        this.chordEngine.setConfig({ deviation: value });
        break;

      case 'warmth': {
        // Brighter = higher soft ceiling + a little less low-shelf weight.
        // Range kept high (≈4k–16k) so even "warm" settings retain sparkle and
        // the air shelf above it still has headroom to work.
        const cutoff = 4000 + Math.pow(value, 1.1) * 12000;
        this.masterFilter.frequency.rampTo(cutoff, 1.5);
        this.lowShelf.gain.rampTo(3 - value * 1.8, 1.5);
        break;
      }

      case 'movement':
        this.chorus.depth = 0.3 + value * 0.5;
        break;

      case 'shimmer':
        // Sparkle = a gentle high shelf boost in the air range (11kHz+), not the hiss band.
        this.airShelf.gain.rampTo(0.2 + value * 2.5, 1.5);
        break;

      case 'space':
        this.reverbSend.gain.rampTo(0.35 + value * 0.55, 1.5);
        this.delaySend.gain.rampTo(value * 0.35, 1.5);
        this.delay.feedback.rampTo(0.2 + value * 0.35, 1.5);
        break;

      case 'width':
        this.widener.width.rampTo(0.2 + value * 0.75, 1.5);
        break;

      case 'drive':
        this.saturator.setMap((val) => {
          const k = value * 1.6;
          return (1 + k) * val / (1 + k * Math.abs(val));
        });
        // Keep the 1.8 makeup as the base; trim slightly as drive adds its own
        // level so turning up Drive doesn't also blow up the output.
        this.postSat.gain.rampTo(1.8 * (1.0 - value * 0.12), 1);
        break;
    }
  }

  public setScale(rootNote: string, scaleName: ScaleName, customNotes?: boolean[]) {
    this.chordEngine.setConfig({
      rootNote,
      scaleName,
      ...(customNotes && { customActiveNotes: customNotes }),
    });
  }

  public randomizeParameters(): SynthParams {
    const r = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
    const next: SynthParams = {
      flow: r(0.6, 0.92),
      sparseness: r(0.32, 0.55),
      suspension: r(0.25, 0.7),
      deviation: r(0.1, 0.38),
      warmth: r(0.5, 0.82),
      movement: r(0.32, 0.62),
      shimmer: r(0.35, 0.7),
      space: r(0.72, 0.95),
      width: r(0.7, 0.95),
      drive: r(0.06, 0.18),
    };
    (Object.keys(next) as Array<keyof SynthParams>).forEach((k) => this.updateParameter(k, next[k]));
    return next;
  }
}
