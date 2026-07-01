import React, { useRef, useState, useEffect } from 'react';

interface XYPadProps {
  x: number; // 0 to 1
  y: number; // 0 to 1
  onChange: (x: number, y: number) => void;
  xLabel?: string;
  yLabel?: string;
}

export const XYPad: React.FC<XYPadProps> = ({
  x,
  y,
  onChange,
  xLabel = "Density",
  yLabel = "Atmosphere"
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [trail, setTrail] = useState<Array<{ x: number; y: number; alpha: number }>>([]);

  const updateCoordinates = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    
    // Normalize coordinates [0, 1]
    const relativeX = (clientX - rect.left) / rect.width;
    // Y axis: invert so up is 1, down is 0
    const relativeY = 1 - (clientY - rect.top) / rect.height;
    
    const clampX = Math.max(0, Math.min(1, relativeX));
    const clampY = Math.max(0, Math.min(1, relativeY));
    
    onChange(clampX, clampY);
    
    // Add point to visual trail
    setTrail((prev) => [
      { x: clampX, y: 1 - clampY, alpha: 1.0 },
      ...prev.slice(0, 12)
    ]);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    updateCoordinates(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsDragging(true);
    updateCoordinates(e.touches[0].clientX, e.touches[0].clientY);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      updateCoordinates(e.clientX, e.clientY);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isDragging) return;
      e.preventDefault();
      updateCoordinates(e.touches[0].clientX, e.touches[0].clientY);
    };

    const handleTouchEnd = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleTouchEnd);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging]);

  // Draw the grid and trails in canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // 1. Clear background
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(0, 0, w, h);

    // 2. Draw radar-like grid lines
    ctx.strokeStyle = '#1a2540';
    ctx.lineWidth = 1.0;
    
    // Grid lines (vertical and horizontal)
    const gridSize = 4;
    for (let i = 1; i < gridSize; i++) {
      const lineX = (w / gridSize) * i;
      const lineY = (h / gridSize) * i;
      
      // Vertical
      ctx.beginPath();
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, h);
      ctx.stroke();
      
      // Horizontal
      ctx.beginPath();
      ctx.moveTo(0, lineY);
      ctx.lineTo(w, lineY);
      ctx.stroke();
    }

    // Diagonal lines for modular grid feel
    ctx.strokeStyle = '#121a2e';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.moveTo(w, 0);
    ctx.lineTo(0, h);
    ctx.stroke();

    // Circular radar grids
    ctx.strokeStyle = '#141d33';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.4, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Draw trail particles
    trail.forEach((point, index) => {
      ctx.fillStyle = `rgba(78, 168, 255, ${point.alpha * 0.25})`;
      ctx.beginPath();
      ctx.arc(point.x * w, point.y * h, 4 + (index * 0.6), 0, Math.PI * 2);
      ctx.fill();
    });

    // Update trail alpha decays
    if (trail.length > 0) {
      const decayTimer = setTimeout(() => {
        setTrail((prev) =>
          prev
            .map((p) => ({ ...p, alpha: p.alpha * 0.9 }))
            .filter((p) => p.alpha > 0.05)
        );
      }, 30);
      return () => clearTimeout(decayTimer);
    }

    // 4. Draw active coordinate lines
    const puckX = x * w;
    const puckY = (1 - y) * h;

    ctx.strokeStyle = 'rgba(78, 168, 255, 0.15)';
    ctx.beginPath();
    ctx.moveTo(puckX, 0);
    ctx.lineTo(puckX, h);
    ctx.moveTo(0, puckY);
    ctx.lineTo(w, puckY);
    ctx.stroke();

    // 5. Draw glowing puck
    // Outer radial glow
    const gradient = ctx.createRadialGradient(puckX, puckY, 2, puckX, puckY, 14);
    gradient.addColorStop(0, 'rgba(140, 200, 255, 1)');
    gradient.addColorStop(0.3, 'rgba(78, 168, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(78, 168, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(puckX, puckY, 14, 0, Math.PI * 2);
    ctx.fill();

    // Core puck dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(puckX, puckY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }, [x, y, trail]);

  return (
    <div 
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        userSelect: 'none',
        boxSizing: 'border-box'
      }}
    >
      {/* Pad Header */}
      <div 
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0 4px',
          marginBottom: '6px',
          fontFamily: "'Share Tech Mono', monospace",
          fontSize: '9px',
          color: 'var(--color-text-dark)',
          textTransform: 'uppercase',
          letterSpacing: '0.15em'
        }}
      >
        <span>X: {xLabel} ({Math.round(x * 100)})</span>
        <span>Y: {yLabel} ({Math.round(y * 100)})</span>
      </div>

      {/* Main Touch area */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        style={{
          position: 'relative',
          flexGrow: 1,
          borderRadius: '8px',
          border: '1px solid var(--color-border)',
          boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.8)',
          overflow: 'hidden',
          cursor: isDragging ? 'none' : 'crosshair'
        }}
      >
        <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
};
