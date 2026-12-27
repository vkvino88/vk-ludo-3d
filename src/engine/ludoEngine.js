// VK Ludo — Complete Offline Game State Machine & All 20 Special Dice Power Rules
// Handles:
//  - 2P, 4P, 5P Pentagon & 6P Hexagon boards
//  - Standard D6 rolling, 6 to unlock, bonus roll on 6 or capture
//  - Automatic D20 Special Dice spin on rolling '1' (2-round cooldown per player!)
//  - ALL 20 Special Dice Powers with real board FX, shields, reflection, ghost mode, temp safe zones, home lock, freeze, direction reversal, voice prank
//  - First-to-Center-Goal Victory Guardian Treasure Chest bonus trigger
//  - Smart AI Bot opponent controller

import { GUARDIANS, SPECIAL_POWERS } from '../data/catalog.js';
import { createBoardGeometry, getTokenWorldPos, getTrackIndexForStep } from './boardGeometry.js';

export class LudoGameEngine {
  constructor(scene3d, soundEngine, callbacks = {}) {
    this.scene3d = scene3d;
    this.sound = soundEngine;
    this.cb = callbacks; // UI event listeners
    this.geom = null;
    this.state = null;
    this.busy = false;
    this.pendingPower = null; // active special power waiting for token/tile target
    this.aiTimer = null;
    this.matchEpoch = 0;
    this.timers = new Set();
  }

  schedule(fn, ms) {
    const epoch = this.matchEpoch;
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (epoch !== this.matchEpoch || !this.state) return;
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  clearAllTimers() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    this.timers.forEach(id => clearTimeout(id));
    this.timers.clear();
  }

  stopMatch() {
    this.matchEpoch += 1;
    this.clearAllTimers();
    this.busy = false;
    this.pendingPower = null;
    this.state = null;
    if (this.scene3d.cancelPending) this.scene3d.cancelPending();
    else {
      this.scene3d.hideDice();
      this.scene3d.setSelectionHighlights([], []);
    }
  }

  startMatch({ playerCount = 4, vsAI = true, equipped, showTutorialOnSpecial = true }) {
    this.stopMatch();
    this.showTutorialOnSpecial = showTutorialOnSpecial;
    this.geom = createBoardGeometry(playerCount);

    const players = this.geom.activePlayers.map((ap, idx) => ({
      idx,
      seat: ap.seat,
      name: vsAI && idx > 0 ? `${ap.color.name} BOT` : (idx === 0 ? 'VK_GAMER' : ap.name),
      isAI: vsAI && idx > 0,
      color: ap.color,
      tokens: [0, 1, 2, 3].map(ti => ({
        idx: ti,
        step: -1, // -1 = locked home base
        shieldRounds: 0,
        ghostRounds: 0,
        reflectCharges: 0
      })),
      specialCooldown: 0,     // 2-round cooldown after rolling D20
      doubleStepReady: false, // Power #02
      frozenTurns: 0,         // Power #08
      homeLockRounds: 0,      // Power #10
      prankTurns: 0,          // Power #20
      lastRoll: 0,            // Used by Power #17 Dice Steal
      captures: 0,
      specialUsed: 0,
      finished: false
    }));

    this.state = {
      playerCount,
      vsAI,
      players,
      turnIdx: 0,
      direction: 1, // 1 = clockwise, -1 = counter-clockwise (Power #18)
      round: 1,
      turnsInRound: 0,
      phase: 'ROLL', // 'ROLL' | 'SELECT_TOKEN' | 'POWER_TARGET' | 'ANIMATING' | 'ENDED'
      currentRoll: 0,
      extraRollQueued: false,
      firstGoalClaimed: false,
      tempSafeZones: {}, // trackIdx -> roundsLeft (Power #14)
      equippedGuardian: GUARDIANS.find(g => g.id === equipped.guardianId) || GUARDIANS[0],
      winner: null,
      lastD20Power: null
    };

    // Clear old token meshes cleanly so seat/player counts never clash
    if (this.scene3d.tokensGroup) {
      while (this.scene3d.tokensGroup.children.length > 0) {
        this.scene3d.tokensGroup.remove(this.scene3d.tokensGroup.children[0]);
      }
      this.scene3d.tokens.clear();
    }

    this.scene3d.setEquipped(equipped);
    this.scene3d.rebuildBoard(this.geom);
    this.scene3d.hideDice();
    this.scene3d.setSelectionHighlights([], []);
    this.scene3d.syncTokens(this.state);
    this.emitUpdate();
    this.announce(`MATCH START • ${playerCount}P ${this.geom.type.toUpperCase()}`, '#10B981');
  }

  stopAI() {
    this.clearAllTimers();
  }

  currentPlayer() {
    return this.state ? this.state.players[this.state.turnIdx] : null;
  }

  emitUpdate() {
    if (this.state && this.cb.onStateChange) this.cb.onStateChange(this.state);
  }

  announce(msg, color = '#10B981', icon = '✦') {
    if (this.state && this.cb.onToast) this.cb.onToast(msg, color, icon);
  }

