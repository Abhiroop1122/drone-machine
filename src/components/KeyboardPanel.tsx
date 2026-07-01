import { NOTE_NAMES } from '../audio/scales';

interface KeyDef {
  letter: string; // the physical key cap label (FL Studio typing layout)
  semi: number;   // semitones above the keyboard base note
}

// FL Studio "Typing keyboard to piano" layout (chromatic, two octaves).
// Lower octave on the Z/X row, upper octave on the Q/W row — identical key
// assignments to FL so muscle memory carries over.
const LOWER_ROW: KeyDef[] = [
  { letter: 'Z', semi: 0 },  { letter: 'S', semi: 1 },  { letter: 'X', semi: 2 },
  { letter: 'D', semi: 3 },  { letter: 'C', semi: 4 },  { letter: 'V', semi: 5 },
  { letter: 'G', semi: 6 },  { letter: 'B', semi: 7 },  { letter: 'H', semi: 8 },
  { letter: 'N', semi: 9 },  { letter: 'J', semi: 10 }, { letter: 'M', semi: 11 },
  { letter: ',', semi: 12 }, { letter: 'L', semi: 13 }, { letter: '.', semi: 14 },
  { letter: ';', semi: 15 }, { letter: '/', semi: 16 },
];

const UPPER_ROW: KeyDef[] = [
  { letter: 'Q', semi: 12 }, { letter: '2', semi: 13 }, { letter: 'W', semi: 14 },
  { letter: '3', semi: 15 }, { letter: 'E', semi: 16 }, { letter: 'R', semi: 17 },
  { letter: '5', semi: 18 }, { letter: 'T', semi: 19 }, { letter: '6', semi: 20 },
  { letter: 'Y', semi: 21 }, { letter: '7', semi: 22 }, { letter: 'U', semi: 23 },
  { letter: 'I', semi: 24 }, { letter: '9', semi: 25 }, { letter: 'O', semi: 26 },
  { letter: '0', semi: 27 }, { letter: 'P', semi: 28 },
];

const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

interface Props {
  base: number;          // MIDI note for semi 0 (keyboard base)
  latched: Set<number>;  // currently latched MIDI notes
  disabled: boolean;     // true when the engine is off
  onToggle: (midi: number) => void;
  onClear: () => void;
}

// A clickable on-screen mirror of the FL typing keyboard. Shows which physical
// key plays which note, highlights latched (droning) notes, and lets the player
// toggle notes with the mouse too. Latch behaviour: a key stays lit and keeps
// sounding until pressed again (or Clear).
export function KeyboardPanel({ base, latched, disabled, onToggle, onClear }: Props) {
  const noteName = (semi: number) => {
    const midi = base + semi;
    return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  };

  const renderRow = (row: KeyDef[]) =>
    row.map((k) => {
      const midi = base + k.semi;
      const isBlack = BLACK_PCS.has(((midi % 12) + 12) % 12);
      const isLatched = latched.has(midi);
      return (
        <button
          key={k.letter + k.semi}
          className={`key-cap ${isBlack ? 'black' : ''} ${isLatched ? 'latched' : ''}`}
          onClick={() => onToggle(midi)}
          disabled={disabled}
          title={`${k.letter} → ${noteName(k.semi)}`}
        >
          <span className="key-letter">{k.letter}</span>
          <span className="key-note">{noteName(k.semi)}</span>
        </button>
      );
    });

  return (
    <div className={`keys-panel ${disabled ? 'disabled' : ''}`}>
      <div className="keys-header">
        <span className="rail-label">Keyboard</span>
        <span className="keys-hint">
          {disabled ? 'press ON to play' : 'type to play · keys latch · ⌫ clears'}
        </span>
        <span className="keys-count">{latched.size} held</span>
        <button className="keys-clear-btn" onClick={onClear} disabled={disabled || latched.size === 0}>
          Clear
        </button>
      </div>
      <div className="keys-row">{renderRow(UPPER_ROW)}</div>
      <div className="keys-row">{renderRow(LOWER_ROW)}</div>
    </div>
  );
}
