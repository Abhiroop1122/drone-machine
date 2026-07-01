import type { InstrumentInfo, InstrumentId } from '../audio/audioEngine';

interface Props {
  instruments: InstrumentInfo[];
  automating: boolean;
  onAutomate: () => void;
  onToggle: (id: InstrumentId, enabled: boolean) => void;
  onVolume: (id: InstrumentId, level: number) => void;
  onRate: (id: InstrumentId, speed: number) => void;
}

const GROUPS: { role: 'sustain' | 'struck'; label: string }[] = [
  { role: 'sustain', label: 'Sustain' },
  { role: 'struck', label: 'Struck' },
];

// Left-rail instrument rack: a scrolling column of compact cards grouped by role
// (Sustain → Struck) with section headers. Each card is a power toggle plus its
// own VOL and RATE faders. The Automate button lives in the rail header.
export function InstrumentSelector({ instruments, automating, onAutomate, onToggle, onVolume, onRate }: Props) {
  const renderCard = (inst: InstrumentInfo) => (
    <div key={inst.id} className={`inst-card ${inst.enabled ? 'active' : ''}`}>
      <button
        className="inst-card-toggle"
        onClick={() => onToggle(inst.id, !inst.enabled)}
        title={inst.enabled ? `${inst.name} — playing` : `${inst.name} — off`}
      >
        <span className="inst-dot" />
        <span className="inst-card-name">{inst.name}</span>
      </button>
      <div className="inst-slider inst-vol">
        <span className="inst-slider-tag">VOL</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={inst.level}
          disabled={!inst.enabled}
          onChange={(e) => onVolume(inst.id, parseFloat(e.target.value))}
          title={`Volume — ${Math.round(inst.level * 100)}%`}
        />
        <span className="inst-slider-val">{Math.round(inst.level * 100)}</span>
      </div>
      <div className="inst-slider inst-rate">
        <span className="inst-slider-tag">RATE</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={inst.speed}
          disabled={!inst.enabled}
          onChange={(e) => onRate(inst.id, parseFloat(e.target.value))}
          title={`Change rate — ${Math.round(inst.speed * 100)}% (left = slow, right = fast)`}
        />
        <span className="inst-slider-val">{Math.round(inst.speed * 100)}</span>
      </div>
    </div>
  );

  return (
    <>
      <div className="sidebar-head">
        <span className="rail-label">Instruments</span>
        <button
          className={`automate-btn ${automating ? 'active' : ''}`}
          onClick={onAutomate}
          title="Slowly, randomly automate every layer's volume & rate"
        >
          {automating ? '◆ Auto' : 'Automate'}
        </button>
      </div>
      <div className="sidebar-scroll">
        {GROUPS.map((group) => {
          const items = instruments.filter((i) => i.role === group.role);
          if (items.length === 0) return null;
          const activeCount = items.filter((i) => i.enabled).length;
          return (
            <div className="inst-group" key={group.role}>
              <div className="inst-group-head">
                <span>{group.label}</span>
                <span className="inst-group-count">{activeCount}/{items.length}</span>
              </div>
              {items.map(renderCard)}
            </div>
          );
        })}
      </div>
    </>
  );
}
