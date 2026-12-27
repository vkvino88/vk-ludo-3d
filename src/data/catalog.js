// VK Ludo — Central Catalog of 3D Assets, Tokens, Guardians, Bases & 20 Special Dice Powers
// All image paths reference watermark-free extracted assets in /public/assets/

export const PLAYER_COLORS = [
  { id: 'green',  name: 'Emerald', hex: '#10B981', num: 0x10b981, light: '#34D399', dark: '#065F46', label: 'P1' },
  { id: 'red',    name: 'Crimson', hex: '#EF4444', num: 0xef4444, light: '#F87171', dark: '#7F1D1D', label: 'P2' },
  { id: 'blue',   name: 'Cobalt',  hex: '#3B82F6', num: 0x3b82f6, light: '#60A5FA', dark: '#1E3A8A', label: 'P3' },
  { id: 'yellow', name: 'Amber',   hex: '#F59E0B', num: 0xf59e0b, light: '#FBBF24', dark: '#78350F', label: 'P4' },
  { id: 'purple', name: 'Royal',   hex: '#A855F7', num: 0xa855f7, light: '#C084FC', dark: '#581C87', label: 'P5' },
  { id: 'cyan',   name: 'Prism',   hex: '#06B6D4', num: 0x06b6d4, light: '#22D3EE', dark: '#164E63', label: 'P6' }
];

export const TOKENS = [
  { id: 'classic_royal',   num: '01', name: 'Classic Royal',     subtitle: 'Emerald Glass Crown Pawn',    img: './assets/tokens/01_classic_royal.png',   tint: '#10B981', height: 1.38 },
  { id: 'royal_paladin',   num: '02', name: 'Royal Paladin',     subtitle: 'Armored Knight & Shield',     img: './assets/tokens/02_royal_paladin.png',   tint: '#94A3B8', height: 1.48 },
  { id: 'dino_warrior',    num: '03', name: 'Dinosaur Warrior',  subtitle: 'Armored Dino Knight',         img: './assets/tokens/03_dino_warrior.png',    tint: '#22C55E', height: 1.45 },
  { id: 'cyber_mech',      num: '04', name: 'Cyber Mech',        subtitle: 'Neon Emerald Exosuit',        img: './assets/tokens/04_cyber_mech.png',      tint: '#06B6D4', height: 1.50 },
  { id: 'warrior_rook',    num: '05', name: 'Warrior Rook',      subtitle: 'Obsidian Fortress Tower',     img: './assets/tokens/05_warrior_rook.png',    tint: '#64748B', height: 1.38 },
  { id: 'viking_chief',    num: '06', name: 'Viking Chief',      subtitle: 'Battle-Axe Warlord',          img: './assets/tokens/06_viking_chief.png',    tint: '#D97706', height: 1.46 },
  { id: 'golden_dragon',   num: '07', name: 'Golden Dragon',     subtitle: 'Gilded Orb Wyrm',             img: './assets/tokens/07_golden_dragon.png',   tint: '#F59E0B', height: 1.50 },
  { id: 'samurai_paladin', num: '08', name: 'Samurai Paladin',   subtitle: 'Jade Shogun Blade',           img: './assets/tokens/08_samurai_paladin.png', tint: '#10B981', height: 1.48 },
  { id: 'stealth_assassin',num: '09', name: 'Stealth Assassin',  subtitle: 'Twin-Dagger Shadow',          img: './assets/tokens/09_stealth_assassin.png',tint: '#14B8A6', height: 1.42 },
  { id: 'phoenix_guardian',num: '10', name: 'Phoenix Guardian',  subtitle: 'Eternal Flame Bird',          img: './assets/tokens/10_phoenix_guardian.png',tint: '#F97316', height: 1.52 }
];

