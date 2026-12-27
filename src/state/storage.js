// VK Ludo — Offline localStorage Persistence & Profile Manager

const STORAGE_KEY = 'vk_ludo_state_v1';

export const DEFAULT_STATE = {
  profile: {
    name: 'VK_GAMER',
    level: 8,
    xp: 640,
    xpToNext: 1000,
    coins: 4500,
    wins: 14,
    matches: 22,
    captures: 47,
    specialRolls: 31
  },
  equipped: {
    tokenId: 'classic_royal',
    guardianId: 'vedha',
    baseId: 'royal_emerald'
  },
  settings: {
    muted: false,
    showTutorialOnSpecial: true,
    cameraPreset: 'isometric',
    playerCount: 4,
    vsAI: true
  },
  history: [
    { id: 'm1', date: 'Dec 26', mode: '4P • VS AI', result: 'WIN',  coins: '+320', captures: 4, specialUsed: 3 },
    { id: 'm2', date: 'Dec 25', mode: '5P • Local', result: '2ND',  coins: '+140', captures: 2, specialUsed: 5 },
    { id: 'm3', date: 'Dec 24', mode: '4P • VS AI', result: 'WIN',  coins: '+280', captures: 3, specialUsed: 2 },
    { id: 'm4', date: 'Dec 23', mode: '2P • Quick', result: 'WIN',  coins: '+220', captures: 5, specialUsed: 1 }
  ]
};

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      equipped: { ...DEFAULT_STATE.equipped, ...(parsed.equipped || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : structuredClone(DEFAULT_STATE.history)
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveAppState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function recordMatchResult(state, { mode, result, coinsEarned, captures, specialUsed }) {
  state.profile.matches += 1;
  if (result === 'WIN') state.profile.wins += 1;
  state.profile.coins += coinsEarned;
  state.profile.captures += captures;
  state.profile.specialRolls += specialUsed;
  state.profile.xp += result === 'WIN' ? 280 : 120;
  while (state.profile.xp >= state.profile.xpToNext) {
    state.profile.xp -= state.profile.xpToNext;
    state.profile.level += 1;
    state.profile.xpToNext = Math.round(state.profile.xpToNext * 1.15);
  }
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  state.history.unshift({
    id: 'm_' + Date.now(),
    date: dateStr,
    mode,
    result,
    coins: coinsEarned >= 0 ? `+${coinsEarned}` : `${coinsEarned}`,
    captures,
    specialUsed
  });
  state.history = state.history.slice(0, 20);
  saveAppState(state);
}
