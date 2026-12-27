// VK Ludo — Exact Gap-Free 3D Board Topology & Coordinate System
// Supports:
//  - 4-Player Classic Square (also used by 2-Player opposite corners)
//  - 5-Player True Regular Pentagon (equal 5-arm radial star, 5 golden star Safe Zones, 5-way center goal)
//  - 6-Player True Regular Hexagon (equal 6-arm radial star, 6 golden star Safe Zones, 6-way center goal)

import { PLAYER_COLORS } from '../data/catalog.js';

/**
 * Generates exact geometry descriptor for the chosen playerCount (2, 4, 5, or 6).
 * Units are Three.js world units centered at (0, 0, 0), board top surface ~ y=0.
 */
export function createBoardGeometry(playerCount = 4) {
  if (playerCount === 5) return buildRadialBoard(5);
  if (playerCount === 6) return buildRadialBoard(6);
  // 2-Player & 4-Player use the iconic 15×15 Classic Square Ludo board
  return buildSquareBoard(playerCount === 2 ? 2 : 4);
}

// =========================================================================
// 1. CLASSIC 15×15 SQUARE BOARD (2P & 4P)
// =========================================================================
function buildSquareBoard(activeCount) {
  const S = 0.88; // tile unit size
  const gridToWorld = (col, row) => ({
    x: (col - 7) * S,
    z: (row - 7) * S
  });

  // Exact classic 52-tile CLOCKWISE outer loop (col, row)
  // P0 Green (Bottom-Left base, starts at (1, 6) heading Right -> actually let's match standard Ludo):
  // Let's map:
  //   0: Green  (Bottom-Left base, cols 0..5, rows 9..14) -> starts going UP col 6 row 13
  //   1: Red    (Top-Left base,    cols 0..5, rows 0..5)  -> starts going RIGHT row 6 col 1
  //   2: Yellow (Top-Right base,   cols 9..14, rows 0..5) -> starts going DOWN col 8 row 1
  //   3: Blue   (Bottom-Right base,cols 9..14, rows 9..14)-> starts going LEFT row 8 col 13
  // Check clockwise visual order around center:
  //   Bottom-Left (Green) -> Top-Left (Red) -> Top-Right (Yellow) -> Bottom-Right (Blue)
  //   Wait: check the classic loop below matches that EXACT order!
  const loopCoords = [
    // Arm Left-Bottom going UP (col 6, row 13 -> 9) — Green start is index 0: (6, 13)
    [6,13],[6,12],[6,11],[6,10],[6,9],
    // Arm Left going LEFT (row 8, col 5 -> 0)
    [5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
    // Left tip middle (0,7) then top (0,6)
    [0,7],[0,6],
    // Arm Left going RIGHT (row 6, col 1 -> 5) — Red start is index 13: (1, 6)
    [1,6],[2,6],[3,6],[4,6],[5,6],
    // Arm Top going UP (col 6, row 5 -> 0)
    [6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
    // Top tip middle (7,0) then right (8,0)
    [7,0],[8,0],
    // Arm Top going DOWN (col 8, row 1 -> 5) — Yellow start is index 26: (8, 1)
    [8,1],[8,2],[8,3],[8,4],[8,5],
    // Arm Right going RIGHT (row 6, col 9 -> 14)
    [9,6],[10,6],[11,6],[12,6],[13,6],[14,6],
    // Right tip middle (14,7) then bottom (14,8)
    [14,7],[14,8],
    // Arm Right going LEFT (row 8, col 13 -> 9) — Blue start is index 39: (13, 8)
    [13,8],[12,8],[11,8],[10,8],[9,8],
    // Arm Bottom going DOWN (col 8, row 9 -> 14)
    [8,9],[8,10],[8,11],[8,12],[8,13],[8,14],
    // Bottom tip middle (7,14) then left (6,14)
    [7,14],[6,14]
  ];

  // Verify length = 52
  const trackLen = loopCoords.length; // 52
  const startIndices = [0, 13, 26, 39];
  // Classic 8 safe stars: 4 Start tiles + 4 mid-arm stars (8 steps before each next start -> index 8, 21, 34, 47)
  const safeIndices = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

  const trackTiles = loopCoords.map(([col, row], i) => {
    const pos = gridToWorld(col, row);
    const startOwner = startIndices.indexOf(i);
    return {
      index: i,
      x: pos.x,
      z: pos.z,
      angle: 0,
      w: S * 0.94,
      d: S * 0.94,
      isSafe: safeIndices.has(i),
      isStart: startOwner !== -1,
      startOwner: startOwner !== -1 ? startOwner : null
    };
  });

  // Home lanes (5 colored tiles heading straight into Center Goal)
  const homeLaneCoords = [
    [[7,13],[7,12],[7,11],[7,10],[7,9]], // P0 Green (Bottom -> Up)
    [[1,7],[2,7],[3,7],[4,7],[5,7]],     // P1 Red (Left -> Right)
    [[7,1],[7,2],[7,3],[7,4],[7,5]],     // P2 Yellow (Top -> Down)
    [[13,7],[12,7],[11,7],[10,7],[9,7]]  // P3 Blue (Right -> Left)
  ];

  // Home base center + 4 token pad offsets
  const baseDefs = [
    { owner: 0, col: 2.5, row: 11.5, color: PLAYER_COLORS[0] }, // Green (BL)
    { owner: 1, col: 2.5, row: 2.5,  color: PLAYER_COLORS[1] }, // Red (TL)
    { owner: 2, col: 11.5, row: 2.5, color: PLAYER_COLORS[3] }, // Yellow (TR)
    { owner: 3, col: 11.5, row: 11.5,color: PLAYER_COLORS[2] }  // Blue (BR)
  ];

  const slotOffsets = [
    [-1.15, -1.15], [1.15, -1.15],
    [-1.15,  1.15], [1.15,  1.15]
  ];

  const bases = baseDefs.map((b, idx) => {
    const c = gridToWorld(b.col, b.row);
    const padSize = S * 5.65;
    const laneAngle = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][idx];
    return {
      seat: idx,
      x: c.x,
      z: c.z,
      size: padSize,
      angle: 0,
      facingAngle: laneAngle,
      color: b.color,
      slots: slotOffsets.map(([ox, oz]) => ({
        x: c.x + ox * S,
        z: c.z + oz * S
      }))
    };
  });

  // Goal triangle vertices & token parked slots inside Center Goal
  const goalRadius = S * 1.48;
  const goalSlots = [];
  for (let s = 0; s < 4; s++) {
    const angle = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][s];
    const slots = [];
    for (let t = 0; t < 4; t++) {
      const spread = (t - 1.5) * 0.34;
      const dist = 0.78 + (t % 2) * 0.22;
      slots.push({
        x: Math.cos(angle) * dist - Math.sin(angle) * spread,
        z: Math.sin(angle) * dist + Math.cos(angle) * spread
      });
    }
    goalSlots.push(slots);
  }

  // Active seat mapping (for 2-Player mode use diagonal opposite seats: 0 Green & 2 Yellow? Or 0 Green & 2 Red!)
  const activePlayers = activeCount === 2
    ? [
        { seat: 0, color: PLAYER_COLORS[0], name: 'P1 Emerald' },
        { seat: 2, color: PLAYER_COLORS[1], name: 'P2 Crimson' }
      ]
    : [
        { seat: 0, color: PLAYER_COLORS[0], name: 'P1 Emerald' },
        { seat: 1, color: PLAYER_COLORS[1], name: 'P2 Crimson' },
        { seat: 2, color: PLAYER_COLORS[3], name: 'P3 Amber'   },
        { seat: 3, color: PLAYER_COLORS[2], name: 'P4 Cobalt'  }
      ];

  const homeLanes = homeLaneCoords.map((lane, seat) =>
    lane.map(([col, row], i) => {
      const p = gridToWorld(col, row);
      return { seat, index: i, x: p.x, z: p.z, w: S * 0.94, d: S * 0.94, angle: 0 };
    })
  );

  // Align base color to active player color when 2-player uses Crimson on seat 2
  activePlayers.forEach(ap => {
    bases[ap.seat].color = ap.color;
  });

  // Steps on outer track before entering home lane:
  // Start is index 0 -> enters home lane after traveling 50 steps (landing at index 50 = (7, 14) tip!)
  // So trackStepsToHome = 50 (0..50 = 51 outer tiles, then home lane 0..4, then 55 = GOAL!)
  const trackStepsToHome = trackLen - 2; // 50

  return {
    type: 'square',
    sides: 4,
    tileSize: S,
    boardRadius: S * 8.15,
    goalRadius,
    trackLen,
    trackStepsToHome, // Outer steps 0..50; home lane 51..55; goal = 56
    homeLaneLen: 5,
    goalStep: trackStepsToHome + 1 + 5, // 56
    trackTiles,
    homeLanes,
    bases,
    goalSlots,
    startIndices,
    safeIndices,
    activePlayers,
    seatOrder: [0, 1, 2, 3],
    // Helper: board world position for a token state
    getSeatColor(seat) {
      const ap = activePlayers.find(p => p.seat === seat);
      return ap ? ap.color : bases[seat].color;
    }
  };
}

