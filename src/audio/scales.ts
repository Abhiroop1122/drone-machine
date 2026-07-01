// Scales and Frequency utilities for the Generative Drone Machine

export type ScaleName = 'major' | 'mixolydian' | 'minor' | 'dorian' | 'lydian' | 'pentatonicMinor' | 'pentatonicMajor' | 'phrygian' | 'custom';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const SCALE_INTERVALS: Record<Exclude<ScaleName, 'custom'>, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],            // Major / Ionian (Bright, jolly, open)
  mixolydian: [0, 2, 4, 5, 7, 9, 10],       // Mixolydian (Bright with a warm 7th — happy + floating)
  minor: [0, 2, 3, 5, 7, 8, 10],            // Natural Minor (Aeolian)
  dorian: [0, 2, 3, 5, 7, 9, 10],           // Dorian (Mysterious, warm)
  lydian: [0, 2, 4, 6, 7, 9, 11],           // Lydian (Ethereal, bright)
  pentatonicMinor: [0, 3, 5, 7, 10],        // Pentatonic Minor (Safe, meditative)
  pentatonicMajor: [0, 2, 4, 7, 9],         // Pentatonic Major (Warm, open)
  phrygian: [0, 1, 3, 5, 7, 8, 10]          // Phrygian (Dark, floating)
};

export const CHORD_PROGRESSIONS: Record<Exclude<ScaleName, 'custom'>, number[][]> = {
  major: [
    [0, 2, 4, 6], // I (Maj7 — open, luminous)
    [3, 5, 0, 2], // IV (6/9 add9 — soaring, bright)
    [4, 6, 1, 3], // V (Sus2/9 — floaty, hopeful)
    [1, 3, 4, 6]  // ii (Open sus2/add9 shape)
  ],
  mixolydian: [
    [0, 2, 4, 6], // I (Dom7 sus — bright, folk-float)
    [3, 5, 0, 2], // IV (Maj7 add9 — warm)
    [6, 1, 3, 5], // VII (Floaty major-seven)
    [4, 6, 1, 3]  // v (Sus2/sus4 hybrid)
  ],
  minor: [
    [0, 1, 4, 6], // i (Sus2/7 - ambiguous, open)
    [5, 1, 2, 4], // VI (Quartal/add9 shape)
    [2, 4, 6, 0], // III (Floaty major-seven sound)
    [6, 1, 3, 5]  // VII (Open sus4 chord)
  ],
  dorian: [
    [0, 3, 4, 6], // i (Dorian sus4 - ambiguous, open)
    [3, 5, 0, 1], // IV (Open 6/9-style shape)
    [6, 2, 3, 5], // VII (Floaty quartal harmony)
    [4, 0, 1, 3]  // v (Sus2/sus4 hybrid)
  ],
  lydian: [
    [0, 3, 4, 6], // I (Lydian maj7#11 - extremely ethereal!)
    [1, 4, 5, 0], // II (Open sus2/9 sound)
    [4, 6, 1, 2], // V (Ethereal major-seven sound)
    [5, 0, 1, 3]  // vi (Sus2 drone)
  ],
  phrygian: [
    [0, 3, 4, 6], // i (Phrygian sus4 - dark, floaty)
    [1, 3, 4, 6], // II (Open major-seven sound)
    [2, 5, 6, 1], // III (Floaty quartal)
    [4, 0, 1, 3]  // vii (Ambient minor sus)
  ],
  pentatonicMinor: [
    [0, 1, 3], // i (Sus2/5 - ambiguous)
    [1, 3, 4], // III (Open major-like)
    [2, 4, 0], // iv (Quartal sus4)
    [3, 4, 1]  // v (Sus2 drone)
  ],
  pentatonicMajor: [
    [0, 2, 3], // I (Sus2/5 - open)
    [4, 0, 2], // vi (Sus2/sus4 hybrid)
    [3, 0, 1], // IV (Quartal sus4)
    [1, 3, 4]  // ii (Ambient open sound)
  ]
};

/**
 * Converts a MIDI note number to frequency in Hz.
 */