  isSafeTrackTile(trackIdx) {
    if (trackIdx < 0) return true;
    if (this.geom.safeIndices.has(trackIdx)) return true;
    if ((this.state.tempSafeZones[trackIdx] || 0) > 0) return true;
    return false;
  }

  // =========================================================================
  // TURN & ROUND PROGRESSION
  // =========================================================================
  scheduleAIIfNeeded() {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    const pl = this.currentPlayer();
    if (!pl || !pl.isAI || !this.state || this.state.phase === 'ENDED') return;
    const epoch = this.matchEpoch;
    const run = (fn, ms) => {
      this.aiTimer = this.schedule(() => {
        if (epoch === this.matchEpoch) fn();
      }, ms);
    };
    if (this.state.phase === 'ROLL') {
      run(() => this.rollStandardDice(), 820);
    } else if (this.state.phase === 'SELECT_TOKEN') {
      run(() => this.aiChooseMove(), 620);
    } else if (this.state.phase === 'POWER_TARGET') {
      run(() => this.aiChoosePowerTarget(), 700);
    }
  }

  advanceTurn({ grantExtra = false } = {}) {
    if (!this.state || this.state.phase === 'ENDED') return;
    this.scene3d.setSelectionHighlights([], []);
    this.pendingPower = null;
    this.busy = false;

    const cur = this.currentPlayer();
    if (grantExtra || this.state.extraRollQueued) {
      this.state.extraRollQueued = false;
      this.state.phase = 'ROLL';
      this.announce(`${cur.name} • BONUS ROLL!`, '#F59E0B', '🎲');
      this.emitUpdate();
      this.scheduleAIIfNeeded();
      return;
    }

    // Decrement current player's prank turn counter if active
    if (cur.prankTurns > 0) cur.prankTurns -= 1;

    // Move to next active non-finished player
    const n = this.state.players.length;
    let steps = 0;
    do {
      this.state.turnIdx = (this.state.turnIdx + this.state.direction + n) % n;
      this.state.turnsInRound += 1;
      if (this.state.turnsInRound >= n) {
        this.state.turnsInRound = 0;
        this.onNewRound();
      }
      steps++;
    } while (this.state.players[this.state.turnIdx].finished && steps <= n);

    const next = this.currentPlayer();
    // Handle Freeze Turn (#08) skip
    if (next.frozenTurns > 0) {
      next.frozenTurns -= 1;
      this.sound.playFreeze();
      this.announce(`${next.name} IS FROZEN • TURN SKIPPED!`, '#38BDF8', '❄️');
      this.scene3d.syncTokens(this.state);
      this.emitUpdate();
      this.schedule(() => this.advanceTurn(), 1100);
      return;
    }

    this.state.phase = 'ROLL';
    this.scene3d.syncTokens(this.state);
    this.emitUpdate();
    this.scheduleAIIfNeeded();
  }

  onNewRound() {
    this.state.round += 1;
    // Tick down player cooldowns, shields, ghost mode, home locks
    this.state.players.forEach(p => {
      if (p.specialCooldown > 0) p.specialCooldown -= 1;
      if (p.homeLockRounds > 0) p.homeLockRounds -= 1;
      p.tokens.forEach(t => {
        if (t.shieldRounds > 0) t.shieldRounds -= 1;
        if (t.ghostRounds > 0) t.ghostRounds -= 1;
      });
    });
    // Tick down temporary safe zones (#14)
    Object.keys(this.state.tempSafeZones).forEach(k => {
      this.state.tempSafeZones[k] -= 1;
      if (this.state.tempSafeZones[k] <= 0) delete this.state.tempSafeZones[k];
    });
  }

  // =========================================================================
  // DUAL DICE SYSTEM (D6 STANDARD + AUTO D20 SPECIAL ON ROLL '1')
  // =========================================================================
  rollStandardDice(forcedValue = null) {
    if (!this.state || this.busy || this.state.phase !== 'ROLL') return;
    const pl = this.currentPlayer();
    this.busy = true;
    this.state.phase = 'ANIMATING';
    this.emitUpdate();

    const roll = forcedValue || (Math.floor(Math.random() * 6) + 1);
    this.sound.playDiceRoll();

    this.scene3d.rollD6(roll, () => {
      // Double Step (#02) multiplier!
      let effectiveRoll = roll;
      if (pl.doubleStepReady) {
        effectiveRoll = roll * 2;
        pl.doubleStepReady = false;
        this.announce(`DOUBLE STEP 2X • ${roll} → ${effectiveRoll}!`, '#10B981', '⚡');
      }
      pl.lastRoll = roll;
      this.state.currentRoll = effectiveRoll;

      // TRIGGER RULE: Rolling '1' automatically spins the 20-Sided Special Dice (2-round cooldown!)
      if (roll === 1 && pl.specialCooldown === 0) {
        pl.specialCooldown = 2;
        pl.specialUsed += 1;
        this.triggerSpecialD20(pl);
        return;
      }

      this.beginMoveSelection(pl, effectiveRoll, roll === 6);
    });
  }