// =========================================================================
// 2. TRUE REGULAR N-ARM RADIAL BOARD (5-Player Pentagon & 6-Player Hexagon)
// =========================================================================
function buildRadialBoard(N) {
  // Seamless vertex-to-vertex radial arms around a central regular N-gon goal!
  const tileW = N === 5 ? 0.80 : 0.72; // width across arm (3 columns)
  const tileL = N === 5 ? 0.82 : 0.76; // length along arm (5 steps radial)
  const armHalfW = (3 * tileW) / 2;
  // Exact regular N-gon apothem so adjacent arms meet with ZERO gaps at center!
  const innerR = armHalfW / Math.tan(Math.PI / N);
  const armSteps = 5; // 5 radial rows per arm -> total arm length = 5 * tileL
  const outerTipR = innerR + armSteps * tileL;

  // Base angle starts at bottom (+PI/2) so P1 Emerald sits naturally at the bottom toward the player!
  const baseAngleOffset = Math.PI / 2;

  // Build N arms ordered CLOCKWISE (increasing angle in XZ where +Z is down/front)
  const trackTiles = [];
  const startIndices = [];
  const safeIndices = new Set();
  const homeLanes = [];
  const bases = [];
  const goalSlots = [];

  const tilesPerSector = armSteps * 2 + 1; // 5 (in->out left) + 1 (tip center) + 5 (out->in right) = 11 -> wait: 11 per sector!
  // Check exact clockwise continuity around arm k:
  //   Arm direction u = (cos θ, sin θ) (from center OUTWARD).
  //   Clockwise tangent t = (-sin θ, cos θ).
  //   Entering arm k from previous arm (k-1) on arm k's CCW side = -t!
  //   WAIT: let's double check screen coordinates!
  //     At θ = +π/2 (South, +z): u = (0, +1).
  //     West (-x) is clockwise from South! Let's check t = (-sin(π/2), cos(π/2)) = (-1, 0) = West! YES!
  //     East (+x) is counter-clockwise from South = -t = (+1, 0)!
  //   So traveling CLOCKWISE around the entire board:
  //     1) On arm k, go OUTWARD along the EAST/CCW edge (-t, lane = -1): rows 0, 1, 2, 3, 4
  //     2) Wait: is West clockwise from South? YES! So moving West (from arm East edge to arm West edge) is CLOCKWISE!
  //     Let's verify visually:
  //       Bottom arm: enter from East (SE corner valley), walk OUTWARD (South), turn RIGHT (West) at tip center (lane=0), walk INWARD (North) along West edge (+t, lane=+1) toward SW valley -> enters SW arm!
  //     WAIT: walking South on East edge, then West on tip, then North on West edge goes **CLOCKWISE** around the ENTIRE board perimeter!!
  //     Verify next step: SW arm (θ = +π/2 + 2π/N). Its CCW edge is the South edge (adjacent to Bottom arm's West edge!).
  //     YES!! SE → Bottom-East-out → Bottom-Tip-West → Bottom-West-in → SW-South-out → ... PERFECT 100% CONTINUOUS CLOCKWISE LOOP!

  const toXZ = (angle, r, lateral) => {
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const tx = -Math.sin(angle), tz = Math.cos(angle);
    return {
      x: ux * r + tx * lateral,
      z: uz * r + tz * lateral
    };
  };

  for (let k = 0; k < N; k++) {
    const theta = baseAngleOffset + (k * 2 * Math.PI) / N;
    const armStartIdx = trackTiles.length;

    // 1. Outgoing CCW lane (lane = -1, lateral = -tileW): row 0..4 (moving away from center)
    for (let r = 0; r < armSteps; r++) {
      const dist = innerR + (r + 0.5) * tileL;
      const p = toXZ(theta, dist, -tileW);
      const idx = trackTiles.length;
      trackTiles.push({
        index: idx,
        x: p.x,
        z: p.z,
        angle: -theta, // orient box along arm radial direction
        w: tileL * 0.92,
        d: tileW * 0.92,
        isSafe: false,
        isStart: false,
        startOwner: null,
        arm: k
      });
    }

    // 2. Tip Center tile (lane = 0, lateral = 0, row = armSteps - 1? Wait: make a protruding 6th tip cap!)
    // Actually putting lane=0 at r = armSteps + 0.5? Wait — better: make each lane have 4 rows?
    // Or put a clean tip row at `r = armSteps - 0.5` with `armSteps = 5` means lane=0 sits at `innerR + 5.5*tileL`!
    // Wait: let's check visual neatness: if the tip tile sits at `r = 5.5 * tileL` and home lane uses `r = 0..4`, then ALL 3 columns line up cleanly with the tip center capping the home lane like a real arrow!
    // Let's keep outer loop rows = 0..4 (5 steps) + tip center row 5 (1 step) + return rows 4..0 (5 steps) = 11 tiles, OR add corner outer tip rows so arm tip is flat 3-wide!
    // FLAT 3-WIDE ARM TIP (classic crisp Ludo arm shape!):
    //   Outgoing column has rows 0..4 (5 tiles), tip-center is row 4? No — outgoing rows 0..5 (6 tiles? too long).
    //   With outgoing rows 0..4 (5 tiles), add 1 center tip tile at `r = 4.5*tileL`... actually placing rows 0..5? Let's place rows `0,1,2,3,4,5` = 6 rows!
    //   WAIT: Row 5 middle (lateral=0) is between (row5, -tileW) and (row5, +tileW) — making a PERFECT FLAT 3×6 ARM just like classic Ludo!
    //   And then `startIndices` is on row 4 of the incoming lane (`+tileW`), OR row 1 of outgoing lane (`-tileW`)!
    //   Let's check tile dimensions so the board fits comfortably:
    //   6 * tileL + innerR: if tileW = 0.72, tileL = 0.68, innerR(5) = 1.49 -> outerR = 1.49 + 4.08 = 5.57 (EXACTLY similar to 4P board radius ~7.0!).
    //   Let's make the last pushed tile actually be row 5 on outgoing (`lane = -1`), then tip middle (`lane = 0`), then rows 5..0 on incoming (`lane = +1`). Let's rewrite the inner push cleanly right below!
    trackTiles.length = armStartIdx; // Reset and push crisp flat 3×5 arm (rows 0..4) + center arrow tip!

    const outRows = armSteps; // 5 rows: 0,1,2,3,4
    // Outgoing CCW edge (away from center, rows 0..4)
    for (let r = 0; r < outRows; r++) {
      const dist = innerR + (r + 0.5) * tileL;
      const p = toXZ(theta, dist, -tileW);
      trackTiles.push({
        index: trackTiles.length, x: p.x, z: p.z, angle: -theta,
        w: tileL * 0.92, d: tileW * 0.92, isSafe: false, isStart: false, startOwner: null, arm: k
      });
    }
    // Flat tip center tile (aligned right on top of row 4? No: slightly outside row 4 = row 5 center cap!)
    // Actually let's check: putting the tip tile at r = 4.5 (outer center) forms a flat pentagonal crown cleanly!
    const tipP = toXZ(theta, innerR + (outRows - 0.5) * tileL, 0);
    // Home lane has 4 steps (r = 3, 2, 1, 0) OR tip is row 5 (r = 5.5) and home lane is 5 steps (r = 4, 3, 2, 1, 0)!
    // YES!! Putting tip at r = 5.5 is super clean and gives a 5-tile home lane!
    const tipOuterP = toXZ(theta, innerR + (outRows + 0.5) * tileL, 0);
    const tipIdx = trackTiles.length;
    trackTiles.push({
      index: tipIdx, x: tipOuterP.x, z: tipOuterP.z, angle: -theta,
      w: tileL * 0.92, d: tileW * 0.92, isSafe: false, isStart: false, startOwner: null, arm: k, isTip: true
    });
    // Wait: make the tip tile corners join nicely to the two side columns by setting its tip corners too, or using 5 rows + 1 tip row of 3 = flat 3×6!
    // Even cleaner: use 5 rows for side columns + 1 outer tip row of 3? No, just use rows 0..4 (5 steps) for home lane, and tip tile bridges (4, -1) and (4, +1) seamlessly as an extra wedge cap!
    // And place `startOwner` cleanly on incoming lane (`+tileW`) row 3 (2nd from outer end, just like classic Ludo)!

    // Incoming CW edge (toward center, rows 4..0)
    for (let r = outRows - 1; r >= 0; r--) {
      const dist = innerR + (r + 0.5) * tileL;
      const p = toXZ(theta, dist, +tileW);
      const isStartTile = (r === outRows - 2); // 2nd tile from outer tip on CW edge!
      const isSafeStar = isStartTile;
      const idx = trackTiles.length;
      if (isStartTile) startIndices.push(idx);
      if (isSafeStar) safeIndices.add(idx);
      trackTiles.push({
        index: idx, x: p.x, z: p.z, angle: -theta,
        w: tileL * 0.92, d: tileW * 0.92,
        isSafe: isSafeStar,
        isStart: isStartTile,
        startOwner: isStartTile ? k : null,
        arm: k
      });
    }

    // Home Lane for player k (5 colored tiles walking INWARD from row 4 -> row 0 straight into Center Goal!)
    const lane = [];
    for (let r = outRows - 1; r >= 0; r--) {
      const dist = innerR + (r + 0.5) * tileL;
      const p = toXZ(theta, dist, 0);
      lane.push({
        seat: k,
        index: outRows - 1 - r,
        x: p.x,
        z: p.z,
        w: tileL * 0.92,
        d: tileW * 0.92,
        angle: -theta
      });
    }
    homeLanes.push(lane);

    // Home Base sits neatly inside the V-valley between arm k (theta) and arm k+1 (theta + 2π/N)!
    // Its center bisects the two arms at `thetaBase = theta + π/N`, at radius `baseR`.
    const thetaBase = theta + Math.PI / N;
    const baseR = innerR + (N === 5 ? 3.95 : 4.25) * tileL;
    const bc = toXZ(thetaBase, baseR, 0);
    // Align 4 token pads in a neat diamond/square facing outward
    const slotR = N === 5 ? 0.68 : 0.58;
    const slots = [0, 1, 2, 3].map(si => {
      const a = thetaBase + (si * Math.PI) / 2 + Math.PI / 4;
      return { x: bc.x + Math.cos(a) * slotR, z: bc.z + Math.sin(a) * slotR };
    });

    bases.push({
      seat: k,
      x: bc.x,
      z: bc.z,
      size: N === 5 ? 2.55 : 2.15,
      angle: -(thetaBase + Math.PI / 2),
      facingAngle: thetaBase + Math.PI, // face toward center
      color: PLAYER_COLORS[k],
      slots
    });

    // Goal slots inside the central regular N-gon goal
    const gSlots = [];
    for (let t = 0; t < 4; t++) {
      const spread = (t - 1.5) * (N === 5 ? 0.25 : 0.20);
      const gr = innerR * 0.52 + (t % 2) * 0.16;
      const gp = toXZ(theta, gr, spread);
      gSlots.push({ x: gp.x, z: gp.z });
    }
    goalSlots.push(gSlots);
  }

  // Wait: Mark the tip center tile as safe too? No — user specifically asked for "5 golden star Safe Zones" on 5-Player!
  // We ALREADY marked the 5 Start tiles as golden Safe Stars (1 per arm = 5 exact golden star Safe Zones for 5-Player, 6 for 6-Player)!
  // Let's also check trackLen & home entry math:
  // Each player starts at `startIndices[k]`.
  // Wait: Where should player `k` turn into their OWN colored home lane?
  // Look at the loop order for arm `k`:
  //   - `armStartIdx + 0..4` = outgoing CCW edge (`-tileW`, heading outward)
  //   - `armStartIdx + 5` = tip center (`0`, heading from `-tileW` to `+tileW`)
  //   - `armStartIdx + 6..10` = incoming CW edge (`+tileW`, heading inward) -> START is index `armStartIdx + 7`!
  // When player `k` wraps ALL the way around the loop clockwise, they pass arm `k`'s outgoing CCW edge (`armStartIdx + 0..4`) and arrive at the **tip center tile (`armStartIdx + 5`)** right in front of their home lane!
  // Distance from `startIndices[k]` (`armStartIdx + 7`) to `armStartIdx + 5` going clockwise:
  //   `(armStartIdx + 5 - (armStartIdx + 7) + trackLen) % trackLen = trackLen - 2`!!
  // EXACTLY `trackLen - 2` steps for EVERY SINGLE PLAYER (53 outer steps for 5P, 64 outer steps for 6P)!!
  // Zero off-by-one errors! Mathematically symmetric!

  const trackLen = trackTiles.length;
  const trackStepsToHome = trackLen - 2;

  const activePlayers = Array.from({ length: N }, (_, k) => ({
    seat: k,
    color: PLAYER_COLORS[k],
    name: `P${k + 1} ${PLAYER_COLORS[k].name}`
  }));

  return {
    type: N === 5 ? 'pentagon' : 'hexagon',
    sides: N,
    tileSize: tileW,
    tileLen: tileL,
    innerR,
    outerTipR,
    baseAngleOffset,
    boardRadius: outerTipR + 1.35,
    goalRadius: innerR * 1.02,
    trackLen,
    trackStepsToHome,
    homeLaneLen: armSteps,
    goalStep: trackStepsToHome + 1 + armSteps,
    trackTiles,
    homeLanes,
    bases,
    goalSlots,
    startIndices,
    safeIndices,
    activePlayers,
    seatOrder: Array.from({ length: N }, (_, k) => k),
    getSeatColor(seat) {
      return PLAYER_COLORS[seat];
    }
  };
}

