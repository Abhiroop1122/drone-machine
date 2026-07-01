import { NOTE_NAMES } from '../audio/scales';
import type { ScaleName } from '../audio/scales';

interface ScaleSelectorProps {
  rootNote: string;
  scaleName: ScaleName;
  customActiveNotes: boolean[];
  activeMidiNotes: (number | null)[];
  onRootChange: (note: string) => void;
  onScaleChange: (scale: ScaleName) => void;
  onCustomNotesChange: (notes: boolean[]) => void;
}

export const ScaleSelector: React.FC<ScaleSelectorProps> = ({
  rootNote,
  scaleName,
  customActiveNotes,
  activeMidiNotes,
  onRootChange,
  onScaleChange,
  onCustomNotesChange
}) => {
  // Preset scales list
  const presets: Array<{ name: ScaleName; label: string }> = [
    { name: 'major', label: 'Major' },
    { name: 'mixolydian', label: 'Mixolyd.' },
    { name: 'dorian', label: 'Dorian' },
    { name: 'lydian', label: 'Lydian' },
    { name: 'pentatonicMinor', label: 'Pent. Min' },
    { name: 'pentatonicMajor', label: 'Pent. Maj' },
    { name: 'minor', label: 'Minor' },
    { name: 'phrygian', label: 'Phrygian' },
    { name: 'custom', label: 'Custom' }
  ];

  // Helper to check if a note is currently sounding in any of the loops
  const isNoteSounding = (pitchClass: number) => {
    return activeMidiNotes.some((midi) => midi !== null && midi % 12 === pitchClass);
  };

  // Helper to check if a pitch class is active in the current scale definition
  const isPitchActive = (pitchClass: number) => {
    if (scaleName === 'custom') {
      return customActiveNotes[pitchClass];
    }
    
    const rootIndex = NOTE_NAMES.indexOf(rootNote);
    const scaleIntervals = {
      major: [0, 2, 4, 5, 7, 9, 11],
      mixolydian: [0, 2, 4, 5, 7, 9, 10],
      minor: [0, 2, 3, 5, 7, 8, 10],
      dorian: [0, 2, 3, 5, 7, 9, 10],
      lydian: [0, 2, 4, 6, 7, 9, 11],
      pentatonicMinor: [0, 3, 5, 7, 10],
      pentatonicMajor: [0, 2, 4, 7, 9],
      phrygian: [0, 1, 3, 5, 7, 8, 10]
    };

    const intervals = scaleIntervals[scaleName];
    const diff = (pitchClass - rootIndex + 12) % 12;
    return intervals.includes(diff);
  };

  const handleKeyClick = (pitchClass: number) => {
    if (scaleName !== 'custom') {
      const newCustomNotes = Array(12).fill(false).map((_, idx) => isPitchActive(idx));
      newCustomNotes[pitchClass] = !newCustomNotes[pitchClass];
      onCustomNotesChange(newCustomNotes);
      onScaleChange('custom');
    } else {
      const newCustomNotes = [...customActiveNotes];
      newCustomNotes[pitchClass] = !newCustomNotes[pitchClass];
      onCustomNotesChange(newCustomNotes);
    }
  };

  // Define layout structures for white and black keys on keyboard
  const keyboardKeys = [
    { pitchClass: 0, isBlack: false, name: 'C' },
    { pitchClass: 1, isBlack: true, name: 'C#' },
    { pitchClass: 2, isBlack: false, name: 'D' },
    { pitchClass: 3, isBlack: true, name: 'D#' },
    { pitchClass: 4, isBlack: false, name: 'E' },
    { pitchClass: 5, isBlack: false, name: 'F' },
    { pitchClass: 6, isBlack: true, name: 'F#' },
    { pitchClass: 7, isBlack: false, name: 'G' },
    { pitchClass: 8, isBlack: true, name: 'G#' },
    { pitchClass: 9, isBlack: false, name: 'A' },
    { pitchClass: 10, isBlack: true, name: 'A#' },
    { pitchClass: 11, isBlack: false, name: 'B' }
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.9rem',
        height: '100%',
        minHeight: 0,
        justifyContent: 'space-between',
        boxSizing: 'border-box'
      }}
    >
      {/* Selection Panel Grid */}
      <div className="scale-preset-grid">
        {/* Root Selector */}
        <div>
          <span className="panel-header-text" style={{ marginBottom: '6px' }}>
            Root Key
          </span>
          <div className="root-grid">
            {NOTE_NAMES.map((note) => (
              <button
                key={note}
                onClick={() => onRootChange(note)}
                className={`root-btn ${rootNote === note ? 'active' : ''}`}
              >
                {note}
              </button>
            ))}
          </div>
        </div>

        {/* Preset Formula Selector */}
        <div>
          <span className="panel-header-text" style={{ marginBottom: '6px' }}>
            Formula
          </span>
          <div className="formulas-container">
            {presets.map((preset) => (
              <button
                key={preset.name}
                onClick={() => onScaleChange(preset.name)}
                className={`formula-btn ${scaleName === preset.name ? 'active' : ''}`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Eurorack Keyboard Grid */}
      <div>
        <div className="keyboard-section-header" style={{ marginBottom: '6px' }}>
          <span className="panel-header-text" style={{ marginBottom: 0 }}>
            Note Matrix
          </span>
          <span style={{ fontSize: '9px', color: 'var(--color-text-dark)', fontFamily: "'Share Tech Mono', monospace" }}>
            {scaleName === 'custom' ? 'Click to edit notes' : 'Scale Lock Active'}
          </span>
        </div>
        
        {/* Piano Layout */}
        <div className="keyboard-pane">
          <div className="keyboard-key-bed">
            {/* Render White Keys */}
            {keyboardKeys
              .filter((k) => !k.isBlack)
              .map((key) => {
                const active = isPitchActive(key.pitchClass);
                const sounding = isNoteSounding(key.pitchClass);
                
                let keyClass = "white-key";
                if (sounding) keyClass += " sounding";
                else if (active) keyClass += " active";

                return (
                  <button
                    key={key.pitchClass}
                    onClick={() => handleKeyClick(key.pitchClass)}
                    className={keyClass}
                  >
                    <span className="key-label">
                      {key.name}
                    </span>
                    {sounding && <div className="sounding-dot" />}
                  </button>
                );
              })}

            {/* Float Black Keys */}
            {keyboardKeys.map((key) => {
              if (!key.isBlack) return null;
              
              // Left offsets percentages relative to white key splits
              let leftPercent = 0;
              if (key.pitchClass === 1) leftPercent = 14.28 * 0.72; // C#
              else if (key.pitchClass === 3) leftPercent = 14.28 * 1.76;  // D#
              else if (key.pitchClass === 6) leftPercent = 14.28 * 3.7; // F#
              else if (key.pitchClass === 8) leftPercent = 14.28 * 4.74; // G#
              else if (key.pitchClass === 10) leftPercent = 14.28 * 5.76; // A#

              const active = isPitchActive(key.pitchClass);
              const sounding = isNoteSounding(key.pitchClass);

              let keyClass = "black-key";
              if (sounding) keyClass += " sounding";
              else if (active) keyClass += " active";
              else keyClass += " inactive";

              return (
                <button
                  key={key.pitchClass}
                  onClick={() => handleKeyClick(key.pitchClass)}
                  className={keyClass}
                  style={{ left: `${leftPercent}%` }}
                >
                  <span className="key-label">
                    {key.name}
                  </span>
                  {sounding && <div className="sounding-dot" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
