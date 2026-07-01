// Evolving Chord Engine — a SpaceWalk-inspired generative harmony brain.
//
// Philosophy (reverse-engineered from Higher Plane's SpaceWalk):
//   "long flowy chords with common notes tied over very long timelines."
//
// Instead of independent random loops, this engine maintains a small pool of
// continuously-sounding voices and walks a chord progression. On each chord
// change it performs smooth voice-leading: every voice moves to the NEAREST
// available chord tone. Voices whose note is unchanged are flagged as
// "common tones" so the audio engine can let them keep ringing untouched —
// this is what produces the signature seamless, breathing evolution.
//
// Controls map to the SpaceWalk feel:
//   flow        -> chord length + glide smoothness (slow = longer, smoother)
//   sparseness  -> how many voices sound (high = fewer, more space)
//   suspension  -> chord colour (triadic <-> sus/quartal/add9)
//   deviation   -> harmonic surprise (root leaps + modal interchange)

import {
  midiToFreq,
  getScalePitchClasses,
  buildChordPitchClasses,
  nameChord,
} from './scales';
import type { ScaleName } from './scales';

export interface ChordEngineConfig {
  rootNote: string;
  scaleName: ScaleName;
  customActiveNotes: boolean[];
  flow: number;       // 0..1
  sparseness: number; // 0..1
  suspension: number; // 0..1
  deviation: number;  // 0..1
}

export interface VoiceState {
  id: number;
  currentMidi: number | null;
  isCommon: boolean;
}

export interface ChordEngineState {
  voices: VoiceState[];
  chordName: string;
  chordIndex: number;
  progress: number; // 0..1 through current chord
  notes: (number | null)[];
}

// Per-voice register anchors (rough SATB-style spread across the spectrum).
const VOICE_REGISTERS = [
  { center: 38, min: 31, max: 46 }, // 0: bass / pedal
  { center: 50, min: 43, max: 57 }, // 1: low-mid
  { center: 55, min: 48, max: 62 }, // 2: mid
  { center: 60, min: 53, max: 67 }, // 3: mid-high
  { center: 64, min: 57, max: 74 }, // 4: high
  { center: 72, min: 62, max: 86 }, // 5: top / melodic
];

const NUM_VOICES = VOICE_REGISTERS.length;

// Voice fill priority — which voices switch on first as density rises.
const FILL_ORDER = [0, 5, 2, 3, 1, 4];

export class ChordEngine {
  private config: ChordEngineConfig;

  private onVoiceTrigger: (
    voiceId: number,
    freq: number | null,
    glideSeconds: number,
    isCommon: boolean,
  ) => void;
  private onState: (state: ChordEngineState) => void;

  private voices: VoiceState[] = [];
  private scalePCs: number[] = [];
  private currentDegree = 0;
  private chordIndex = 0;
  private chordName = '—';

  private running = false;
  private changeTimer: number | null = null;
  private rafId: number | null = null;
  private chordStart = 0;
  private chordDurationMs = 10000;
  private lastEmit = 0; // throttle UI state emission (progress bar) to ~15fps

  constructor(
    onVoiceTrigger: (voiceId: number, freq: number | null, glideSeconds: number, isCommon: boolean) => void,
    onState: (state: ChordEngineState) => void,
    config: ChordEngineConfig,
  ) {
    this.onVoiceTrigger = onVoiceTrigger;
    this.onState = onState;
    this.config = config;
    this.voices = VOICE_REGISTERS.map((_, id) => ({ id, currentMidi: null, isCommon: false }));
    this.updateScale();
  }

  private updateScale() {
    this.scalePCs = getScalePitchClasses(
      this.config.rootNote,
      this.config.scaleName,
      this.config.customActiveNotes,
    );
    if (this.scalePCs.length === 0) this.scalePCs = [0, 2, 4, 5, 7, 9, 11];
  }

  public setConfig(partial: Partial<ChordEngineConfig>) {
    const scaleChanged =
      (partial.rootNote !== undefined && partial.rootNote !== this.config.rootNote) ||
      (partial.scaleName !== undefined && partial.scaleName !== this.config.scaleName) ||
      partial.customActiveNotes !== undefined;

    this.config = { ...this.config, ...partial };
    if (scaleChanged) {
      this.updateScale();
      // Re-voice immediately onto the new scale without a hard reset.
      if (this.running) this.applyChord(false);
    }
  }

  public start() {
    if (this.running) return;
    this.running = true;
    this.currentDegree = 0;
    this.chordIndex = 0;
    // First chord builds from silence (voices fade in).
    this.nextChord(true);
    this.tick();
  }