/**
 * Helper to resolve world XZ for any token given its progress step:
 *  step === -1  -> inside Home Base pad slot `tokenIdx`
 *  0 <= step <= trackStepsToHome -> on shared outer clockwise track
 *  trackStepsToHome < step < goalStep -> on player's private colored home lane
 *  step === goalStep -> parked inside Center Goal!
 */
export function getTokenWorldPos(geom, seat, tokenIdx, step) {
  if (step === -1) {
    return { ...geom.bases[seat].slots[tokenIdx], zone: 'base' };
  }
  if (step >= geom.goalStep) {
    return { ...geom.goalSlots[seat][tokenIdx], zone: 'goal' };
  }
  if (step > geom.trackStepsToHome) {
    const laneIdx = step - (geom.trackStepsToHome + 1);
    const tile = geom.homeLanes[seat][Math.min(laneIdx, geom.homeLaneLen - 1)];
    return { x: tile.x, z: tile.z, zone: 'homeLane', laneIdx };
  }
  const trackIdx = (geom.startIndices[seat] + step) % geom.trackLen;
  const tile = geom.trackTiles[trackIdx];
  return { x: tile.x, z: tile.z, zone: 'track', trackIdx };
}

export function getTrackIndexForStep(geom, seat, step) {
  if (step < 0 || step > geom.trackStepsToHome) return -1;
  return (geom.startIndices[seat] + step) % geom.trackLen;
}
