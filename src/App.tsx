import { useState, useEffect, useRef } from 'react';
import { Power, Shuffle, RefreshCw, Sparkles, HelpCircle } from 'lucide-react';
import { AudioEngine } from './audio/audioEngine';
import type { SynthParams, InstrumentInfo, InstrumentId } from './audio/audioEngine';
import type { ScaleName } from './audio/scales';
import type { ChordEngineState } from './audio/chordEngine';
import { NOTE_NAMES } from './audio/scales';
import { Knob } from './components/Knob';
import { XYPad } from './components/XYPad';
import { Visualizer } from './components/Visualizer';
import { ScaleSelector } from './components/ScaleSelector';
import { InstrumentSelector } from './components/InstrumentSelector';
import { KeyboardPanel } from './components/KeyboardPanel';
import { FL_KEY_TO_SEMI } from './components/flKeyMap';

interface Preset {
  name: string;
  rootNote: string;
  scaleName: ScaleName;
  params: SynthParams;
}

// Seven character presets, gentle -> dramatic (SpaceWalk-inspired).
const PRESETS: Record<string, Preset> = {
  stillness: {
    name: 'Stillness', rootNote: 'C', scaleName: 'pentatonicMajor',
    params: { flow: 0.9, sparseness: 0.5, suspension: 0.35, deviation: 0.06, warmth: 0.62, movement: 0.28, shimmer: 0.45, space: 0.86, width: 0.78, drive: 0.08 },
  },
  drifting: {
    name: 'Drifting', rootNote: 'F', scaleName: 'mixolydian',
    params: { flow: 0.78, sparseness: 0.32, suspension: 0.45, deviation: 0.14, warmth: 0.68, movement: 0.36, shimmer: 0.52, space: 0.84, width: 0.86, drive: 0.1 },
  },
  daybreak: {
    name: 'Daybreak', rootNote: 'D', scaleName: 'major',
    params: { flow: 0.72, sparseness: 0.3, suspension: 0.35, deviation: 0.14, warmth: 0.72, movement: 0.34, shimmer: 0.56, space: 0.86, width: 0.84, drive: 0.09 },
  },
  aurora: {
    name: 'Aurora', rootNote: 'A', scaleName: 'lydian',
    params: { flow: 0.68, sparseness: 0.28, suspension: 0.6, deviation: 0.22, warmth: 0.78, movement: 0.42, shimmer: 0.64, space: 0.9, width: 0.92, drive: 0.08 },
  },
  voyager: {
    name: 'Voyager', rootNote: 'G', scaleName: 'mixolydian',
    params: { flow: 0.62, sparseness: 0.26, suspension: 0.5, deviation: 0.28, warmth: 0.72, movement: 0.48, shimmer: 0.6, space: 0.92, width: 0.94, drive: 0.1 },
  },
  nebula: {
    name: 'Nebula', rootNote: 'D#', scaleName: 'lydian',
    params: { flow: 0.58, sparseness: 0.26, suspension: 0.7, deviation: 0.35, warmth: 0.74, movement: 0.52, shimmer: 0.7, space: 0.95, width: 0.96, drive: 0.1 },
  },
  meridian: {
    name: 'Meridian', rootNote: 'E', scaleName: 'mixolydian',
    params: { flow: 0.52, sparseness: 0.26, suspension: 0.5, deviation: 0.3, warmth: 0.72, movement: 0.56, shimmer: 0.62, space: 0.9, width: 0.92, drive: 0.1 },
  },
};

// MIDI note for the FL keyboard's base (the Z key). C3 keeps the lower octave
// in a warm pad register and the upper octave singing on top.
const KEY_BASE = 48;