  triggerSpecialD20(pl, forcedPowerId = null) {
    this.sound.playD20Spin();
    this.announce('ROLLED 1! SPECIAL D20 ACTIVATING…', '#10B981', '💎');
    const powerId = forcedPowerId || (Math.floor(Math.random() * 20) + 1);
    this.scene3d.rollD20(powerId, () => {
      this.sound.playD20Lock();
      this.state.lastD20Power = SPECIAL_POWERS.find(p => p.id === powerId);
      this.emitUpdate();
      // Optional First-Time Tutorial card for human player
      if (!pl.isAI && this.showTutorialOnSpecial && this.cb.onSpecialTutorial) {
        this.cb.onSpecialTutorial(this.state.lastD20Power, () => this.executeSpecialPower(powerId, pl));
      } else {
        this.executeSpecialPower(powerId, pl);
      }
    });
  }

  // =========================================================================
  // VALID MOVES & TOKEN EXECUTION
  // =========================================================================
  getMovableTokens(pl, roll, rawSix = false) {
    return pl.tokens.filter(t => {
      if (t.step >= this.geom.goalStep) return false;
      if (t.step === -1) return Boolean(rawSix) && pl.homeLockRounds === 0;
      return (t.step + roll) <= this.geom.goalStep;
    });
  }

  beginMoveSelection(pl, effectiveRoll, rawSix) {
    this.state.currentRawSix = Boolean(rawSix);
    const movable = this.getMovableTokens(pl, effectiveRoll, rawSix);
    if (movable.length === 0) {
      this.busy = false;
      if (pl.homeLockRounds > 0 && rawSix) {
        this.announce(`${pl.name} HOME IS LOCKED!`, '#F59E0B', '🔒');
      } else {
        this.announce(`${pl.name} • NO VALID MOVES`, '#94A3B8', '•');
      }
      this.schedule(() => this.advanceTurn({ grantExtra: false }), 650);
      return;
    }

    // If only 1 valid move exists, auto-play cleanly for crisp mobile pacing
    if (movable.length === 1) {
      this.executeTokenMove(pl, movable[0], effectiveRoll, rawSix);
      return;
    }

    this.state.phase = 'SELECT_TOKEN';
    this.busy = false;
    const keys = movable.map(t => `${pl.seat}_${t.idx}`);
    this.scene3d.setSelectionHighlights(keys, []);
    this.emitUpdate();
    this.scheduleAIIfNeeded();
  }

  onTokenClicked(seat, tokenIdx) {
    if (!this.state || this.busy) return;
    const pl = this.currentPlayer();
    if (pl.isAI) return;

    if (this.state.phase === 'SELECT_TOKEN') {
      if (seat !== pl.seat) return;
      const tok = pl.tokens[tokenIdx];
      const rawSix = Boolean(this.state.currentRawSix);
      const movable = this.getMovableTokens(pl, this.state.currentRoll, rawSix);
      if (movable.some(m => m.idx === tokenIdx)) {
        this.executeTokenMove(pl, tok, this.state.currentRoll, rawSix);
      }
      return;
    }

    if (this.state.phase === 'POWER_TARGET' && this.pendingPower) {
      this.resolvePowerTargetToken(seat, tokenIdx);
    }
  }

  onTileClicked(trackIdx) {
    if (!this.state || this.busy || this.state.phase !== 'POWER_TARGET' || !this.pendingPower) return;
    const pl = this.currentPlayer();
    if (pl.isAI) return;
    if (this.pendingPower.id === 14) {
      this.applySafeZoneCreator(trackIdx);
    }
  }

  executeTokenMove(pl, tok, steps, rawSix) {
    this.busy = true;
    this.state.phase = 'ANIMATING';
    this.scene3d.setSelectionHighlights([], []);

    // Unlock straight from Home Base to Start!
    if (tok.step === -1) {
      tok.step = 0;
      const dest = getTokenWorldPos(this.geom, pl.seat, tok.idx, 0);
      this.sound.playUnlock();
      this.scene3d.animateTokenPath(pl.seat, tok.idx, [dest], {
        onStep: (i, target, sp) => {
          if (this.cb.onStepLabel) this.cb.onStepLabel(sp.x, sp.y, 'START!', pl.color.hex);
        },
        onComplete: () => {
          this.scene3d.syncTokens(this.state);
          this.finishMoveChecks(pl, tok, rawSix, false);
        }
      });
      return;
    }

    // Build hop-by-hop waypoints!
    const waypoints = [];
    for (let s = 1; s <= steps; s++) {
      waypoints.push(getTokenWorldPos(this.geom, pl.seat, tok.idx, tok.step + s));
    }
    tok.step += steps;
    const prankActive = pl.prankTurns > 0;

    this.scene3d.animateTokenPath(pl.seat, tok.idx, waypoints, {
      prankColor: prankActive ? 0xef4444 : null,
      onStep: (i, target, sp) => {
        if (prankActive) this.sound.playPrankHop(pl.idx, i + 1);
        else this.sound.playHop(i + 1);
        if (this.cb.onStepLabel) {
          this.cb.onStepLabel(sp.x, sp.y, prankActive ? 'OUT-RAA!' : String(i + 1), prankActive ? '#EF4444' : pl.color.hex);
        }
      },
      onComplete: () => {
        this.scene3d.syncTokens(this.state);
        this.handleLandingEffects(pl, tok, rawSix);
      }
    });
  }

