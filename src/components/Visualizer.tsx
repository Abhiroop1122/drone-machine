import React, { useRef, useEffect } from 'react';
import * as Tone from 'tone';

interface VisualizerProps {
  analyser: Tone.Analyser | null;
  waveAnalyser: Tone.Analyser | null;
  isActive: boolean;
}

export const Visualizer: React.FC<VisualizerProps> = ({ analyser, waveAnalyser, isActive }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;

    // Buffer arrays
    const fftSize = analyser ? analyser.size : 256;
    const waveSize = waveAnalyser ? waveAnalyser.size : 256;
    
    const fftBuffer = new Float32Array(fftSize);
    const waveBuffer = new Float32Array(waveSize);

    const render = () => {
      // 1. Fade previous frame slightly for motion blur spectrogram
      ctx.fillStyle = 'rgba(7, 11, 20, 0.25)';
      ctx.fillRect(0, 0, w, h);

      // 2. Draw CRT Oscilloscope Grid lines
      ctx.strokeStyle = '#16203a';
      ctx.lineWidth = 0.5;
      
      // Horizontal grid lines
      const hGrid = 6;
      for (let i = 1; i < hGrid; i++) {
        const y = (h / hGrid) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Vertical grid lines
      const vGrid = 10;
      for (let i = 1; i < vGrid; i++) {
        const x = (w / vGrid) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Center crosshair markers (tiny ticks)
      ctx.strokeStyle = '#2a3a5a';
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2 - 10);
      ctx.lineTo(w / 2, h / 2 + 10);
      ctx.moveTo(w / 2 - 10, h / 2);
      ctx.lineTo(w / 2 + 10, h / 2);
      ctx.stroke();

      if (isActive && analyser && waveAnalyser) {
        // Retrieve data
        const fftData = analyser.getValue();
        const waveData = waveAnalyser.getValue();
        
        // Safety copy float arrays
        if (fftData instanceof Float32Array) fftBuffer.set(fftData);
        if (waveData instanceof Float32Array) waveBuffer.set(waveData);

        // 3. Draw logarithmic frequency spectrum background glow (Spectrograph)
        ctx.beginPath();
        ctx.moveTo(0, h);
        
        const renderLength = Math.floor(fftSize * 0.6); 
        
        for (let i = 0; i < renderLength; i++) {
          // Logarithmic compression helper to expand mid/bass ranges visually
          const logIdx = Math.log(i + 1) / Math.log(renderLength);
          const logX = logIdx * w;

          // Value in dB normalized: typically -100dB (silence) to 0dB (max)
          const dbValue = fftBuffer[i];
          const normalized = Math.max(0, dbValue + 100) / 90; // scale to 0..1 range
          
          const valueHeight = normalized * h * 0.65;
          ctx.lineTo(logX, h - valueHeight);
        }
        
        ctx.lineTo(w, h);
        
        // Gradient fill for lush atmosphere
        const fftGradient = ctx.createLinearGradient(0, h, 0, h - 80);
        fftGradient.addColorStop(0, 'rgba(47, 111, 184, 0.04)'); // cool blue
        fftGradient.addColorStop(0.5, 'rgba(47, 111, 184, 0.15)');
        fftGradient.addColorStop(1, 'rgba(78, 168, 255, 0.0)');
        ctx.fillStyle = fftGradient;
        ctx.fill();

        // 4. Draw Oscilloscope Vector (Time-domain)
        ctx.beginPath();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#4ea8ff'; // cool blue
        ctx.shadowColor = '#4ea8ff';
        ctx.shadowBlur = 6; // glow blur

        for (let i = 0; i < waveSize; i++) {
          const x = (i / (waveSize - 1)) * w;
          
          // Wave value: float values usually in range -1.0 to +1.0
          const val = waveBuffer[i];
          // Scale wave size so it's clean and doesn't clip boundaries
          const y = (h / 2) + val * h * 0.45;
          
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        
        ctx.stroke();
        ctx.shadowBlur = 0; // reset shadow for next draw
      } else {
        // Draw flat line at center if inactive
        ctx.beginPath();
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = '#1e2a44';
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
      }

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [analyser, waveAnalyser, isActive]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: '#070b14',
        overflow: 'hidden',
        boxSizing: 'border-box'
      }}
    >
      {/* CRT screen cover overlays */}
      <div className="crt-overlay" />
      <div className="crt-scanlines" />
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
    </div>
  );
};
