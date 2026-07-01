import React, { useRef, useState, useEffect } from 'react';

interface KnobProps {
  label: string;
  value: number; // 0 to 1
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (val: number) => string;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  onChange,
  step = 0.01,
  formatValue = (v) => `${Math.round(v * 100)}%`
}) => {
  const knobRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startValue, setStartValue] = useState(0);

  // Map value [0, 1] to angle [-135, 135] degrees
  const minAngle = -135;
  const maxAngle = 135;
  const currentAngle = minAngle + value * (maxAngle - minAngle);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setStartY(e.clientY);
    setStartValue(value);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsDragging(true);
    setStartY(e.touches[0].clientY);
    setStartValue(value);
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.001; // Scale wheel scroll
    const newValue = Math.min(1, Math.max(0, value + delta));
    onChange(newValue);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const deltaY = startY - e.clientY; // drag up increases value
      const sensitivity = 200; // pixels of drag to span full range
      const deltaValue = deltaY / sensitivity;
      const newValue = Math.min(1, Math.max(0, startValue + deltaValue));
      
      // Quantize to step
      const steppedVal = Math.round(newValue / step) * step;
      onChange(Number(steppedVal.toFixed(4)));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isDragging) return;
      const deltaY = startY - e.touches[0].clientY;
      const sensitivity = 200;
      const deltaValue = deltaY / sensitivity;
      const newValue = Math.min(1, Math.max(0, startValue + deltaValue));
      
      const steppedVal = Math.round(newValue / step) * step;
      onChange(Number(steppedVal.toFixed(4)));
    };

    const handleTouchEnd = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging, startY, startValue, onChange, step]);

  return (
    <div 
      className="knob-component"
      style={{
        display: 'flex',
        flexDirection: 'column',
        flexWrap: 'nowrap',
        alignItems: 'center',
        userSelect: 'none',
        width: '80px'
      }}
    >
      {/* Knob Value Label */}
      <span 
        style={{
          fontFamily: "'Share Tech Mono', monospace",
          fontSize: '10px',
          color: isDragging ? 'var(--color-accent)' : 'var(--color-text-secondary)',
          marginBottom: '4px',
          height: '12px',
          letterSpacing: '0.05em'
        }}
      >
        {formatValue(value)}
      </span>

      {/* Tactile Rotary Body */}
      <div
        ref={knobRef}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        onWheel={handleWheel}
        style={{
          position: 'relative',
          cursor: 'ns-resize',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '50%',
          backgroundColor: '#17181d',
          border: '1px solid #282a33',
          padding: '6px',
          width: '52px',
          height: '52px',
          boxSizing: 'border-box',
          boxShadow: isDragging
            ? '0 0 15px rgba(78, 168, 255, 0.45), inset 0 2px 4px rgba(0,0,0,0.9)'
            : '0 4px 6px rgba(0,0,0,0.4), inset 0 1px 2px rgba(255,255,255,0.05)',
          transition: 'box-shadow 0.2s ease'
        }}
      >
        {/* Value arc background track */}
        <svg 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            transform: 'rotate(-90deg)'
          }}
        >
          <circle
            cx="26"
            cy="26"
            r="21"
            fill="none"
            stroke="#0f1013"
            strokeWidth="3"
            strokeDasharray="96 132"
            strokeDashoffset="-18"
            strokeLinecap="round"
          />
          {/* Active value glowing arc */}
          <circle
            cx="26"
            cy="26"
            r="21"
            fill="none"
            stroke={isDragging ? '#8cc8ff' : '#4ea8ff'}
            strokeWidth="3"
            strokeDasharray={`${value * 96} 132`}
            strokeDashoffset="-18"
            strokeLinecap="round"
            style={{
              transition: isDragging ? 'none' : 'stroke-dasharray 0.08s ease-out',
              filter: 'drop-shadow(0 0 2px rgba(78, 168, 255, 0.5))'
            }}
          />
        </svg>

        {/* Physical Knob Center Face */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #373945 0%, #1a1b22 100%)',
            border: '1px solid #111216',
            width: '36px',
            height: '36px',
            boxSizing: 'border-box',
            transform: `rotate(${currentAngle}deg)`,
            transition: isDragging ? 'none' : 'transform 0.08s ease-out',
            boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.08), 0 2px 4px rgba(0,0,0,0.6)'
          }}
        >
          {/* Position Indicator line */}
          <div 
            style={{
              position: 'absolute',
              top: '3px',
              width: '2px',
              height: '6px',
              borderRadius: '1px',
              backgroundColor: 'var(--color-accent)',
              boxShadow: '0 0 4px #4ea8ff'
            }} 
          />
        </div>
      </div>

      {/* Label */}
      <span 
        style={{
          fontFamily: "'Share Tech Mono', monospace",
          fontSize: '10px',
          color: isDragging ? 'white' : 'var(--color-text-secondary)',
          fontWeight: 500,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginTop: '6px',
          textAlign: 'center',
          transition: 'color 0.2s ease'
        }}
      >
        {label}
      </span>
    </div>
  );
};