export function midiToFreq(midi: number): number {
  return 432 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Converts a note name and octave (e.g. "C4") to a MIDI note number.
 */
export function noteToMidi(noteName: string): number {
  const match = noteName.match(/^([A-G]#?|b?)(-?\d+)$/);
  if (!match) return 60;
  
  let name = match[1];
  const octave = parseInt(match[2], 10);
  
  // Normalize flats to sharps
  if (name.startsWith('D') && name.endsWith('b')) name = 'C#';
  if (name.startsWith('E') && name.endsWith('b')) name = 'D#';
  if (name.startsWith('G') && name.endsWith('b')) name = 'F#';
  if (name.startsWith('A') && name.endsWith('b')) name = 'G#';
  if (name.startsWith('B') && name.endsWith('b')) name = 'A#';
  
  const semitoneIndex = NOTE_NAMES.indexOf(name);
  if (semitoneIndex === -1) return 60;
  
  return (octave + 1) * 12 + semitoneIndex;
}

/**
 * Converts a MIDI note number to note name (e.g. 60 -> "C4").
 */
export function midiToNoteName(midi: number): string {
  const noteIndex = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
}

/**
 * Returns the pitch-class set (0-11, relative to C) for a given root + scale.
 */
export function getScalePitchClasses(
  rootNoteName: string,
  scaleName: ScaleName,
  customActiveNotes?: boolean[]
): number[] {
  if (scaleName === 'custom' && customActiveNotes) {
    const pcs: number[] = [];
    for (let i = 0; i < 12; i++) if (customActiveNotes[i]) pcs.push(i);
    return pcs.length ? pcs : [0, 2, 4, 5, 7, 9, 11];
  }
  const root = NOTE_NAMES.indexOf(rootNoteName);
  const intervals = SCALE_INTERVALS[scaleName as Exclude<ScaleName, 'custom'>] ?? SCALE_INTERVALS.dorian;
  return intervals.map((iv) => (root + iv) % 12).sort((a, b) => a - b);
}

/**
 * Snaps an arbitrary MIDI note to the nearest member of a pitch-class set.
 */
export function snapToPitchClasses(midi: number, pitchClasses: number[]): number {
  if (pitchClasses.length === 0) return midi;
  let best = midi;
  let bestDist = Infinity;
  // Search a couple octaves around the target for the closest in-scale note
  for (let m = midi - 6; m <= midi + 6; m++) {
    if (pitchClasses.includes(((m % 12) + 12) % 12)) {
      const d = Math.abs(m - midi);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
  }
  return best;
}

/**
 * Builds a chord (set of pitch classes) on a given scale degree.
 * Returns chord-tone pitch classes (0-11) plus the root pitch class.
 *
 * suspension: 0 = pure triads/sevenths, 1 = sus/quartal/add9 colours.
 */
export function buildChordPitchClasses(
  scalePCs: number[],
  degreeIndex: number,
  suspension: number
): { root: number; tones: number[] } {
  const n = scalePCs.length;
  if (n === 0) return { root: 0, tones: [0] };

  const deg = ((degreeIndex % n) + n) % n;
  const root = scalePCs[deg];

  // Stacked-thirds diatonic chord: 1-3-5-7 by scale degree
  const third = scalePCs[(deg + 2) % n];
  const fifth = scalePCs[(deg + 4) % n];
  const seventh = scalePCs[(deg + 6) % n];
  const ninth = scalePCs[(deg + 1) % n];   // sus2 / add9 colour
  const fourth = scalePCs[(deg + 3) % n];  // sus4 / quartal colour

  const tones: number[] = [root, fifth];

  if (suspension < 0.33) {
    // Triadic / seventh territory
    tones.push(third, seventh);
  } else if (suspension < 0.66) {
    // Add9 / floaty major-seven territory
    tones.push(third, ninth, seventh);
  } else {
    // Quartal / sus territory — drop the third, lean on 4ths and 9ths
    tones.push(fourth, ninth);
    if (Math.random() < 0.5) tones.push(seventh);
  }

  return { root, tones: Array.from(new Set(tones)) };
}

/**
 * Returns a list of MIDI notes matching the scale configuration across a range of octaves.
 */
export function generateScaleMidiNotes(
  rootNoteName: string,
  scaleName: ScaleName,
  octaves: number[] = [2, 3, 4, 5],
  customActiveNotes?: boolean[] // Array of 12 booleans corresponding to standard chromatic notes from C
): number[] {
  const rootMidiBase = noteToMidi(`${rootNoteName}0`);
  const rootPitchClass = rootMidiBase % 12;
  
  const scaleMidiNotes: number[] = [];
  
  for (const octave of octaves) {
    const octaveStart = (octave + 1) * 12;
    
    if (scaleName === 'custom' && customActiveNotes) {
      for (let i = 0; i < 12; i++) {
        if (customActiveNotes[i]) {
          scaleMidiNotes.push(octaveStart + i);
        }
      }
    } else if (scaleName !== 'custom') {
      const intervals = SCALE_INTERVALS[scaleName];
      for (const interval of intervals) {
        const midi = octaveStart + rootPitchClass + interval;
        scaleMidiNotes.push(midi);
      }
    }
  }
  
  // Sort MIDI notes and remove duplicates
  return Array.from(new Set(scaleMidiNotes)).sort((a, b) => a - b);
}

/**
 * Produces a human-readable, ambient-friendly chord label from a set of
 * currently-sounding MIDI notes (e.g. "Fsus2", "Am7", "Cadd9").
 * Best-effort: ambient voicings are intentionally ambiguous, so this favours
 * a calm, readable name over strict theoretical correctness.
 */
export function nameChord(midiNotes: number[]): string {
  const pcs = Array.from(new Set(midiNotes.map((m) => ((m % 12) + 12) % 12)));
  if (pcs.length === 0) return '—';

  // Lowest sounding note defines the bass/root for our purposes
  const bassMidi = Math.min(...midiNotes);
  const root = ((bassMidi % 12) + 12) % 12;
  const rel = new Set(pcs.map((p) => ((p - root) + 12) % 12));

  const has = (i: number) => rel.has(i);
  const name = NOTE_NAMES[root];

  let quality = '';
  const major3 = has(4);
  const minor3 = has(3);
  const fifth = has(7);
  const sus2 = has(2) && !major3 && !minor3;
  const sus4 = has(5) && !major3 && !minor3;
  const maj7 = has(11);
  const min7 = has(10);

  if (sus2) quality = 'sus2';
  else if (sus4) quality = 'sus4';
  else if (minor3) quality = min7 ? 'm7' : maj7 ? 'm(maj7)' : 'm';
  else if (major3) quality = maj7 ? 'maj7' : min7 ? '7' : '';
  else if (fifth) quality = '5';

  if ((major3 || minor3) && has(2) && !quality.includes('7')) quality += 'add9';

  return `${name}${quality}`;
}