export const GUARDIANS = [
  {
    id: 'vedha',
    num: '01',
    name: 'Princess Vedha',
    title: 'Royal Emerald • Treasure Vault',
    bonusLabel: '+150 Coins & Global Shield',
    bonusType: 'coins_shield',
    coins: 150,
    img: './assets/guardians/01_vedha.png',
    color: '#10B981',
    accent: '#F59E0B'
  },
  {
    id: 'ananya',
    num: '02',
    name: 'Ananya',
    title: 'Mystic Star Idol • Gift Box',
    bonusLabel: 'Mystery Gift Box Power-Up',
    bonusType: 'mystery_gift',
    coins: 100,
    img: './assets/guardians/02_ananya.png',
    color: '#A855F7',
    accent: '#FBBF24'
  },
  {
    id: 'tara',
    num: '03',
    name: 'Captain Tara',
    title: 'Sunrise Champion • Trophy Vault',
    bonusLabel: 'Trophy Bonus (+200 Coins)',
    bonusType: 'trophy',
    coins: 200,
    img: './assets/guardians/03_tara.png',
    color: '#F59E0B',
    accent: '#E2E8F0'
  },
  {
    id: 'maya',
    num: '04',
    name: 'Maya',
    title: 'Cyber Glow • Energy Matrix',
    bonusLabel: 'Instant Extra Dice Roll',
    bonusType: 'extra_roll',
    coins: 120,
    img: './assets/guardians/04_maya.png',
    color: '#06B6D4',
    accent: '#10B981'
  },
  {
    id: 'diya',
    num: '05',
    name: 'Diya',
    title: 'Forest Goddess • Magic Fountain',
    bonusLabel: '+3 Steps & +125 Coins',
    bonusType: 'steps_bonus',
    coins: 125,
    img: './assets/guardians/06_diya.png',
    color: '#22C55E',
    accent: '#34D399'
  },
  {
    id: 'pirate',
    num: '06',
    name: 'Pirate Queen',
    title: 'Bonus • Golden Cache',
    bonusLabel: 'Gold Multiplier x2 (+250 Coins)',
    bonusType: 'gold_cache',
    coins: 250,
    img: './assets/guardians/05_pirate.png',
    color: '#D97706',
    accent: '#F59E0B'
  }
];

export const BASES = [
  {
    id: 'royal_emerald',
    num: '01',
    name: 'Royal Emerald Fortress',
    subtitle: 'Ornate Gold & Emerald Bastion Gate',
    img: './assets/bases/01_royal_emerald.png',
    wallColor: 0xc2a878,
    roofColor: 0x10b981,
    floorTint: '#113027',
    glowColor: 0x10b981,
    accentHex: '#F59E0B',
    archType: 'fortress'
  },
  {
    id: 'mystic_temple',
    num: '02',
    name: 'Mystic Temple of Runes',
    subtitle: 'Sacred Stone Ruins & Glowing Runes',
    img: './assets/bases/02_mystic_temple.png',
    wallColor: 0x7c8070,
    roofColor: 0x34d399,
    floorTint: '#1b2722',
    glowColor: 0x2dd4bf,
    accentHex: '#34D399',
    archType: 'temple'
  },
  {
    id: 'cyber_mecha',
    num: '03',
    name: 'Cyber Mecha Launchpad',
    subtitle: 'Neon Cybernetic Docking Bay',
    img: './assets/bases/03_cyber_mecha.png',
    wallColor: 0x1e293b,
    roofColor: 0x06b6d4,
    floorTint: '#0f1d24',
    glowColor: 0x10b981,
    accentHex: '#06B6D4',
    archType: 'cyber'
  },
  {
    id: 'dragon_den',
    num: '04',
    name: "Dragon's Treasure Den",
    subtitle: 'Molten Gold & Emerald Crystal Cavern',
    img: './assets/bases/04_dragon_den.png',
    wallColor: 0x5c3c24,
    roofColor: 0xf59e0b,
    floorTint: '#2b1b0e',
    glowColor: 0xf59e0b,
    accentHex: '#F59E0B',
    archType: 'dragon'
  },
  {
    id: 'pirate_fortress',
    num: '05',
    name: 'Ancient Pirate Fortress',
    subtitle: 'Seafaring Bastion, Cannons & Compass',
    img: './assets/bases/05_pirate_fortress.png',
    wallColor: 0x6b533b,
    roofColor: 0x94a3b8,
    floorTint: '#1f2326',
    glowColor: 0xfbbf24,
    accentHex: '#F59E0B',
    archType: 'pirate'
  }
];

