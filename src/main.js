// VK Ludo — Main App Controller, Liquid Glass Screens & Live 3D Integration
import {
  BASES,
  GUARDIANS,
  POWER_CATEGORIES,
  SPECIAL_POWERS,
  TOKENS
} from './data/catalog.js';
import { loadAppState, recordMatchResult, saveAppState } from './state/storage.js';
import { soundEngine } from './audio/soundEngine.js';
import { LudoScene3D } from './engine/scene3d.js';
import { LudoGameEngine } from './engine/ludoEngine.js';
import { createBoardGeometry } from './engine/boardGeometry.js';

const appState = loadAppState();
soundEngine.setMuted(appState.settings.muted);

let currentTab = 'home';
let customSubTab = 'tokens';
let rulesCatFilter = 'ALL';
let inMatch = false;

// Draft customization state (persisted via "APPLY & SAVE ALL")
const draftEquipped = { ...appState.equipped };

// DOM refs
const screenLayer = document.getElementById('screen-layer');
const bottomNav = document.getElementById('bottom-nav');
const gameHud = document.getElementById('game-hud');
const modalRoot = document.getElementById('modal-root');
const toastContainer = document.getElementById('toast-container');
const stepFxLayer = document.getElementById('step-fx-layer');

// ============================================================================
// INIT LIVE 3D SCENE (ALWAYS VISIBLE BEHIND LOBBY & FULLSCREEN IN MATCH!)
// ============================================================================
const scene3d = new LudoScene3D(document.getElementById('three-container'), {
  onTokenClick: (seat, tokenIdx) => engine.onTokenClicked(seat, tokenIdx),
  onTileClick: (trackIdx) => engine.onTileClicked(trackIdx)
});
scene3d.setEquipped(appState.equipped);
// Display a live animated 3D board showcase behind the Home Lobby!
scene3d.rebuildBoard(createBoardGeometry(appState.settings.playerCount));

const engine = new LudoGameEngine(scene3d, soundEngine, {
  onStateChange: (gs) => renderGameHud(gs),
  onToast: (msg, color, icon) => showToast(msg, color, icon),
  onStepLabel: (x, y, text, color) => spawnStepLabel(x, y, text, color),
  onSpecialTutorial: (power, resume) => openTutorialModal(power, resume),
  onVoicePrankModal: (opponents, onLock) => openVoicePrankModal(opponents, onLock),
  onGuardianReward: (guardian, player, onDone) => openGuardianModal(guardian, player, onDone),
  onMatchEnd: (winner, gs) => openMatchEndModal(winner, gs)
});

// Safe offline Service Worker handling: unregister on localhost previews so Vite assets are never intercepted
if ('serviceWorker' in navigator) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal || location.protocol !== 'https:') {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {});
  } else {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// ============================================================================
// TOASTS & FLOATING 3D STEP NUMBERS
// ============================================================================
function showToast(msg, color = '#10B981', icon = '✦') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.borderColor = color;
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-8px)';
    el.style.transition = 'all 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