  public stop() {
    this.running = false;
    if (this.changeTimer !== null) {
      clearTimeout(this.changeTimer);
      this.changeTimer = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    // Fade every voice out.
    this.voices.forEach((v) => {
      this.onVoiceTrigger(v.id, null, 1.5, false);
      v.currentMidi = null;
      v.isCommon = false;
    });
    this.emitState();
  }

  /** Jump to a brand new progression starting point. */
  public regenerate() {
    if (!this.running) return;
    // Pick a fresh tonal centre so the new progression feels distinct.
    this.currentDegree = Math.floor(Math.random() * this.scalePCs.length);
    this.chordIndex = 0;
    this.nextChord(false);
  }

  private flowDurationMs(): number {
    // Each chord lasts 12–16 s. Flow places it within that band (slower flow =
    // a touch shorter, higher flow = longer), with a little humanised jitter
    // that is clamped so the duration never leaves the 12–16 s window.
    const target = 12000 + this.config.flow * 4000; // 12s..16s
    const jittered = target + (Math.random() - 0.5) * 1500;
    return Math.max(12000, Math.min(16000, jittered));
  }

  private glideSeconds(): number {
    // Smoother (longer) transitions at higher flow.
    return 1.2 + this.config.flow * 4.0;
  }

  /** Classify the diatonic triad on a degree so we can lean bright while still
   *  keeping the progression moving:
   *    'bright' = major triad (I, IV, V ...)        -> favour
   *    'gentle' = minor triad with a perfect fifth   -> fine, adds motion (ii, vi)
   *    'dark'   = diminished / no perfect fifth       -> mostly avoid (vii°)
   */
  private degreeQuality(deg: number): 'bright' | 'gentle' | 'dark' {
    const n = this.scalePCs.length;
    if (n === 0) return 'bright';
    const d = ((deg % n) + n) % n;
    const root = this.scalePCs[d];
    const third = (((this.scalePCs[(d + 2) % n] - root) % 12) + 12) % 12;
    const fifth = (((this.scalePCs[(d + 4) % n] - root) % 12) + 12) % 12;
    if (fifth !== 7) return 'dark';   // diminished / augmented — the jarring one
    if (third === 4) return 'bright'; // major third
    return 'gentle';                  // minor third but stable fifth (ii, vi)
  }

  /** Choose the next scale degree. Keeps the harmony genuinely roaming (so the
   *  bed keeps evolving) while *weighting* toward bright chords rather than
   *  filtering to them — that earlier filter pinned the progression to I-IV-V
   *  and it stopped sounding like it was shifting. Higher deviation flattens
   *  the bias for more adventurous motion. */
  private advanceDegree() {
    const n = this.scalePCs.length;
    const dev = this.config.deviation;

    if (n >= 6) {
      // Spread of candidate next degrees (small steps + plagal/dominant leaps).
      const moves = [1, 2, 3, 4, 5, 6, -1, -2, -3];
      const cands = moves.map((m) => (((this.currentDegree + m) % n) + n) % n);

      // Weight each candidate: bright chords most likely, gentle minors keep
      // things moving, diminished kept rare. Deviation lifts the floor so the
      // walk grows bolder and more varied as you turn it up.
      const weights = cands.map((d) => {
        const q = this.degreeQuality(d);
        const base = q === 'bright' ? 4 : q === 'gentle' ? 1.8 : 0.25;
        return base + dev * 2.5;
      });

      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      let pick = cands[0];
      for (let i = 0; i < cands.length; i++) {
        r -= weights[i];
        if (r <= 0) { pick = cands[i]; break; }
      }
      this.currentDegree = pick;
      return;
    }

    // Pentatonic / custom scales have no dark diatonic thirds to avoid, so a
    // gentle bright upward walk is enough.
    if (Math.random() < dev * 0.45) {
      const leaps = [3, 4, 5, 2, -1, -2];
      this.currentDegree += leaps[Math.floor(Math.random() * leaps.length)];
    } else {
      const moves = [1, 1, 3, 2, -1, -2];
      const weights = [4, 4, 3, 2, 2, 1];
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      let pick = 0;
      for (let i = 0; i < moves.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pick = moves[i];
          break;
        }
      }
      this.currentDegree += pick;
    }
    this.currentDegree = ((this.currentDegree % n) + n) % n;
  }