const NOTE_LABELS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function midiLabel(midi: number | null): string {
  if (midi === null) return '–';
  return `${NOTE_LABELS[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [rootNote, setRootNote] = useState('C');
  const [scaleName, setScaleName] = useState<ScaleName>('pentatonicMajor');
  const [customActiveNotes, setCustomActiveNotes] = useState<boolean[]>(Array(12).fill(true));
  const [activePreset, setActivePreset] = useState('stillness');
  const [showInfo, setShowInfo] = useState(false);
  const [evolving, setEvolving] = useState(false);
  const [automating, setAutomating] = useState(false);
  const [params, setParams] = useState<SynthParams>(PRESETS.stillness.params);
  const [chord, setChord] = useState<ChordEngineState | null>(null);
  const [instruments, setInstruments] = useState<InstrumentInfo[]>([]);
  const [latched, setLatched] = useState<Set<number>>(new Set());

  const audioEngineRef = useRef<AudioEngine | null>(null);

  useEffect(() => {
    const engine = new AudioEngine(
      (state) => setChord(state),
      (drifted) => setParams({ ...drifted }),
    );
    audioEngineRef.current = engine;
    (window as any).engine = engine;
    setInstruments(engine.getInstruments());

    const def = PRESETS.stillness;
    (Object.keys(def.params) as Array<keyof SynthParams>).forEach((k) =>
      engine.updateParameter(k, def.params[k]),
    );
    engine.setScale(def.rootNote, def.scaleName);

    return () => {
      engine.stop();
      delete (window as any).engine;
    };
  }, []);

  const handlePowerToggle = async () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop();
      setLatched(new Set());
      setAutomating(false);
      setIsPlaying(false);
    } else {
      await engine.start();
      setIsPlaying(true);
    }
  };

  const handleParamChange = (name: keyof SynthParams, val: number) => {
    setParams((prev) => ({ ...prev, [name]: val }));
    audioEngineRef.current?.updateParameter(name, val);
  };

  const handleXYChange = (x: number, y: number) => {
    handleParamChange('space', x);
    handleParamChange('shimmer', y);
  };

  const handleRootChange = (note: string) => {
    setRootNote(note);
    audioEngineRef.current?.setScale(note, scaleName, customActiveNotes);
  };

  const handleScaleChange = (scale: ScaleName) => {
    setScaleName(scale);
    audioEngineRef.current?.setScale(rootNote, scale, customActiveNotes);
  };

  const handleCustomNotesChange = (notes: boolean[]) => {
    setCustomActiveNotes(notes);
    audioEngineRef.current?.setScale(rootNote, 'custom', notes);
  };

  const handlePresetChange = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    setActivePreset(key);
    setRootNote(preset.rootNote);
    setScaleName(preset.scaleName);
    setParams(preset.params);
    const engine = audioEngineRef.current;
    if (engine) {
      (Object.keys(preset.params) as Array<keyof SynthParams>).forEach((k) =>
        engine.updateParameter(k, preset.params[k]),
      );
      engine.setScale(preset.rootNote, preset.scaleName);
      engine.regenerate();
    }
  };

  const handleRandomize = () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    setParams({ ...engine.randomizeParameters() });
  };

  const handleRegenerate = () => audioEngineRef.current?.regenerate();

  const handleInstrumentToggle = (id: InstrumentId, enabled: boolean) => {
    audioEngineRef.current?.setInstrumentEnabled(id, enabled);
    setInstruments((prev) => prev.map((i) => (i.id === id ? { ...i, enabled } : i)));
  };

  const handleInstrumentVolume = (id: InstrumentId, level: number) => {
    audioEngineRef.current?.setInstrumentVolume(id, level);
    setInstruments((prev) => prev.map((i) => (i.id === id ? { ...i, level } : i)));
  };

  const handleInstrumentRate = (id: InstrumentId, speed: number) => {
    audioEngineRef.current?.setInstrumentRate(id, speed);
    setInstruments((prev) => prev.map((i) => (i.id === id ? { ...i, speed } : i)));
  };

  const handleAutomateToggle = () => {
    const next = !automating;
    setAutomating(next);
    audioEngineRef.current?.setAutomate(next);
  };

  // While auto-mixing, mirror the engine's live volume/rate values onto the
  // sliders so the panel visibly animates.
  useEffect(() => {
    if (!automating) return;
    const id = setInterval(() => {
      const eng = audioEngineRef.current;
      if (eng) setInstruments(eng.getInstruments());
    }, 600);
    return () => clearInterval(id);
  }, [automating]);

  const handleEvolveToggle = () => {
    const next = !evolving;
    setEvolving(next);
    audioEngineRef.current?.setEvolve(next);
  };

  // Latch / un-latch a played note across every enabled layer.
  const toggleManualNote = (midi: number) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    engine.toggleManualNote(midi);
    setLatched((prev) => {
      const next = new Set(prev);
      if (next.has(midi)) next.delete(midi);
      else next.add(midi);
      return next;
    });
  };

  const clearManualNotes = () => {
    audioEngineRef.current?.clearManualNotes();
    setLatched(new Set());
  };

  // FL-style typing keyboard. Only active while the engine is playing. Keys
  // latch (toggle) the drone; Backspace/Delete clears everything held.
  useEffect(() => {
    if (!isPlaying) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA')) return;

      if (e.code === 'Backspace' || e.code === 'Delete') {
        e.preventDefault();
        audioEngineRef.current?.clearManualNotes();
        setLatched(new Set());
        return;
      }

      const semi = FL_KEY_TO_SEMI[e.code];
      if (semi === undefined) return;
      e.preventDefault();

      const midi = KEY_BASE + semi;
      audioEngineRef.current?.toggleManualNote(midi);
      setLatched((prev) => {
        const next = new Set(prev);
        if (next.has(midi)) next.delete(midi);
        else next.add(midi);
        return next;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPlaying]);

  const notes = chord?.notes ?? [];
  const chordName = chord?.chordName ?? '—';
  const progress = chord?.progress ?? 0;

  const rootLabel = NOTE_NAMES.indexOf(rootNote) >= 0 ? rootNote : '';

  return (
    <div className="app-shell">
      {/* ===== Topbar ===== */}
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">◍</div>
          <div>
            <h1 className="brand-title">DRONE</h1>
            <span className="brand-subtitle">Generative Ambient Instrument</span>
          </div>
        </div>

        <div className="topbar-status">
          <div className="status-chord">
            <span className="status-chord-name">{chordName}</span>
            <span className="status-chord-sub">{rootLabel} {scaleName}</span>
          </div>
          <div className="status-progress" title="Chord progress">
            <div className="status-progress-bar" style={{ width: `${progress * 100}%`, opacity: isPlaying ? 1 : 0.2 }} />
          </div>
        </div>

        <div className="transport">
          <button onClick={() => setShowInfo(!showInfo)} className={`icon-btn ${showInfo ? 'active' : ''}`} title="About">
            <HelpCircle size={16} />
          </button>
          <button onClick={handleRegenerate} className="icon-btn" title="New progression" disabled={!isPlaying}>
            <RefreshCw size={16} />
          </button>
          <button onClick={handleRandomize} className="icon-btn" title="Randomize macros">
            <Shuffle size={16} />
          </button>
          <button onClick={handleEvolveToggle} className={`icon-btn ${evolving ? 'active' : ''}`} title="Auto-evolve">
            <Sparkles size={16} />
          </button>
          <button onClick={handlePowerToggle} className={`power-btn ${isPlaying ? 'active' : 'standby'}`}>
            <Power size={16} />
            <span>{isPlaying ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </header>

      {/* ===== Left sidebar — instrument layers ===== */}
      <aside className="sidebar">
        <InstrumentSelector
          instruments={instruments}
          automating={automating}
          onAutomate={handleAutomateToggle}
          onToggle={handleInstrumentToggle}
          onVolume={handleInstrumentVolume}
          onRate={handleInstrumentRate}
        />
      </aside>

      {/* ===== Center stage ===== */}
      <main className="stage">
        {/* Visualizer hero with overlaid chord readout */}
        <section className="visualizer-hero">
          <div className="visualizer-inner">
            <Visualizer
              analyser={audioEngineRef.current?.analyserNode ?? null}
              waveAnalyser={audioEngineRef.current?.waveAnalyserNode ?? null}
              isActive={isPlaying}
            />
          </div>
          <span className="chord-hero-tag">{isPlaying ? 'live' : 'standby'}</span>
          <div className="chord-hero-overlay">
            <span className="chord-hero-name">{chordName}</span>
            <span className="chord-hero-sub">{rootLabel} {scaleName}</span>
          </div>
        </section>

        {/* XY pad + scale selector */}
        <div className="stage-mid">
          <section className="stage-panel module module-sound">
            <div className="module-head"><span className="module-title">Field</span><span className="module-tag">size × shimmer</span></div>
            <div className="xypad-wrapper">
              <XYPad x={params.space} y={params.shimmer} onChange={handleXYChange} xLabel="Size" yLabel="Shimmer" />
            </div>
          </section>
          <section className="stage-panel">
            <div className="module-head"><span className="module-title">Harmony</span><span className="module-tag">root &amp; scale</span></div>
            <ScaleSelector
              rootNote={rootNote}
              scaleName={scaleName}
              customActiveNotes={customActiveNotes}
              activeMidiNotes={notes}
              onRootChange={handleRootChange}
              onScaleChange={handleScaleChange}
              onCustomNotesChange={handleCustomNotesChange}
            />
          </section>
        </div>

        {/* FL keyboard pinned full width */}
        <KeyboardPanel
          base={KEY_BASE}
          latched={latched}
          disabled={!isPlaying}
          onToggle={toggleManualNote}
          onClear={clearManualNotes}
        />
      </main>

      {/* ===== Right rail — presets + knob groups + voice grid ===== */}
      <aside className="right-rail">
        <div className="right-rail-section">
          <span className="panel-header-text">Character</span>
          <div className="preset-rail">
            {Object.keys(PRESETS).map((key) => (
              <button
                key={key}
                onClick={() => handlePresetChange(key)}
                className={`preset-chip ${activePreset === key ? 'active' : ''}`}
              >
                {PRESETS[key].name}
              </button>
            ))}
          </div>
        </div>

        <div className="right-rail-section module module-harmony">
          <div className="module-head"><span className="module-title">Harmony</span><span className="module-tag">chord engine</span></div>
          <div className="knob-row">
            <Knob label="Flow" value={params.flow} onChange={(v) => handleParamChange('flow', v)} />
            <Knob label="Sparseness" value={params.sparseness} onChange={(v) => handleParamChange('sparseness', v)} />
            <Knob label="Suspension" value={params.suspension} onChange={(v) => handleParamChange('suspension', v)} />
            <Knob label="Deviation" value={params.deviation} onChange={(v) => handleParamChange('deviation', v)} />
          </div>
        </div>

        <div className="right-rail-section module module-sound">
          <div className="module-head"><span className="module-title">Sound</span><span className="module-tag">tone &amp; motion</span></div>
          <div className="knob-row">
            <Knob label="Warmth" value={params.warmth} onChange={(v) => handleParamChange('warmth', v)} />
            <Knob label="Movement" value={params.movement} onChange={(v) => handleParamChange('movement', v)} />
            <Knob label="Shimmer" value={params.shimmer} onChange={(v) => handleParamChange('shimmer', v)} />
            <Knob label="Drive" value={params.drive} onChange={(v) => handleParamChange('drive', v)} />
          </div>

          <div className="module-head"><span className="module-title">Space</span><span className="module-tag">reverb &amp; field</span></div>
          <div className="knob-stack">
            <Knob label="Size" value={params.space} onChange={(v) => handleParamChange('space', v)} formatValue={(v) => `${Math.round(2 + v * 16)}s`} />
            <Knob label="Width" value={params.width} onChange={(v) => handleParamChange('width', v)} />
          </div>
        </div>

        <div className="right-rail-section module module-monitor">
          <div className="module-head"><span className="module-title">Monitor</span><span className="module-tag">{isPlaying ? 'live' : 'standby'}</span></div>
          <div className="voice-grid">
            {Array(6).fill(null).map((_, i) => {
              const midi = notes[i] ?? null;
              const active = midi !== null;
              return (
                <div key={i} className={`voice-cell ${active ? 'active' : ''}`}>
                  <span className="voice-id">V{i + 1}</span>
                  <span className="voice-note">{midiLabel(midi)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {showInfo && (
          <div className="info-panel">
            <p>
              <strong>DRONE</strong> is a generative ambient instrument. Its Evolving Chord Engine
              walks slow, luminous progressions using common-tone voice-leading — shared notes ring
              on across changes while moving voices glide, so the harmony breathes rather than restarts.
            </p>
            <p>
              <strong>Harmony</strong> shapes the progression: <em>Flow</em> sets pace and smoothness,
              <em> Sparseness</em> opens space, <em>Suspension</em> colours chords from triadic to
              quartal, and <em>Deviation</em> adds surprise. <strong>Sound</strong> and <strong>Space</strong> sculpt
              the lush pad, shimmer and reverb. Press <em>Evolve</em> to let it reinvent itself.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