function spawnStepLabel(x, y, text, color = '#10B981') {
  const el = document.createElement('div');
  el.className = 'step-pop';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  el.textContent = text;
  stepFxLayer.appendChild(el);
  setTimeout(() => el.remove(), 800);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// ============================================================================
// NAVIGATION
// ============================================================================
function switchTab(tab) {
  soundEngine.playClick();
  currentTab = tab;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.dataset.screen === tab));
  if (tab === 'home') renderHome();
  if (tab === 'custom') renderCustom();
  if (tab === 'rules') renderRules();
  if (tab === 'profile') renderProfile();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function topbarHTML(extraRight = '') {
  return `
    <div class="topbar">
      <div class="profile-pill" id="tb-profile-jump" style="cursor:pointer;">
        <div class="avatar-badge">VK</div>
        <div class="pill-meta">
          <span class="pill-name">${esc(appState.profile.name)}</span>
          <span class="pill-sub">LVL ${appState.profile.level}</span>
        </div>
      </div>
      <div class="topbar-actions">
        <div class="coin-pill">🪙 ${appState.profile.coins.toLocaleString()}</div>
        <button class="icon-btn" id="tb-mute" title="Audio Mute/Unmute" aria-label="Toggle audio">
          ${appState.settings.muted
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M23 9l-6 6M17 9l6 6"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>`}
        </button>
        ${extraRight}
      </div>
    </div>`;
}

function bindTopbarActions(root) {
  root.querySelector('#tb-mute')?.addEventListener('click', () => {
    appState.settings.muted = !appState.settings.muted;
    soundEngine.setMuted(appState.settings.muted);
    saveAppState(appState);
    if (!appState.settings.muted) soundEngine.playClick();
    if (inMatch) renderGameHud(engine.state);
    else switchTab(currentTab);
  });
  root.querySelector('#tb-profile-jump')?.addEventListener('click', () => switchTab('profile'));
}

// ============================================================================
// SCREEN 1: HOME (LOBBY)
// ============================================================================
function renderHome() {
  const pc = appState.settings.playerCount;
  const vsAI = appState.settings.vsAI;
  const token = TOKENS.find(t => t.id === appState.equipped.tokenId) || TOKENS[0];
  const base = BASES.find(b => b.id === appState.equipped.baseId) || BASES[0];

  const el = document.getElementById('screen-home');
  el.innerHTML = `
    <div class="screen-inner">
      ${topbarHTML()}
      <div class="hero-logo-wrap">
        <img src="./assets/logo.png" alt="VK Ludo Special Dice Emblem" class="hero-logo" />
        <div class="hero-tagline">3D Offline-First • D6 + D20 Special Dice</div>
      </div>

      <div class="glass-card lobby-hero-card">
        <div class="lobby-hero-grid">
          <div>
            <span class="lobby-eyebrow">2 / 4 / 5 / 6 PLAYER 3D BOARDS</span>
            <h1 class="lobby-title">PASS &amp; PLAY 3D</h1>
            <p class="lobby-sub">Equipped: <strong>${esc(token.name)}</strong> • <strong>${esc(base.name)}</strong></p>
          </div>
          <img src="./assets/guide/movement_guide.png" alt="3D Board Preview" class="board-thumb" />
        </div>

        <div class="selector-row" role="group" aria-label="Select player count">
          ${[
            { n: 2, label: 'Duel' },
            { n: 4, label: 'Classic' },
            { n: 5, label: 'Pentagon' },
            { n: 6, label: 'Hexagon' }
          ].map(o => `
            <button class="seg-btn ${pc === o.n ? 'active' : ''}" data-pc="${o.n}">
              <strong>${o.n}P</strong>
              <span>${o.label}</span>
            </button>
          `).join('')}
        </div>

        <div class="cta-row">
          <button class="btn btn-primary" id="btn-start-match">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            PLAY OFFLINE (${pc}P)
          </button>
          <button class="btn btn-gold" id="btn-quick-match">⚡ QUICK MATCH</button>
        </div>
      </div>

      <div class="mode-grid">
        <div class="glass-card toggle-card" id="toggle-ai-card">
          <div>
            <div style="font-size:12px;font-weight:900;">VS AI BOT</div>
            <div style="font-size:10px;color:var(--text-muted);">${vsAI ? 'Smart Bot Opponents ON' : 'Local Pass & Play ON'}</div>
          </div>
          <div class="toggle-switch ${vsAI ? 'on' : ''}"></div>
        </div>
        <div class="glass-card" id="btn-open-custom" style="cursor:pointer;display:flex;align-items:center;gap:10px;">
          <img src="${token.img}" alt="${esc(token.name)}" style="width:42px;height:42px;object-fit:contain;" />
          <div>
            <div style="font-size:12px;font-weight:900;">10 FREE 3D SKINS</div>
            <div style="font-size:10px;color:var(--emerald-bright);">0 Coins Required</div>
          </div>
        </div>
      </div>

      <div class="glass-card dice-banner" id="btn-open-dice-guide">
        <img src="./assets/guide/dice_system.png" alt="Standard D6 & Special D20 Dice System" />
        <div style="flex:1;">
          <div style="font-size:12px;font-weight:900;color:var(--gold-bright);">20 SPECIAL DICE &amp; VOICE PRANK</div>
          <div style="font-size:10px;color:var(--text-muted);margin-top:2px;">Roll a <strong>1</strong> on D6 to trigger the glowing Emerald D20 Icosahedron (2-round cooldown).</div>
        </div>
      </div>
    </div>`;

  bindTopbarActions(el);
  el.querySelectorAll('[data-pc]').forEach(btn => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      appState.settings.playerCount = Number(btn.dataset.pc);
      saveAppState(appState);
      scene3d.rebuildBoard(createBoardGeometry(appState.settings.playerCount));
      renderHome();
    });
  });
  el.querySelector('#toggle-ai-card').addEventListener('click', () => {
    soundEngine.playClick();
    appState.settings.vsAI = !appState.settings.vsAI;
    saveAppState(appState);
    renderHome();
  });
  el.querySelector('#btn-open-custom').addEventListener('click', () => switchTab('custom'));
  el.querySelector('#btn-open-dice-guide').addEventListener('click', () => switchTab('rules'));
  el.querySelector('#btn-start-match').addEventListener('click', () => launchMatch(appState.settings.playerCount, appState.settings.vsAI));
  el.querySelector('#btn-quick-match').addEventListener('click', () => launchMatch(4, true));
}

// ============================================================================
// SCREEN 2: CUSTOM (CUSTOMIZE HUB — TOKENS, GUARDIANS, BASES)
// ============================================================================
function renderCustom() {
  const el = document.getElementById('screen-custom');
  const selToken = TOKENS.find(t => t.id === draftEquipped.tokenId) || TOKENS[0];
  const selGuardian = GUARDIANS.find(g => g.id === draftEquipped.guardianId) || GUARDIANS[0];
  const selBase = BASES.find(b => b.id === draftEquipped.baseId) || BASES[0];

  let previewHTML = '';
  let gridHTML = '';
  if (customSubTab === 'tokens') {
    previewHTML = `
      <div class="preview-img-box"><img src="${selToken.img}" alt="${esc(selToken.name)}" class="token-art" /></div>
      <div class="skin-num">3D TOKEN #${selToken.num}</div>
      <div style="font-size:16px;font-weight:900;">${esc(selToken.name)}</div>
      <div style="font-size:11px;color:var(--text-muted);">${esc(selToken.subtitle)}</div>`;
    gridHTML = `<div class="item-grid-tokens">${TOKENS.map(t => `
      <div class="skin-card ${draftEquipped.tokenId === t.id ? 'equipped' : ''}" data-pick-token="${t.id}">
        <span class="skin-num">${t.num}</span>
        <img class="tok" src="${t.img}" alt="${esc(t.name)}" />
        <div class="skin-name">${esc(t.name)}</div>
        <div class="equip-pill">${draftEquipped.tokenId === t.id ? 'EQUIPPED' : 'FREE • EQUIP'}</div>
      </div>`).join('')}</div>`;
  } else if (customSubTab === 'guardians') {
    previewHTML = `
      <div class="preview-img-box"><img src="${selGuardian.img}" alt="${esc(selGuardian.name)}" class="card-art" /></div>
      <div class="skin-num">GUARDIAN #${selGuardian.num}</div>
      <div style="font-size:16px;font-weight:900;">${esc(selGuardian.name)}</div>
      <div style="font-size:11px;color:var(--gold-bright);">${esc(selGuardian.bonusLabel)}</div>
      <button class="btn btn-gold" id="btn-test-guardian" style="width:100%;padding:8px;">✨ TEST REACH ANIMATION</button>`;
    gridHTML = `<div class="item-grid-guardians">${GUARDIANS.map(g => `
      <div class="skin-card ${draftEquipped.guardianId === g.id ? 'equipped' : ''}" data-pick-guardian="${g.id}">
        <span class="skin-num">${g.num}</span>
        <img class="grd" src="${g.img}" alt="${esc(g.name)}" />
        <div class="skin-name">${esc(g.name)}</div>
        <div class="skin-sub">${esc(g.bonusLabel)}</div>
        <div class="equip-pill">${draftEquipped.guardianId === g.id ? 'EQUIPPED' : 'FREE • EQUIP'}</div>
      </div>`).join('')}</div>`;
  } else {
    previewHTML = `
      <div class="preview-img-box"><img src="${selBase.img}" alt="${esc(selBase.name)}" class="base-art" /></div>
      <div class="skin-num">BASE THEME #${selBase.num}</div>
      <div style="font-size:16px;font-weight:900;">${esc(selBase.name)}</div>
      <div style="font-size:11px;color:var(--text-muted);">${esc(selBase.subtitle)}</div>`;
    gridHTML = `<div class="item-grid-bases">${BASES.map(b => `
      <div class="skin-card ${draftEquipped.baseId === b.id ? 'equipped' : ''}" data-pick-base="${b.id}">
        <span class="skin-num">${b.num}</span>
        <img class="bas" src="${b.img}" alt="${esc(b.name)}" />
        <div class="skin-name">${esc(b.name)}</div>
        <div class="equip-pill">${draftEquipped.baseId === b.id ? 'EQUIPPED' : 'FREE • EQUIP'}</div>
      </div>`).join('')}</div>`;
  }

  el.innerHTML = `
    <div class="screen-inner">
      ${topbarHTML()}
      <div class="section-head">
        <h2>CUSTOMIZE HUB</h2>
        <span class="free-badge">100% FREE • 0 COINS</span>
      </div>
      <div class="sub-tabs">
        <button class="sub-tab ${customSubTab === 'tokens' ? 'active' : ''}" data-sub="tokens">TOKENS (10)</button>
        <button class="sub-tab ${customSubTab === 'guardians' ? 'active' : ''}" data-sub="guardians">GUARDIANS (${GUARDIANS.length})</button>
        <button class="sub-tab ${customSubTab === 'bases' ? 'active' : ''}" data-sub="bases">BASES (5)</button>
      </div>
      <div class="custom-layout">
        <div class="glass-card active-glow preview-stage">
          ${previewHTML}
          <button class="btn btn-primary sticky-save-bar" id="btn-save-all">✓ APPLY &amp; SAVE ALL</button>
        </div>
        <div>${gridHTML}</div>
      </div>
    </div>`;

  bindTopbarActions(el);
  el.querySelectorAll('[data-sub]').forEach(b => b.addEventListener('click', () => {
    soundEngine.playClick();
    customSubTab = b.dataset.sub;
    renderCustom();
  }));
  el.querySelectorAll('[data-pick-token]').forEach(c => c.addEventListener('click', () => {
    soundEngine.playClick();
    draftEquipped.tokenId = c.dataset.pickToken;
    scene3d.setEquipped(draftEquipped);
    renderCustom();
  }));
  el.querySelectorAll('[data-pick-guardian]').forEach(c => c.addEventListener('click', () => {
    soundEngine.playClick();
    draftEquipped.guardianId = c.dataset.pickGuardian;
    scene3d.setEquipped(draftEquipped);
    renderCustom();
  }));
  el.querySelectorAll('[data-pick-base]').forEach(c => c.addEventListener('click', () => {
    soundEngine.playClick();
    draftEquipped.baseId = c.dataset.pickBase;
    scene3d.setEquipped(draftEquipped);
    renderCustom();
  }));
  el.querySelector('#btn-test-guardian')?.addEventListener('click', () => {
    soundEngine.playVictory();
    openGuardianModal(selGuardian, { name: appState.profile.name, color: { hex: '#10B981' } }, null, true);
  });
  el.querySelector('#btn-save-all').addEventListener('click', () => {
    appState.equipped = { ...draftEquipped };
    saveAppState(appState);
    scene3d.setEquipped(appState.equipped);
    soundEngine.playUnlock();
    showToast('3D Skins Applied & Saved Offline!', '#10B981', '✓');
  });
}

// ============================================================================
// SCREEN 3: RULES (INTERACTIVE 20 SPECIAL DICE & BOARD GUIDE)
// ============================================================================
function renderRules() {
  const el = document.getElementById('screen-rules');
  const filtered = rulesCatFilter === 'ALL'
    ? SPECIAL_POWERS
    : SPECIAL_POWERS.filter(p => p.cat === rulesCatFilter);

  el.innerHTML = `
    <div class="screen-inner">
      ${topbarHTML()}
      <div class="section-head">
        <h2>RULES &amp; 20 SPECIAL POWERS</h2>
        <span class="free-badge">D6 = 1 → D20</span>
      </div>

      <div class="glass-card" style="font-size:11px;line-height:1.45;color:var(--text-muted);">
        <strong style="color:var(--emerald-bright);">Standard Rules:</strong> Each player controls 4 tokens. Roll a <strong>6</strong> (or trigger <strong>#01 Free Exit</strong>) to leave your Home Base. Golden <strong>Star Safe Zones</strong> protect tokens from being cut. Rolling a <strong>1</strong> automatically spins the glowing <strong>20-Sided Emerald Crystal Die</strong> (2-round cooldown per player).
      </div>

      <div class="rules-gallery">
        <div class="glass-card guide-thumb-card" data-poster="./assets/guide/dice_system.png" data-title="Dual 3D Dice System">
          <img src="./assets/guide/dice_system.png" alt="Dual Dice Guide" />
          <span>DUAL DICE</span>
        </div>
        <div class="glass-card guide-thumb-card" data-poster="./assets/guide/board_guide.png" data-title="4P & 5P Pentagon 3D Boards">
          <img src="./assets/guide/board_guide.png" alt="Board Architecture Guide" />
          <span>4P &amp; 5P BOARDS</span>
        </div>
        <div class="glass-card guide-thumb-card" data-poster="./assets/guide/special_dice_manual.png" data-title="Complete 20 Powers Manual">
          <img src="./assets/guide/special_dice_manual.png" alt="Full 20 Powers Poster" />
          <span>FULL MANUAL</span>
        </div>
      </div>

      <div class="cat-pills">
        ${POWER_CATEGORIES.map(cat => `<button class="cat-pill ${rulesCatFilter === cat ? 'active' : ''}" data-cat="${cat}">${cat}</button>`).join('')}
      </div>

      <div class="powers-grid">
        ${filtered.map(p => `
          <div class="glass-card power-card" data-power-id="${p.id}">
            <div class="power-num" style="border-color:${p.color}55;background:${p.color}22;">${p.icon}</div>
            <div class="power-body">
              <div class="power-title">
                <span style="color:var(--gold-bright);">#${p.code}</span>
                <span>${esc(p.name)}</span>
                <span class="power-cat-tag" style="background:${p.color}28;color:${p.color};">${p.cat}</span>
              </div>
              <p class="power-desc">${esc(p.short)}</p>
            </div>
          </div>`).join('')}
      </div>
    </div>`;

  bindTopbarActions(el);
  el.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => {
    soundEngine.playClick();
    rulesCatFilter = b.dataset.cat;
    renderRules();
  }));
  el.querySelectorAll('[data-power-id]').forEach(c => c.addEventListener('click', () => {
    const p = SPECIAL_POWERS.find(x => x.id === Number(c.dataset.powerId));
    if (p) openTutorialModal(p, null, true);
  }));
  el.querySelectorAll('[data-poster]').forEach(c => c.addEventListener('click', () => {
    openPosterModal(c.dataset.poster, c.dataset.title);
  }));
}

// ============================================================================
// SCREEN 4: PROFILE (VK_GAMER, LVL 8, 4,500 COINS, MATCH HISTORY)
// ============================================================================
function renderProfile() {
  const p = appState.profile;
  const pct = Math.min(100, Math.round((p.xp / p.xpToNext) * 100));
  const el = document.getElementById('screen-profile');
  el.innerHTML = `
    <div class="screen-inner">
      ${topbarHTML()}
      <div class="glass-card active-glow">
        <div class="profile-hero">
          <div class="avatar-badge profile-avatar-lg">VK</div>
          <div style="flex:1;">
            <div style="display:flex;align-items:center;gap:8px;">
              <h2 style="margin:0;font-size:20px;font-weight:900;">${esc(p.name)}</h2>
              <span class="round-chip">LVL ${p.level}</span>
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">XP ${p.xp} / ${p.xpToNext} • Offline Champion</div>
            <div class="xp-bar-track"><div class="xp-bar-fill" style="width:${pct}%"></div></div>
          </div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-box gold"><strong>${p.coins.toLocaleString()}</strong><span>Coins</span></div>
        <div class="stat-box"><strong>${p.wins}</strong><span>Wins</span></div>
        <div class="stat-box"><strong>${p.matches}</strong><span>Matches</span></div>
        <div class="stat-box"><strong>${p.captures}</strong><span>Cuts</span></div>
      </div>

      <div class="glass-card" style="display:flex;flex-direction:column;gap:10px;">
        <div class="toggle-card" id="prof-toggle-tut">
          <div>
            <div style="font-size:12px;font-weight:800;">Special Dice Tutorial Popup</div>
            <div style="font-size:10px;color:var(--text-muted);">Show interactive rule breakdown when D20 rolls</div>
          </div>
          <div class="toggle-switch ${appState.settings.showTutorialOnSpecial ? 'on' : ''}"></div>
        </div>
        <div class="toggle-card" id="prof-toggle-audio">
          <div>
            <div style="font-size:12px;font-weight:800;">Offline Audio Synth SFX</div>
            <div style="font-size:10px;color:var(--text-muted);">Web Audio API dice, hops, rewind &amp; chimes</div>
          </div>
          <div class="toggle-switch ${!appState.settings.muted ? 'on' : ''}"></div>
        </div>
      </div>

      <div class="glass-card">
        <div class="section-head" style="margin-bottom:10px;">
          <h2 style="font-size:13px;">MATCH HISTORY</h2>
          <span style="font-size:10px;color:var(--text-muted);font-weight:700;">Stored in localStorage</span>
        </div>
        <div class="history-list">
          ${appState.history.map(h => `
            <div class="history-row">
              <div>
                <div style="font-size:12px;font-weight:800;">${esc(h.mode)}</div>
                <div style="font-size:10px;color:var(--text-muted);">${esc(h.date)} • ${h.captures} cuts • ${h.specialUsed} D20</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:11px;font-weight:800;color:var(--gold-bright);">${esc(h.coins)}</span>
                <span class="res-badge ${h.result === 'WIN' ? 'win' : 'other'}">${esc(h.result)}</span>
              </div>
            </div>`).join('')}
        </div>
      </div>
    </div>`;

  bindTopbarActions(el);
  el.querySelector('#prof-toggle-tut').addEventListener('click', () => {
    soundEngine.playClick();
    appState.settings.showTutorialOnSpecial = !appState.settings.showTutorialOnSpecial;
    saveAppState(appState);
    renderProfile();
  });
  el.querySelector('#prof-toggle-audio').addEventListener('click', () => {
    appState.settings.muted = !appState.settings.muted;
    soundEngine.setMuted(appState.settings.muted);
    saveAppState(appState);
    renderProfile();
  });
}

// ============================================================================
// MATCH LAUNCH & FULLSCREEN 3D HUD
// ============================================================================
function launchMatch(playerCount, vsAI) {
  soundEngine.playUnlock();
  inMatch = true;
  screenLayer.classList.add('hidden');
  bottomNav.classList.add('hidden');
  gameHud.classList.remove('hidden');
  scene3d.setCameraPreset(appState.settings.cameraPreset || 'isometric');
  engine.startMatch({
    playerCount,
    vsAI,
    equipped: appState.equipped,
    showTutorialOnSpecial: appState.settings.showTutorialOnSpecial
  });
}

function exitMatchToLobby() {
  soundEngine.playClick();
  engine.stopMatch();
  inMatch = false;
  toastContainer.innerHTML = '';
  stepFxLayer.innerHTML = '';
  gameHud.classList.add('hidden');
  screenLayer.classList.remove('hidden');
  bottomNav.classList.remove('hidden');
  switchTab('home');
}

function renderGameHud(gs) {
  if (!gs || !inMatch) return;
  const cur = gs.players[gs.turnIdx];
  const canRoll = gs.phase === 'ROLL' && !cur.isAI;
  let promptText = '';
  if (gs.phase === 'SELECT_TOKEN' && !cur.isAI) promptText = `TAP A GLOWING TOKEN TO MOVE ${gs.currentRoll} STEPS`;
  else if (gs.phase === 'POWER_TARGET' && engine.pendingPower && !cur.isAI) promptText = `SELECT TARGET FOR ${engine.pendingPower.name}`;
  else if (gs.phase === 'ROLL' && !cur.isAI) promptText = cur.specialCooldown === 0 ? 'ROLL D6 • ROLL 1 TO TRIGGER SPECIAL D20!' : `ROLL D6 • D20 COOLDOWN: ${cur.specialCooldown} RD`;
  else if (cur.isAI) promptText = `${cur.name} IS THINKING…`;

  gameHud.innerHTML = `
    <div class="hud-top">
      <button class="icon-btn" id="hud-exit" title="Back to Lobby" aria-label="Back to lobby">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
      </button>
      <div class="turn-pill" style="border-color:${cur.color.hex};">
        <span class="turn-dot" style="background:${cur.color.hex};color:${cur.color.hex};"></span>
        <span class="turn-text">${esc(cur.name)}</span>
        <span class="round-chip">R${gs.round} ${gs.direction === 1 ? '↻' : '↺'}</span>
      </div>
      <div class="topbar-actions">
        <button class="view-toggle-btn" id="hud-view-mode" title="Switch 3D / 2D Classic View" aria-label="Toggle 3D or 2D view">
          ${appState.settings.cameraPreset === 'top' ? '2D' : '3D'}
        </button>
        <button class="icon-btn" id="hud-cam" title="Cycle 3D Angle" aria-label="Cycle camera angle">
          <svg viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        </button>
        <button class="icon-btn" id="tb-mute" title="Mute/Unmute">
          ${appState.settings.muted
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M23 9l-6 6M17 9l6 6"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>`}
        </button>
      </div>
    </div>
    ${promptText ? `<div class="prompt-strip">${promptText}</div>` : ''}
    <div style="flex:1;"></div>
    <div class="hud-bottom">
      <div class="players-strip">
        ${gs.players.map(pl => {
          const done = pl.tokens.filter(t => t.step >= engine.geom.goalStep).length;
          const active = pl.idx === gs.turnIdx;
          return `
            <div class="player-chip ${active ? 'active' : ''}" style="border-color:${active ? pl.color.hex : 'rgba(255,255,255,0.1)'};">
              <span class="p-name" style="color:${pl.color.light};">${esc(pl.name)}</span>
              <span class="p-status">
                <span>★${done}/4</span>
                ${pl.frozenTurns > 0 ? '<span>❄️</span>' : ''}
                ${pl.homeLockRounds > 0 ? '<span>🔒</span>' : ''}
                ${pl.prankTurns > 0 ? '<span>🎙️</span>' : ''}
                ${pl.doubleStepReady ? '<span>2X</span>' : ''}
              </span>
            </div>`;
        }).join('')}
      </div>
      <div class="dice-dock">
        <div class="dock-side-stat">
          <span>LAST D6</span>
          <strong>${gs.currentRoll > 0 ? gs.currentRoll : '—'}</strong>
        </div>
        <button class="d6-roll-btn" id="btn-roll-d6" ${canRoll ? '' : 'disabled'}>
          🎲 ${canRoll ? 'ROLL D6' : (gs.phase === 'SELECT_TOKEN' ? 'PICK TOKEN' : 'WAIT…')}
        </button>
        <div class="dock-side-stat right">
          <span>SPECIAL D20</span>
          <strong style="color:${cur.specialCooldown === 0 ? '#34D399' : '#94A3B8'};">${cur.specialCooldown === 0 ? 'READY (1)' : `CD ${cur.specialCooldown}R`}</strong>
        </div>
      </div>
    </div>`;

  bindTopbarActions(gameHud);
  gameHud.querySelector('#hud-exit').addEventListener('click', exitMatchToLobby);
  gameHud.querySelector('#hud-view-mode').addEventListener('click', () => {
    soundEngine.playClick();
    appState.settings.cameraPreset = appState.settings.cameraPreset === 'top' ? 'isometric' : 'top';
    saveAppState(appState);
    scene3d.setCameraPreset(appState.settings.cameraPreset);
    renderGameHud(engine.state);
    showToast(appState.settings.cameraPreset === 'top' ? 'VIEW: 2D TOP-DOWN CLASSIC' : 'VIEW: 3D ISOMETRIC HERO', '#10B981', '◈');
  });
  const presets = ['isometric', 'top', 'action'];
  gameHud.querySelector('#hud-cam').addEventListener('click', () => {
    soundEngine.playClick();
    const idx = (presets.indexOf(appState.settings.cameraPreset) + 1) % presets.length;
    appState.settings.cameraPreset = presets[idx];
    saveAppState(appState);
    scene3d.setCameraPreset(appState.settings.cameraPreset);
    renderGameHud(engine.state);
    showToast(`CAMERA: ${appState.settings.cameraPreset === 'top' ? '2D TOP-DOWN' : appState.settings.cameraPreset.toUpperCase() + ' 3D'}`, '#10B981', '🎥');
  });
  gameHud.querySelector('#btn-roll-d6')?.addEventListener('click', () => engine.rollStandardDice());
}

// ============================================================================
// MODALS (Tutorial Card, Voice Prank MediaRecorder, Victory Guardian, Poster)
// ============================================================================
function closeModal() {
  modalRoot.classList.add('hidden');
  modalRoot.innerHTML = '';
}

function openTutorialModal(power, onResume = null, isReadOnly = false) {
  modalRoot.classList.remove('hidden');
  const heroImg = power.id === 11 ? './assets/guide/shield_rule.png' : './assets/guide/dice_system.png';
  modalRoot.innerHTML = `
    <div class="modal-card">
      <div class="section-head">
        <span class="free-badge" style="color:${power.color};border-color:${power.color};background:${power.color}22;">RULE #${power.code} • ${power.cat}</span>
        <span style="font-size:24px;">${power.icon}</span>
      </div>
      <h2 style="margin:8px 0 4px;font-size:19px;font-weight:900;">${esc(power.name)}</h2>
      <img src="${heroImg}" alt="${esc(power.name)}" class="modal-img" style="max-height:165px;object-fit:cover;" />
      <p style="font-size:12px;color:var(--text);line-height:1.45;margin:8px 0;">${esc(power.short)}</p>
      <div class="glass-card" style="padding:9px;font-size:11px;color:var(--gold-bright);margin-bottom:12px;">
        💡 <strong>Pro Tip:</strong> ${esc(power.tip)}
      </div>
      ${!isReadOnly ? `
        <label style="display:flex;align-items:center;gap:8px;font-size:11px;color:var(--text-muted);margin-bottom:12px;cursor:pointer;">
          <input type="checkbox" id="tut-chk" ${appState.settings.showTutorialOnSpecial ? 'checked' : ''} />
          Show tutorial popup when Special Dice triggers
        </label>` : ''}
      <button class="btn btn-primary" id="tut-close" style="width:100%;">${isReadOnly ? 'CLOSE' : 'GOT IT! ACTIVATE POWER'}</button>
    </div>`;

  modalRoot.querySelector('#tut-close').addEventListener('click', () => {
    soundEngine.playClick();
    if (!isReadOnly) {
      const chk = modalRoot.querySelector('#tut-chk');
      appState.settings.showTutorialOnSpecial = Boolean(chk?.checked);
      engine.showTutorialOnSpecial = appState.settings.showTutorialOnSpecial;
      saveAppState(appState);
    }
    closeModal();
    if (onResume) onResume();
  });
}

function openVoicePrankModal(opponents, onLock) {
  let selectedIdx = opponents[0]?.idx ?? 1;
  let recording = false;
  let sec = 0;
  let timer = null;
  let recordedReady = false;

  const render = () => {
    modalRoot.classList.remove('hidden');
    modalRoot.innerHTML = `
      <div class="modal-card">
        <div class="section-head">
          <span class="free-badge" style="color:#FCA5A5;border-color:#EF4444;background:rgba(239,68,68,0.18);">RULE #20 • OFFLINE MIC</span>
          <span>🎙️</span>
        </div>
        <h2 style="margin:8px 0 4px;font-size:18px;font-weight:900;">VOICE PRANK RECORDER</h2>
        <p style="font-size:11px;color:var(--text-muted);margin:0;">Record a 3–5s clip (e.g. "Out-raa!"). Stored strictly in RAM Blob — plays on EVERY tile hop for target’s next 3 turns!</p>
        <div class="waveform-bars ${recording ? 'recording' : ''}">
          ${Array.from({ length: 14 }, () => '<i></i>').join('')}
        </div>
        <div style="text-align:center;font-size:12px;font-weight:800;color:${recording ? '#FCA5A5' : 'var(--emerald-bright)'};margin-bottom:8px;">
          ${recording ? `RECORDING… ${sec}s / 5s` : (recordedReady ? 'CLIP READY IN RAM BLOB ✓' : 'TAP RECORD OR USE DEFAULT PRANK SFX')}
        </div>
        <div style="font-size:10px;font-weight:800;color:var(--text-muted);letter-spacing:0.06em;">SELECT TARGET OPPONENT:</div>
        <div class="target-list">
          ${opponents.map(o => `<button class="target-btn ${selectedIdx === o.idx ? 'active' : ''}" data-tid="${o.idx}">${esc(o.name)}</button>`).join('')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn ${recording ? 'btn-danger' : 'btn-ghost'}" id="vp-rec">${recording ? '■ STOP' : '● RECORD MIC'}</button>
          <button class="btn btn-primary" id="vp-lock">LOCK PRANK (3T)</button>
        </div>
      </div>`;

    modalRoot.querySelectorAll('[data-tid]').forEach(b => b.addEventListener('click', () => {
      selectedIdx = Number(b.dataset.tid);
      render();
    }));
    modalRoot.querySelector('#vp-rec').addEventListener('click', async () => {
      if (!recording) {
        try {
          await soundEngine.startRecording();
          recording = true;
          sec = 0;
          timer = setInterval(async () => {
            sec += 1;
            if (sec >= 5) {
              clearInterval(timer);
              await soundEngine.stopRecording();
              recording = false;
              recordedReady = true;
            }
            render();
          }, 1000);
          render();
        } catch (err) {
          showToast(err.message || 'Mic unavailable — using synth prank!', '#F59E0B', '🎙️');
        }
      } else {
        clearInterval(timer);
        await soundEngine.stopRecording();
        recording = false;
        recordedReady = true;
        render();
      }
    });
    modalRoot.querySelector('#vp-lock').addEventListener('click', () => {
      if (timer) clearInterval(timer);
      soundEngine.assignPrankClip(selectedIdx, 'Out-raa!');
      soundEngine.playPrankHop(selectedIdx, 1);
      closeModal();
      if (onLock) onLock(selectedIdx);
    });
  };
  render();
}

function openGuardianModal(guardian, player, onDone, isTest = false) {
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card" style="text-align:center;border-color:var(--gold);">
      <span class="lobby-eyebrow">1ST TO CENTER GOAL • VICTORY GUARDIAN</span>
      <h2 style="margin:6px 0;font-size:21px;font-weight:900;color:var(--gold-bright);">${esc(guardian.name)}</h2>
      <img src="${guardian.img}" alt="${esc(guardian.name)}" class="modal-img" style="border-color:var(--gold);" />
      <div class="glass-card gold" style="padding:10px;margin:10px 0;">
        <div style="font-size:11px;color:var(--text-muted);">${esc(player.name)} CLAIMED THE TREASURE CHEST!</div>
        <div style="font-size:16px;font-weight:900;color:var(--gold-bright);margin-top:4px;">🎁 ${esc(guardian.bonusLabel)}</div>
      </div>
      <button class="btn btn-gold" id="grd-claim" style="width:100%;">${isTest ? 'CLOSE PREVIEW' : 'CLAIM BONUS &amp; CONTINUE'}</button>
    </div>`;
  modalRoot.querySelector('#grd-claim').addEventListener('click', () => {
    soundEngine.playUnlock();
    if (!isTest && !player.isAI) {
      appState.profile.coins += guardian.coins || 150;
      saveAppState(appState);
    }
    closeModal();
    if (onDone) onDone();
  });
}

function openMatchEndModal(winner, gs) {
  const humanWon = !winner.isAI && winner.idx === 0;
  const human = gs.players[0];
  const coinsEarned = humanWon ? 300 + human.captures * 25 : 80 + human.captures * 15;
  recordMatchResult(appState, {
    mode: `${gs.playerCount}P • ${gs.vsAI ? 'VS AI' : 'Local'}`,
    result: humanWon ? 'WIN' : 'FINISH',
    coinsEarned,
    captures: human.captures,
    specialUsed: human.specialUsed
  });

  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card" style="text-align:center;border-color:var(--gold);">
      <img src="./assets/logo.png" alt="VK Ludo" style="width:110px;margin:0 auto;display:block;" />
      <span class="lobby-eyebrow" style="margin-top:8px;">MATCH COMPLETE</span>
      <h2 style="margin:6px 0;font-size:24px;font-weight:900;color:${winner.color.light};">${esc(winner.name)} WINS!</h2>
      <div class="stats-grid" style="margin:12px 0;">
        <div class="stat-box gold"><strong>+${coinsEarned}</strong><span>Coins</span></div>
        <div class="stat-box"><strong>${human.captures}</strong><span>Cuts</span></div>
        <div class="stat-box"><strong>${human.specialUsed}</strong><span>D20</span></div>
        <div class="stat-box"><strong>R${gs.round}</strong><span>Rounds</span></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button class="btn btn-ghost" id="end-lobby">HOME LOBBY</button>
        <button class="btn btn-primary" id="end-rematch">PLAY AGAIN</button>
      </div>
    </div>`;

  modalRoot.querySelector('#end-lobby').addEventListener('click', () => { closeModal(); exitMatchToLobby(); });
  modalRoot.querySelector('#end-rematch').addEventListener('click', () => { closeModal(); launchMatch(gs.playerCount, gs.vsAI); });
}

function openPosterModal(src, title) {
  modalRoot.classList.remove('hidden');
  modalRoot.innerHTML = `
    <div class="modal-card wide">
      <div class="section-head" style="margin-bottom:8px;">
        <h2 style="font-size:15px;">${esc(title)}</h2>
        <button class="icon-btn" id="poster-close">✕</button>
      </div>
      <img src="${src}" alt="${esc(title)}" class="modal-img" style="max-height:74vh;object-fit:contain;margin:0 auto;" />
    </div>`;
  modalRoot.querySelector('#poster-close').addEventListener('click', closeModal);
  modalRoot.addEventListener('click', (e) => { if (e.target === modalRoot) closeModal(); }, { once: true });
}

// Initial render
renderHome();