  private nextChord(initial: boolean) {
    if (!initial) this.advanceDegree();
    this.chordIndex++;
    this.applyChord(true);

    this.chordStart = performance.now();
    this.chordDurationMs = this.flowDurationMs();

    if (this.changeTimer !== null) clearTimeout(this.changeTimer);
    this.changeTimer = window.setTimeout(() => {
      if (this.running) this.nextChord(false);
    }, this.chordDurationMs);
  }

  /** Build the current chord and voice-lead all voices onto it. */
  private applyChord(trigger: boolean) {
    const { tones, root } = buildChordPitchClasses(
      this.scalePCs,
      this.currentDegree,
      this.config.suspension,
    );

    // Occasional modal-interchange colour: borrow a BRIGHT tone (Lydian-style
    // #11 / add9 sparkle) instead of a dark one. Lower rate so it stays a
    // pleasant surprise rather than a constant.
    const chordPCs = [...tones];
    if (Math.random() < this.config.deviation * 0.2) {
      chordPCs.push(((tones[Math.floor(Math.random() * tones.length)] + 1) % 12 + 12) % 12);
    }

    // Generate every chord-tone MIDI candidate across the usable range.
    const candidates: number[] = [];
    for (let midi = 28; midi <= 88; midi++) {
      if (chordPCs.includes(((midi % 12) + 12) % 12)) candidates.push(midi);
    }

    // Decide which voices sound this chord (sparseness opens up space).
    const activeCount = Math.max(2, Math.round(NUM_VOICES * (1 - this.config.sparseness * 0.7)));
    const activeSet = new Set(FILL_ORDER.slice(0, activeCount));

    const usedMidi: number[] = [];

    this.voices.forEach((voice) => {
      const reg = VOICE_REGISTERS[voice.id];

      if (!activeSet.has(voice.id)) {
        // Rest this voice.
        if (voice.currentMidi !== null) {
          this.onVoiceTrigger(voice.id, null, this.glideSeconds(), false);
        }
        voice.currentMidi = null;
        voice.isCommon = false;
        return;
      }

      // The bass voice anchors the chord root for a stable foundation.
      let target: number;
      if (voice.id === 0) {
        target = this.nearestCandidate(
          candidates.filter((m) => ((m % 12) + 12) % 12 === root),
          voice.currentMidi ?? reg.center,
          reg,
          [],
        );
      } else {
        const anchor = voice.currentMidi ?? reg.center;
        target = this.nearestCandidate(candidates, anchor, reg, usedMidi);
      }

      usedMidi.push(target);

      const isCommon = voice.currentMidi === target;
      voice.isCommon = isCommon;

      if (trigger && !isCommon) {
        // Moving voice glides to its new note; fresh voices fade in.
        this.onVoiceTrigger(voice.id, midiToFreq(target), this.glideSeconds(), false);
      } else if (voice.currentMidi === null) {
        this.onVoiceTrigger(voice.id, midiToFreq(target), this.glideSeconds(), false);
      }
      // Common tone: deliberately do nothing — let it keep ringing.

      voice.currentMidi = target;
    });

    this.chordName = nameChord(
      this.voices.map((v) => v.currentMidi).filter((m): m is number => m !== null),
    );
    this.emitState();
  }

  /** Nearest in-range chord candidate to an anchor, avoiding clustering. */
  private nearestCandidate(
    candidates: number[],
    anchor: number,
    reg: { min: number; max: number },
    used: number[],
  ): number {
    let best = anchor;
    let bestScore = Infinity;
    for (const m of candidates) {
      let score = Math.abs(m - anchor);
      // Soft penalty for straying outside the voice's register.
      if (m < reg.min) score += (reg.min - m) * 1.5;
      if (m > reg.max) score += (m - reg.max) * 1.5;
      // Avoid doubling the exact same pitch another voice just took.
      if (used.some((u) => Math.abs(u - m) < 1)) score += 24;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  private tick = () => {
    if (!this.running) return;
    // The progress bar only needs a smooth-enough refresh; emitting every frame
    // forces a full React re-render 60×/s and piles onto the audio thread.
    const now = performance.now();
    if (now - this.lastEmit >= 66) {
      this.lastEmit = now;
      this.emitState();
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private emitState() {
    const elapsed = performance.now() - this.chordStart;
    const progress = Math.max(0, Math.min(1, elapsed / this.chordDurationMs));
    this.onState({
      voices: this.voices.map((v) => ({ ...v })),
      chordName: this.chordName,
      chordIndex: this.chordIndex,
      progress,
      notes: this.voices.map((v) => v.currentMidi),
    });
  }
}