export const SPECIAL_POWERS = [
  { id: 1,  code: '01', name: 'FREE EXIT',          cat: 'MOVEMENT', color: '#10B981', icon: '🚪', short: 'Unlock 1 token straight to Start without a 6.',          tip: 'Best used early to deploy all 4 tokens rapidly.' },
  { id: 2,  code: '02', name: 'DOUBLE STEP (2X)',   cat: 'MOVEMENT', color: '#10B981', icon: '⚡', short: 'Your next standard dice roll moves double distance.',     tip: 'Rolling a 6 becomes a massive 12-tile dash!' },
  { id: 3,  code: '03', name: 'TELEPORT TO SAFE',   cat: 'MOVEMENT', color: '#10B981', icon: '🌀', short: 'Warp a selected token to the next Star Safe Zone.',       tip: 'Escape dangerous opponent clusters immediately.' },
  { id: 4,  code: '04', name: 'BONUS ROLL (+1)',    cat: 'MOVEMENT', color: '#F59E0B', icon: '🎲', short: 'Gain an immediate extra standard dice roll.',             tip: 'Chain bonus turns with captures for huge momentum.' },
  { id: 5,  code: '05', name: 'HOME SPRINT',        cat: 'MOVEMENT', color: '#10B981', icon: '🚀', short: 'Advance a token 4 steps rapidly toward Center Goal.',     tip: 'Can leap you directly into your protected home lane.' },
  { id: 6,  code: '06', name: 'SNIPER SHOT',        cat: 'ATTACK',   color: '#EF4444', icon: '🎯', short: 'Select & cut any visible opponent token back to base.',   tip: 'Respects shields & safe stars — target exposed leaders!' },
  { id: 7,  code: '07', name: 'PUSH BACK (-5)',     cat: 'ATTACK',   color: '#EF4444', icon: '↩️', short: 'Shove an opponent token 5 tiles backward.',               tip: 'Knock rivals away from entering their home stretch.' },
  { id: 8,  code: '08', name: 'FREEZE TURN',        cat: 'ATTACK',   color: '#38BDF8', icon: '❄️', short: 'Encase an opponent in ice, skipping their next turn.',    tip: 'Target whoever is closest to finishing all 4 tokens.' },
  { id: 9,  code: '09', name: 'MAGNET PULL',        cat: 'ATTACK',   color: '#F97316', icon: '🧲', short: 'Pull an opponent token ahead into capture range.',        tip: 'Instant revenge when a rival thought they escaped!' },
  { id: 10, code: '10', name: 'HOME LOCK',          cat: 'ATTACK',   color: '#F59E0B', icon: '🔒', short: 'Seal opponent home bases — no exits for 2 rounds.',       tip: 'Completely denies rivals who roll 6s!' },
  { id: 11, code: '11', name: 'PERSONAL SHIELD',    cat: 'DEFENSE',  color: '#10B981', icon: '🛡️', short: 'Protect a token inside an emerald dome for 1 round.',     tip: 'Use near opponent start gates to march safely past.' },
  { id: 12, code: '12', name: 'GHOST MODE',         cat: 'DEFENSE',  color: '#06B6D4', icon: '👻', short: 'Pass through occupied tiles without risk for 1 round.',   tip: 'Phase right past traps and guarded safe corridors.' },
  { id: 13, code: '13', name: 'REVERSE REFLECT',    cat: 'DEFENSE',  color: '#3B82F6', icon: '🪞', short: 'Reflect the next cut/attack right back at the attacker!', tip: ' bait greedy opponents into sending themselves home.' },
  { id: 14, code: '14', name: 'SAFE ZONE CREATOR',  cat: 'DEFENSE',  color: '#34D399', icon: '⭐', short: 'Turn your current tile into a Safe Zone for 2 rounds.',   tip: 'Claim a strategic chokepoint ahead of home lane.' },
  { id: 15, code: '15', name: 'EMERGENCY RECALL',   cat: 'DEFENSE',  color: '#10B981', icon: '🏠', short: 'Teleport a threatened token safely back to Start Point.', tip: 'Saves progress from being reset to locked Home Base.' },
  { id: 16, code: '16', name: 'POSITION SWAP',      cat: 'CHAOS',    color: '#F59E0B', icon: '🔄', short: 'Swap board positions with any active opponent token.',    tip: 'Trade your lagging token with a rival near the goal!' },
  { id: 17, code: '17', name: 'DICE STEAL',         cat: 'CHAOS',    color: '#F59E0B', icon: '🧲', short: 'Steal the value of an opponent’s last dice roll.',        tip: 'Snag that rival’s 6 to unlock or sprint ahead.' },
  { id: 18, code: '18', name: 'REVERSE DIRECTION',  cat: 'CHAOS',    color: '#A855F7', icon: '🔁', short: 'Reverse turn order (clockwise ↔ counter-clockwise).',     tip: 'Disrupt combos and put your next turn sooner.' },
  { id: 19, code: '19', name: 'MYSTERY ROULETTE',   cat: 'CHAOS',    color: '#EC4899', icon: '🎰', short: 'Randomly triggers 1 power from rules 01–18 or 20.',       tip: 'High-stakes chaos spin with instant FX!' },
  { id: 20, code: '20', name: 'VOICE PRANK (MIC)',  cat: 'CHAOS',    color: '#EF4444', icon: '🎙️', short: 'Record a 3–5s offline clip & play per opponent tile hop!',tip: '100% offline RAM Blob — plays on target’s next 3 turns!' }
];

export const POWER_CATEGORIES = ['ALL', 'MOVEMENT', 'ATTACK', 'DEFENSE', 'CHAOS'];