  handleLandingEffects(pl, tok, rawSix) {
    // 1. Check Center Goal reach!
    if (tok.step >= this.geom.goalStep) {
      tok.step = this.geom.goalStep;
      this.sound.playVictory();
      const goalPos = getTokenWorldPos(this.geom, pl.seat, tok.idx, tok.step);
      this.scene3d.spawnImpactBurst(goalPos.x, goalPos.z, 0xfbbf24);

      // FIRST PLAYER TO REACH CENTER GOAL -> Victory Guardian Treasure Chest Celebration!
      if (!this.state.firstGoalClaimed) {
        this.state.firstGoalClaimed = true;
        this.triggerVictoryGuardianReward(pl, () => this.checkWinAndContinue(pl, true));
        return;
      }

      this.announce(`${pl.name} TOKEN REACHED GOAL!`, '#F59E0B', '🏆');
      this.checkWinAndContinue(pl, true);
      return;
    }

    // 2. Check Capture (respecting Ghost Mode #12, Safe Stars, Personal Shield #11, Reverse Reflect #13)
    const trackIdx = getTrackIndexForStep(this.geom, pl.seat, tok.step);
    let capturedAny = false;
    if (trackIdx !== -1 && tok.ghostRounds === 0) {
      if (this.isSafeTrackTile(trackIdx)) {
        this.sound.playSafeStar();
      } else {
        // Find opponent tokens sitting on this exact track tile
        const victims = [];
        this.state.players.forEach(op => {
          if (op.seat === pl.seat) return;
          op.tokens.forEach(ot => {
            if (getTrackIndexForStep(this.geom, op.seat, ot.step) === trackIdx) {
              victims.push({ op, ot });
            }
          });
        });

        if (victims.length > 0) {
          const { op, ot } = victims[0];
          if (ot.shieldRounds > 0) {
            this.sound.playShield();
            this.announce('SHIELD DEFLECTED ATTACK!', '#10B981', '🛡️');
          } else if (ot.reflectCharges > 0) {
            // Reverse Reflect (#13) bounces attack right back onto attacker!
            ot.reflectCharges -= 1;
            this.sound.playShield();
            this.announce('REVERSE REFLECT! ATTACKER SENT HOME!', '#3B82F6', '🪞');
            this.sendTokenHomeWithRewind(pl, tok, () => this.finishMoveChecks(pl, tok, rawSix, false));
            return;
          } else {
            capturedAny = true;
            pl.captures += 1;
            this.announce(`${pl.name} CUT ${op.name}!`, '#EF4444', '💥');
            this.sendTokenHomeWithRewind(op, ot, () => this.finishMoveChecks(pl, tok, rawSix, true));
            return;
          }
        }
      }
    }

    this.finishMoveChecks(pl, tok, rawSix, capturedAny);
  }

  sendTokenHomeWithRewind(victimPlayer, victimToken, onDone) {
    const startWp = getTokenWorldPos(this.geom, victimPlayer.seat, victimToken.idx, victimToken.step);
    const homeWp = getTokenWorldPos(this.geom, victimPlayer.seat, victimToken.idx, -1);
    victimToken.step = -1;
    victimToken.shieldRounds = 0;
    victimToken.ghostRounds = 0;

    this.sound.playCaptureRewind();
    this.scene3d.spawnImpactBurst(startWp.x, startWp.z, 0xef4444);
    this.scene3d.animateTokenPath(victimPlayer.seat, victimToken.idx, [homeWp], {
      isCapture: true,
      onComplete: () => {
        this.scene3d.syncTokens(this.state);
        if (onDone) onDone();
      }
    });
  }

  triggerVictoryGuardianReward(pl, onDone) {
    const g = this.state.equippedGuardian;
    // Apply actual gameplay bonus!
    if (g.bonusType === 'coins_shield') {
      pl.tokens.forEach(t => { if (t.step >= 0 && t.step < this.geom.goalStep) t.shieldRounds = Math.max(t.shieldRounds, 1); });
    } else if (g.bonusType === 'extra_roll') {
      this.state.extraRollQueued = true;
    } else if (g.bonusType === 'steps_bonus') {
      pl.tokens.forEach(t => {
        if (t.step >= 0 && t.step < this.geom.goalStep) {
          t.step = Math.min(this.geom.goalStep - 1, t.step + 3);
        }
      });
    }
    this.scene3d.syncTokens(this.state);
    if (this.cb.onGuardianReward) {
      this.cb.onGuardianReward(g, pl, () => {
        if (onDone) onDone();
      });
    } else {
      if (onDone) onDone();
    }
  }

  checkWinAndContinue(pl, grantBonus) {
    if (pl.tokens.every(t => t.step >= this.geom.goalStep)) {
      pl.finished = true;
      this.state.winner = pl;
      this.state.phase = 'ENDED';
      this.sound.playVictory();
      this.emitUpdate();
      if (this.cb.onMatchEnd) this.cb.onMatchEnd(pl, this.state);
      return;
    }
    this.finishMoveChecks(pl, null, grantBonus, false);
  }

