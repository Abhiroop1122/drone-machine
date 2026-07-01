<p align="center">
  <img src="https://img.shields.io/badge/DRONE-Generative_Ambient_Instrument-0a0e1a?style=for-the-badge&labelColor=0a0e1a&color=4ea8ff" alt="DRONE" />
</p>

<h1 align="center">◍ D R O N E</h1>
<p align="center">
  <em>A generative ambient instrument that breathes.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Tone.js-000?style=flat-square&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjIiPjxjaXJjbGUgY3g9IjEyIiBjeT0iMTIiIHI9IjEwIi8+PC9zdmc+" />
  <img src="https://img.shields.io/badge/Vite_8-646CFF?style=flat-square&logo=vite&logoColor=white" />
</p>

---

## 🌌 What is DRONE?

**DRONE** is a browser-based generative ambient instrument — part synthesizer, part living organism. It doesn't play songs; it *grows* them. Luminous chord progressions emerge, drift, and dissolve through an **Evolving Chord Engine** that uses common-tone voice-leading — shared notes ring on across harmonic changes while moving voices glide, so the harmony *breathes* rather than restarts.

Layer **13 organic instruments** — from felt piano and bowed strings to glass drones and wind chimes — each running on its own unsynced generative clock. The result: an endlessly unfolding ambient soundscape that never repeats and never stops surprising you.

> *Press the power button. Close your eyes. Let the machine dream.*

---

## ✨ Features

### 🎹 Evolving Chord Engine
- **Common-tone voice-leading** — smooth, cinematic progressions where harmony breathes
- **10 macro controls**: Flow, Sparseness, Suspension, Deviation, Warmth, Movement, Shimmer, Space, Width, Drive
- **7 curated character presets**: Stillness → Drifting → Daybreak → Aurora → Voyager → Nebula → Meridian
- **13 musical scales** including Pentatonic, Lydian, Mixolydian, Dorian, and a fully custom mode

### 🎛️ 13 Layered Instruments
| Sustain (Drone Bed) | Struck (Generative) |
|---|---|
| Warm Pad | Felt Piano |
| Bowed Strings | Rhodes |
| Choir | Bells, Tinkers, Sparkles |
| Glass Drone | Bubbles, Kalimba, Music Box, Wind Chimes |

Each instrument has independent **volume** and **rate** controls. Sustain layers crossfade-rebloom so the drone bed never dies. Struck layers sprinkle generative notes on their own unsynced clocks — some steady, some loose and wild.

### 🎨 Studio-Grade Signal Path
- Soft-clip saturation with 2× oversampling
- Studio hall reverb (HPF input → long bloom → LPF damped output)
- Tape-style feedback delay with band-limited repeats
- 5-band master EQ: warm body → harshness notch → presence lift → controlled roll-off → air shelf
- Slow chorus for width, stereo widener, and random whole-mix stereo drift
- Bus glue compressor + transparent limiter

### 🎹 FL-Style Typing Keyboard
Play drone notes with your computer keyboard — **latch on/off** with each keypress. Two octaves mapped across your QWERTY layout. Notes are held by every enabled layer simultaneously.

### 🧬 Auto-Evolve & Auto-Mix
- **Evolve** mode: the engine slowly drifts its own parameters over time
- **Automate** mode: instrument volumes and rates shift autonomously for an ever-changing mix

### 📊 Real-Time Visualizer
Dual-mode FFT + waveform visualization with CRT-style overlay, bloom glow, and a live voice monitor showing exactly which MIDI notes are sounding.

### 🎯 XY Performance Pad
Drag to simultaneously control **Size** (reverb space) and **Shimmer** — a tactile performance surface for sculpting the atmosphere in real time.

---

## 🚀 Getting Started

```bash
# Clone the repo
git clone https://github.com/Abhiroop1122/drone-machine.git
cd drone-machine

# Install dependencies
npm install

# Start the dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and hit the **power button** to begin.

---

## 🏗️ Architecture

```
src/
├── App.tsx                    # Main UI shell — 3-column DAW-style layout
├── audio/
│   ├── audioEngine.ts         # Master audio graph, instruments, signal chain
│   ├── chordEngine.ts         # Evolving Chord Engine (voice-leading, progressions)
│   ├── scales.ts              # Scale definitions (13 scales + custom)
│   └── tapeLoops.ts           # Tape loop utilities
├── components/
│   ├── Visualizer.tsx         # FFT + waveform canvas visualizer
│   ├── XYPad.tsx              # 2D performance pad (Size × Shimmer)
│   ├── Knob.tsx               # SVG rotary knob with drag interaction
│   ├── ScaleSelector.tsx      # Root note + scale picker + mini keyboard
│   ├── InstrumentSelector.tsx # Layer mixer with volume/rate sliders
│   ├── KeyboardPanel.tsx      # FL-style typing keyboard (latch toggle)
│   └── flKeyMap.ts            # QWERTY → semitone mapping
├── index.css                  # Full design system — dark DAW aesthetic
└── main.tsx                   # React entry point
```

---

## 🎨 Design Philosophy

DRONE's interface is inspired by professional DAW aesthetics — dark, precise, and information-dense without being overwhelming. Every panel serves a purpose:

- **Left sidebar**: Instrument layers with live volume/rate controls
- **Center stage**: Visualizer hero, XY performance pad, scale selector, and keyboard
- **Right rail**: Character presets, harmony/sound/space knob groups, and voice monitor

The color palette uses deep navy blacks (`#0a0e1a`) with electric blue accents (`#4ea8ff`) and teal instrument highlights (`#4fd1c5`). Typography pairs **Inter** for UI with **Share Tech Mono** for data readouts.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | React 19 |
| **Language** | TypeScript 6 |
| **Audio** | Tone.js 15 (Web Audio API) |
| **Build** | Vite 8 |
| **Linting** | Oxlint |
| **Testing** | Playwright |
| **Fonts** | Inter + Share Tech Mono |

---

## 📜 License

MIT — do whatever you want with it. Make something beautiful.

---

<p align="center">
  <sub>Built with 🎧 and late nights by <a href="https://github.com/Abhiroop1122">Abhiroop</a></sub>
</p>
