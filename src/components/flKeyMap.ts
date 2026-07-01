// FL Studio "Typing keyboard to piano" layout: physical key code -> semitone
// offset above the keyboard base note. Kept in its own module so the keyboard
// component file only exports components (keeps Vite fast-refresh happy).
export const FL_KEY_TO_SEMI: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  const add = (code: string, semi: number) => { map[code] = semi; };
  // Lower octave (Z row)
  add('KeyZ', 0); add('KeyS', 1); add('KeyX', 2); add('KeyD', 3); add('KeyC', 4);
  add('KeyV', 5); add('KeyG', 6); add('KeyB', 7); add('KeyH', 8); add('KeyN', 9);
  add('KeyJ', 10); add('KeyM', 11); add('Comma', 12); add('KeyL', 13); add('Period', 14);
  add('Semicolon', 15); add('Slash', 16);
  // Upper octave (Q row)
  add('KeyQ', 12); add('Digit2', 13); add('KeyW', 14); add('Digit3', 15); add('KeyE', 16);
  add('KeyR', 17); add('Digit5', 18); add('KeyT', 19); add('Digit6', 20); add('KeyY', 21);
  add('Digit7', 22); add('KeyU', 23); add('KeyI', 24); add('Digit9', 25); add('KeyO', 26);
  add('Digit0', 27); add('KeyP', 28);
  return map;
})();