  finishMoveChecks(pl, tok, rawSix, captured) {
    this.scene3d.syncTokens(this.state);
    const bonus = Boolean(rawSix || captured);
    this.advanceTurn({ grantExtra: bonus });
  }

  // =========================================================================
  // ALL 20 SPECIAL DICE POWER IMPLEMENTATIONS
  // =========================================================================
  executeSpecialPower(powerId, pl) {
    const power = SPECIAL_POWERS.find(p => p.id === powerId) || SPECIAL_POWERS[0];
    this.announce(`D20 #${power.code}: ${power.name}`, power.color, power.icon);

    const ownActive = pl.tokens.filter(t => t.step >= 0 && t.step < this.geom.goalStep);
    const ownHome = pl.tokens.filter(t => t.step === -1);
    const oppActive = [];
    this.state.players.forEach(op => {
      if (op.seat === pl.seat) return;
      op.tokens.forEach(ot => {
        if (ot.step >= 0 && ot.step < this.geom.goalStep) oppActive.push({ op, ot });
      });
    });

    const continueAfterPower = (delay = 650, extraRoll = false) => {
      this.scene3d.syncTokens(this.state);
      this.emitUpdate();
      this.schedule(() => {
        if (extraRoll) this.advanceTurn({ grantExtra: true });
        else this.beginMoveSelection(pl, this.state.currentRoll, false);
      }, delay);
    };

    switch (powerId) {
      case 1: { // FREE EXIT: Unlock 1 token straight to Start without a 6
        if (ownHome.length > 0) {
          const t = ownHome[0];
          t.step = 0;
          this.sound.playUnlock();
          const wp = getTokenWorldPos(this.geom, pl.seat, t.idx, 0);
          this.scene3d.animateTokenPath(pl.seat, t.idx, [wp], { onComplete: () => continueAfterPower(450, false) });
        } else {
          this.announce('ALL TOKENS ALREADY OUT! +1 BONUS ROLL', '#F59E0B', '🎲');
          continueAfterPower(550, true);
        }
        return;
      }
      case 2: { // DOUBLE STEP (2X)
        pl.doubleStepReady = true;
        continueAfterPower(550, false);
        return;
      }
      case 3: { // TELEPORT TO SAFE
        if (ownActive.length > 0) {
          const t = ownActive[0];
          // Find next safe star ahead on outer track
          let targetStep = t.step;
          for (let d = 1; d <= 16; d++) {
            const tr = getTrackIndexForStep(this.geom, pl.seat, t.step + d);
            if (tr !== -1 && this.isSafeTrackTile(tr)) {
              targetStep = t.step + d;
              break;
            }
          }
          t.step = Math.min(this.geom.goalStep - 1, targetStep === t.step ? t.step + 3 : targetStep);
          this.sound.playTeleport();
          const wp = getTokenWorldPos(this.geom, pl.seat, t.idx, t.step);
          this.scene3d.spawnImpactBurst(wp.x, wp.z, 0x10b981);
          this.scene3d.animateTokenPath(pl.seat, t.idx, [wp], { onComplete: () => continueAfterPower(450, false) });
        } else continueAfterPower(450, false);
        return;
      }
      case 4: { // BONUS ROLL (+1)
        this.state.extraRollQueued = true;
        continueAfterPower(500, true);
        return;
      }
      case 5: { // HOME SPRINT (+4 rapid steps toward Center Goal)
        if (ownActive.length > 0) {
          const leader = ownActive.reduce((a, b) => (a.step > b.step ? a : b));
          const dist = Math.min(4, this.geom.goalStep - leader.step);
          const wps = [];
          for (let i = 1; i <= dist; i++) wps.push(getTokenWorldPos(this.geom, pl.seat, leader.idx, leader.step + i));
          leader.step += dist;
          this.sound.playTeleport();
          this.scene3d.animateTokenPath(pl.seat, leader.idx, wps, {
            onStep: (i, tgt, sp) => {
              this.sound.playHop(i + 2);
              if (this.cb.onStepLabel) this.cb.onStepLabel(sp.x, sp.y, 'SPRINT!', '#10B981');
            },
            onComplete: () => this.handleLandingEffects(pl, leader, false)
          });
        } else continueAfterPower(500, false);
        return;
      }
      case 6: { // SNIPER SHOT (target exposed opponent tokens, fallback to all active)
        const exposed = oppActive.filter(x => !this.isSafeTrackTile(getTrackIndexForStep(this.geom, x.op.seat, x.ot.step)));
        const list = exposed.length > 0 ? exposed : oppActive;
        if (list.length > 0) {
          this.enterPowerTargetMode(power, list.map(x => `${x.op.seat}_${x.ot.idx}`), []);
        } else continueAfterPower(500, false);
        return;
      }
      case 7: { // PUSH BACK (-5)
        if (oppActive.length > 0) {
          this.enterPowerTargetMode(power, oppActive.map(x => `${x.op.seat}_${x.ot.idx}`), []);
        } else continueAfterPower(500, false);
        return;
      }
      case 8: { // FREEZE TURN
        const opponents = this.state.players.filter(o => o.seat !== pl.seat && !o.finished);
        if (opponents.length > 0) {
          if (pl.isAI) {
            opponents[0].frozenTurns += 1;
            this.sound.playFreeze();
            continueAfterPower(550, false);
          } else {
            const keys = oppActive.map(x => `${x.op.seat}_${x.ot.idx}`);
            if (keys.length === 0) {
              opponents[0].frozenTurns += 1;
              this.sound.playFreeze();
              this.announce(`FROZE ${opponents[0].name}!`, '#38BDF8', '❄️');
              continueAfterPower(550, false);
            } else {
              this.enterPowerTargetMode(power, keys, []);
            }
          }
        } else continueAfterPower(450, false);
        return;
      }
      case 9: { // MAGNET PULL (find nearest opponent ahead on the shared track!)
        if (ownActive.length > 0 && oppActive.length > 0) {
          const mine = ownActive.reduce((a, b) => (a.step > b.step ? a : b));
          const myTrack = getTrackIndexForStep(this.geom, pl.seat, mine.step);
          const myPos = getTokenWorldPos(this.geom, pl.seat, mine.idx, mine.step);
          // Rank active opponents by clockwise distance ahead of mine
          let victim = oppActive[0];
          if (myTrack >= 0) {
            let bestDist = 999;
            oppActive.forEach(cand => {
              const ct = getTrackIndexForStep(this.geom, cand.op.seat, cand.ot.step);
              if (ct < 0) return;
              const d = (ct - myTrack + this.geom.trackLen) % this.geom.trackLen;
              if (d > 0 && d < bestDist) { bestDist = d; victim = cand; }
            });
          }
          const vPos = getTokenWorldPos(this.geom, victim.op.seat, victim.ot.idx, victim.ot.step);
          this.sound.playLaser();
          this.scene3d.spawnLaserBeam(myPos, vPos, 0xf97316);
          if (victim.ot.shieldRounds > 0) {
            this.sound.playShield();
            this.announce('MAGNET BLOCKED BY SHIELD!', '#10B981', '🛡️');
            continueAfterPower(550, false);
          } else if (victim.ot.reflectCharges > 0) {
            victim.ot.reflectCharges -= 1;
            this.sound.playShield();
            this.announce('REVERSE REFLECT! MAGNET REBOUNDED!', '#3B82F6', '🪞');
            this.sendTokenHomeWithRewind(pl, mine, () => continueAfterPower(350, false));
          } else {
            this.sendTokenHomeWithRewind(victim.op, victim.ot, () => {
              pl.captures += 1;
              continueAfterPower(350, true);
            });
          }
        } else continueAfterPower(500, false);
        return;
      }
      case 10: { // HOME LOCK (seal opponent home bases for 2 rounds)
        this.state.players.forEach(op => {
          if (op.seat !== pl.seat) op.homeLockRounds = 2;
        });
        this.sound.playShield();
        continueAfterPower(650, false);
        return;
      }
      case 11: { // PERSONAL SHIELD (emerald energy dome for 1 round)
        if (ownActive.length > 0) {
          ownActive[0].shieldRounds = 1;
          this.sound.playShield();
        }
        continueAfterPower(550, false);
        return;
      }
      case 12: { // GHOST MODE (pass through occupied tiles)
        pl.tokens.forEach(t => { if (t.step >= 0 && t.step < this.geom.goalStep) t.ghostRounds = 1; });
        this.sound.playTeleport();
        continueAfterPower(550, false);
        return;
      }
      case 13: { // REVERSE REFLECT
        pl.tokens.forEach(t => { if (t.step >= 0 && t.step < this.geom.goalStep) t.reflectCharges = 1; });
        this.sound.playShield();
        continueAfterPower(550, false);
        return;
      }
      case 14: { // SAFE ZONE CREATOR (turn tile into Safe Zone for 2 rounds)
        if (pl.isAI || ownActive.length === 0) {
          const fallbackIdx = ownActive.length > 0 ? getTrackIndexForStep(this.geom, pl.seat, ownActive[0].step) : this.geom.startIndices[pl.seat];
          this.applySafeZoneCreator(fallbackIdx >= 0 ? fallbackIdx : this.geom.startIndices[pl.seat]);
        } else {
          const ownTileIdxs = ownActive.map(t => getTrackIndexForStep(this.geom, pl.seat, t.step)).filter(i => i >= 0);
          if (ownTileIdxs.length > 0) {
            this.enterPowerTargetMode(power, [], ownTileIdxs);
          } else {
            this.applySafeZoneCreator(this.geom.startIndices[pl.seat]);
          }
        }
        return;
      }
      case 15: { // EMERGENCY RECALL (safe escape to Start Point)
        if (ownActive.length > 0) {
          const t = ownActive.reduce((a, b) => (a.step < b.step ? a : b));
          t.step = 0;
          this.sound.playTeleport();
          const wp = getTokenWorldPos(this.geom, pl.seat, t.idx, 0);
          this.scene3d.animateTokenPath(pl.seat, t.idx, [wp], { onComplete: () => continueAfterPower(450, false) });
        } else continueAfterPower(450, false);
        return;
      }
      case 16: { // POSITION SWAP — EXACT world-track tile swap between players!
        const myTrackCandidates = ownActive.filter(t => getTrackIndexForStep(this.geom, pl.seat, t.step) >= 0);
        const opTrackCandidates = oppActive.filter(x => getTrackIndexForStep(this.geom, x.op.seat, x.ot.step) >= 0);
        if (myTrackCandidates.length > 0 && opTrackCandidates.length > 0) {
          // Pick our lagging token and the opponent's leading token for maximum tactical payoff!
          const mine = myTrackCandidates.reduce((a, b) => (a.step < b.step ? a : b));
          const opp = opTrackCandidates.reduce((a, b) => (a.ot.step > b.ot.step ? a : b));
          const mineTrack = getTrackIndexForStep(this.geom, pl.seat, mine.step);
          const oppTrack = getTrackIndexForStep(this.geom, opp.op.seat, opp.ot.step);
          const myStart = this.geom.startIndices[pl.seat];
          const opStart = this.geom.startIndices[opp.op.seat];
          const newMyStep = (oppTrack - myStart + this.geom.trackLen) % this.geom.trackLen;
          const newOpStep = (mineTrack - opStart + this.geom.trackLen) % this.geom.trackLen;
          mine.step = Math.min(this.geom.trackStepsToHome, newMyStep);
          opp.ot.step = Math.min(this.geom.trackStepsToHome, newOpStep);
          this.sound.playTeleport();
          const pA = getTokenWorldPos(this.geom, pl.seat, mine.idx, mine.step);
          const pB = getTokenWorldPos(this.geom, opp.op.seat, opp.ot.idx, opp.ot.step);
          this.scene3d.spawnImpactBurst(pA.x, pA.z, 0xf59e0b);
          this.scene3d.spawnImpactBurst(pB.x, pB.z, 0xf59e0b);
          this.scene3d.animateTokenPath(pl.seat, mine.idx, [pA], {});
          this.scene3d.animateTokenPath(opp.op.seat, opp.ot.idx, [pB], { onComplete: () => continueAfterPower(300, false) });
          return;
        }
        continueAfterPower(550, false);
        return;
      }
      case 17: { // DICE STEAL (steal last opponent roll value!)
        const others = this.state.players.filter(o => o.seat !== pl.seat && o.lastRoll > 0);
        if (others.length > 0) {
          const stolen = Math.max(...others.map(o => o.lastRoll));
          this.state.currentRoll = stolen;
          this.state.currentRawSix = (stolen === 6);
          pl.lastRoll = stolen;
          this.announce(`STOLE ROLL VALUE: ${stolen}!`, '#F59E0B', '🧲');
        }
        continueAfterPower(550, false);
        return;
      }
      case 18: { // REVERSE DIRECTION (CW <-> CCW)
        this.state.direction *= -1;
        this.sound.playD20Lock();
        this.announce(this.state.direction === 1 ? 'TURN ORDER: CLOCKWISE' : 'TURN ORDER: COUNTER-CLOCKWISE', '#A855F7', '🔁');
        continueAfterPower(650, false);
        return;
      }
      case 19: { // MYSTERY ROULETTE (picks random 1..18 or 20)
        const pool = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,20];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        this.announce(`ROULETTE → RULE #${String(chosen).padStart(2, '0')}!`, '#EC4899', '🎰');
        this.schedule(() => this.executeSpecialPower(chosen, pl), 650);
        return;
      }
      case 20: { // VOICE PRANK (Offline Mic Feature -> MediaRecorder modal!)
        const opps = this.state.players.filter(o => o.seat !== pl.seat && !o.finished);
        if (pl.isAI || !this.cb.onVoicePrankModal) {
          if (opps.length > 0) {
            opps[0].prankTurns = 3;
            this.sound.playPrankFallbackHop(1);
            this.announce(`VOICE PRANK ON ${opps[0].name} (3 TURNS)!`, '#EF4444', '🎙️');
          }
          continueAfterPower(650, false);
        } else {
          this.cb.onVoicePrankModal(opps, (targetIdx) => {
            const target = this.state.players.find(p => p.idx === targetIdx);
            if (target) {
              target.prankTurns = 3;
              this.announce(`VOICE PRANK LOCKED ON ${target.name}!`, '#EF4444', '🎙️');
            }
            continueAfterPower(400, false);
          });
        }
        return;
      }
      default:
        continueAfterPower(400, false);
    }
  }

  enterPowerTargetMode(power, tokenKeys, tileIndices) {
    this.pendingPower = power;
    this.state.phase = 'POWER_TARGET';
    this.busy = false;
    this.scene3d.setSelectionHighlights(tokenKeys, tileIndices);
    this.emitUpdate();
    this.scheduleAIIfNeeded();
  }

  resolvePowerTargetToken(seat, tokenIdx) {
    const pl = this.currentPlayer();
    const targetPl = this.state.players.find(p => p.seat === seat);
    if (!targetPl || targetPl.seat === pl.seat) return;
    const tok = targetPl.tokens[tokenIdx];
    if (!tok || tok.step < 0) return;

    const pId = this.pendingPower.id;
    this.pendingPower = null;
    this.scene3d.setSelectionHighlights([], []);
    this.busy = true;
    this.state.phase = 'ANIMATING';

    if (pId === 6) { // SNIPER SHOT
      const shooter = pl.tokens.find(t => t.step >= 0 && t.step < this.geom.goalStep) || pl.tokens[0];
      const fromPos = getTokenWorldPos(this.geom, pl.seat, shooter.idx, Math.max(0, shooter.step));
      const toPos = getTokenWorldPos(this.geom, targetPl.seat, tok.idx, tok.step);
      this.sound.playLaser();
      this.scene3d.spawnLaserBeam(fromPos, toPos, 0xef4444);
      if (tok.shieldRounds > 0) {
        this.sound.playShield();
        this.announce('SNIPER BLOCKED BY SHIELD!', '#10B981', '🛡️');
        this.schedule(() => this.beginMoveSelection(pl, this.state.currentRoll, this.state.currentRawSix), 550);
      } else if (tok.reflectCharges > 0 && shooter.step >= 0 && shooter.step < this.geom.goalStep) {
        tok.reflectCharges -= 1;
        this.sound.playShield();
        this.announce('REVERSE REFLECT! SNIPER REBOUNDED!', '#3B82F6', '🪞');
        this.sendTokenHomeWithRewind(pl, shooter, () => this.beginMoveSelection(pl, this.state.currentRoll, this.state.currentRawSix));
      } else {
        pl.captures += 1;
        this.sendTokenHomeWithRewind(targetPl, tok, () => this.beginMoveSelection(pl, this.state.currentRoll, this.state.currentRawSix));
      }
    } else if (pId === 7) { // PUSH BACK (-5)
      tok.step = Math.max(0, tok.step - 5);
      const wp = getTokenWorldPos(this.geom, targetPl.seat, tok.idx, tok.step);
      this.sound.playCaptureRewind();
      this.scene3d.animateTokenPath(targetPl.seat, tok.idx, [wp], {
        isCapture: true,
        onComplete: () => {
          this.scene3d.syncTokens(this.state);
          this.beginMoveSelection(pl, this.state.currentRoll, this.state.currentRawSix);
        }
      });
    } else if (pId === 8) { // FREEZE TURN
      targetPl.frozenTurns += 1;
      this.sound.playFreeze();
      this.announce(`${targetPl.name} FROZEN FOR 1 TURN!`, '#38BDF8', '❄️');
      this.scene3d.syncTokens(this.state);
      this.schedule(() => this.beginMoveSelection(pl, this.state.currentRoll, this.state.currentRawSix), 600);
    }
  }

  applySafeZoneCreator(trackIdx) {
    this.pendingPower = null;
    this.scene3d.setSelectionHighlights([], []);
    this.state.tempSafeZones[trackIdx] = 2;
    this.sound.playSafeStar();
    const t = this.geom.trackTiles[trackIdx];
    if (t) this.scene3d.spawnRipple(t.x, t.z, 0x10b981, 2.5);
    this.announce('SAFE ZONE CREATED (2 ROUNDS)!', '#34D399', '⭐');
    this.scene3d.syncTokens(this.state);
    this.schedule(() => this.beginMoveSelection(this.currentPlayer(), this.state.currentRoll, this.state.currentRawSix), 500);
  }

  // =========================================================================
  // SMART AI BOT DECISION MAKING
  // =========================================================================
  aiChooseMove() {
    const pl = this.currentPlayer();
    const rawSix = Boolean(this.state.currentRawSix);
    const movable = this.getMovableTokens(pl, this.state.currentRoll, rawSix);
    if (movable.length === 0) return this.advanceTurn();

    let best = movable[0];
    let bestScore = -999;
    movable.forEach(t => {
      let sc = 0;
      if (t.step === -1) sc += 75;
      else {
        const nextStep = t.step + this.state.currentRoll;
        if (nextStep >= this.geom.goalStep) sc += 200;
        if (nextStep > this.geom.trackStepsToHome) sc += 55;
        const tr = getTrackIndexForStep(this.geom, pl.seat, nextStep);
        if (tr >= 0) {
          if (this.isSafeTrackTile(tr)) sc += 30;
          const hits = this.state.players.some(op =>
            op.seat !== pl.seat && op.tokens.some(ot => getTrackIndexForStep(this.geom, op.seat, ot.step) === tr && ot.shieldRounds === 0)
          );
          if (hits) sc += 120;
        }
        sc += t.step * 0.6;
      }
      if (sc > bestScore) { bestScore = sc; best = t; }
    });
    this.executeTokenMove(pl, best, this.state.currentRoll, rawSix);
  }

  aiChoosePowerTarget() {
    const pl = this.currentPlayer();
    const oppActive = [];
    this.state.players.forEach(op => {
      if (op.seat === pl.seat) return;
      op.tokens.forEach(ot => {
        if (ot.step >= 0 && ot.step < this.geom.goalStep) oppActive.push({ op, ot });
      });
    });
    if (oppActive.length > 0) {
      // Target opponent furthest along!
      oppActive.sort((a, b) => b.ot.step - a.ot.step);
      this.resolvePowerTargetToken(oppActive[0].op.seat, oppActive[0].ot.idx);
    } else {
      this.pendingPower = null;
      this.beginMoveSelection(pl, this.state.currentRoll, false);
    }
  }
}
