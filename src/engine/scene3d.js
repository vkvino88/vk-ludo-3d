// VK Ludo — Commercial-Grade Three.js 3D WebGL Renderer (60 FPS, 100% Offline)
// Uses user's extracted watermark-free 3D Tokens, Victory Guardians & Starting Base artworks
// mounted onto real-time 3D extruded geometry, pedestals, dioramas & dual 3D dice (D6 + D20).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BASES, GUARDIANS, TOKENS } from '../data/catalog.js';
import { getTokenWorldPos } from './boardGeometry.js';

export class LudoScene3D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks; // { onTokenClick(seat, tokenIdx), onTileClick(trackIdx), onStepLabel(x, y, text, color) }
    this.geom = null;
    this.equipped = { tokenId: 'classic_royal', guardianId: 'vedha', baseId: 'royal_emerald' };
    this.tokens = new Map(); // key `${seat}_${idx}` -> token3D object
    this.baseMeshes = [];
    this.homeLockDomes = new Map(); // seat -> mesh
    this.tempSafeStars = new Map(); // trackIdx -> mesh
    this.tileMeshes = new Map(); // trackIdx -> mesh
    this.fxList = []; // active ephemeral 3D FX animations
    this.animations = []; // active token hop/capture animations
    this.selectableTokens = new Set();
    this.selectableTiles = new Set();
    this.selectableBaseSeats = new Set();
    this.clock = new THREE.Clock();
    this.time = 0;

    // Camera orbit state
    this.camTarget = new THREE.Vector3(0, 0, 0.2);
    this.spherical = { radius: 19.5, theta: 0, phi: 0.68 };
    this.targetSpherical = { radius: 19.5, theta: 0, phi: 0.68 };
    this.isDragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };

    // Asset texture cache
    this.texLoader = new THREE.TextureLoader();
    this.tokenTextures = new Map();
    this.guardianTextures = new Map();
    this.baseTextures = new Map();

    // Dual 3D Dice
    this.diceGroup = null;
    this.d6Mesh = null;
    this.d20Mesh = null;
    this.d6State = { rolling: false, t: 0, dur: 0.9, targetQuat: new THREE.Quaternion(), homePos: new THREE.Vector3(-2.1, 0.9, 6.2), activePos: new THREE.Vector3(0, 2.8, 0.4), glowRing: null, onDone: null };
    this.d20State = { rolling: false, t: 0, dur: 1.55, targetQuat: new THREE.Quaternion(), homePos: new THREE.Vector3(2.1, 1.0, 6.2), activePos: new THREE.Vector3(0, 3.2, 0.2), visible: false, onDone: null };
    this.d6FaceQuats = this.buildD6FaceQuats();

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this.initRenderer();
    this.initLights();
    this.initEnvironment();
    this.initDice();
    this.bindEvents();
    this.animate();
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0d0b);
    this.scene.fog = new THREE.FogExp2(0x0a0d0b, 0.0075);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 180);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);
    this.tokensGroup = new THREE.Group();
    this.scene.add(this.tokensGroup);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.diceGroup = new THREE.Group();
    this.scene.add(this.diceGroup);

    this.updateCameraPosition(true);
  }

  initLights() {
    const hemi = new THREE.HemisphereLight(0xd1fae5, 0x0a0f0c, 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff8e7, 1.9);
    key.position.set(10, 22, 12);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 55;
    const s = 12;
    key.shadow.camera.left = -s;
    key.shadow.camera.right = s;
    key.shadow.camera.top = s;
    key.shadow.camera.bottom = -s;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    // Emerald rim light
    const rim = new THREE.DirectionalLight(0x10b981, 0.95);
    rim.position.set(-14, 9, -12);
    this.scene.add(rim);

    // Warm gold fill from right
    const fill = new THREE.DirectionalLight(0xf59e0b, 0.55);
    fill.position.set(12, 8, -10);
    this.scene.add(fill);

    // Center Goal emerald beacon
    this.centerLight = new THREE.PointLight(0x10b981, 2.2, 12);
    this.centerLight.position.set(0, 1.6, 0);
    this.scene.add(this.centerLight);
  }

  initEnvironment() {
    // Matte obsidian studio floor with subtle radial emerald glow
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
    g.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
    g.addColorStop(0.45, 'rgba(10, 32, 24, 0.18)');
    g.addColorStop(1, 'rgba(10, 13, 11, 0)');
    ctx.fillStyle = '#0A0D0B';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(canvas);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(38, 64),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.12 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.68;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle floating emerald dust motes around the 3D arena
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 14;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.random() * 6 - 0.3;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0x34d399, size: 0.10, transparent: true, opacity: 0.45 });
    this.motes = new THREE.Points(pGeo, pMat);
    this.scene.add(this.motes);
  }

  // =========================================================================
  // TRUE 3D DUAL DICE (MATTE IVORY D6 + EMERALD CRYSTAL D20 ICOSAHEDRON)
  // =========================================================================
  buildD6FaceQuats() {
    // Three.js BoxGeometry material indices: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    // Map: +Y = 1, -Y = 6, +Z = 2, -Z = 5, +X = 3, -X = 4 (standard opposite pairs sum to 7!)
    const q = (ex, ey, ez) => new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez));
    return {
      1: q(0, 0, 0),                   // +Y up
      6: q(Math.PI, 0, 0),             // -Y up
      2: q(-Math.PI / 2, 0, 0),        // +Z up
      5: q(Math.PI / 2, 0, 0),         // -Z up
      3: q(0, 0, Math.PI / 2),         // +X up
      4: q(0, 0, -Math.PI / 2)         // -X up
    };
  }

  makeD6PipTexture(value, isSpecialOne = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    // Matte ivory resin finish with subtle organic marbling
    ctx.fillStyle = '#EAE4D5';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = `rgba(180, 165, 140, ${0.10 + Math.random() * 0.08})`;
      ctx.lineWidth = 2 + Math.random() * 6;
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.bezierCurveTo(Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256, Math.random() * 256);
      ctx.stroke();
    }
    // Bevel border shade
    const edge = ctx.createRadialGradient(128, 128, 70, 128, 128, 165);
    edge.addColorStop(0, 'rgba(255,255,255,0.16)');
    edge.addColorStop(1, 'rgba(90,78,60,0.22)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 256, 256);

    const pipPos = {
      1: [[128, 128]],
      2: [[68, 68], [188, 188]],
      3: [[68, 68], [128, 128], [188, 188]],
      4: [[68, 68], [188, 68], [68, 188], [188, 188]],
      5: [[68, 68], [188, 68], [128, 128], [68, 188], [188, 188]],
      6: [[68, 62], [188, 62], [68, 128], [188, 128], [68, 194], [188, 194]]
    }[value];

    pipPos.forEach(([px, py]) => {
      // Recessed bevel rim
      ctx.beginPath();
      ctx.arc(px, py, 26, 0, Math.PI * 2);
      ctx.fillStyle = isSpecialOne ? 'rgba(16,185,129,0.5)' : 'rgba(60,52,40,0.25)';
      ctx.fill();
      // Deep pip pit
      const g = ctx.createRadialGradient(px - 4, py - 4, 3, px, py, 22);
      if (isSpecialOne) {
        g.addColorStop(0, '#34D399');
        g.addColorStop(0.55, '#059669');
        g.addColorStop(1, '#064E3B');
      } else {
        g.addColorStop(0, '#1C1917');
        g.addColorStop(0.7, '#292524');
        g.addColorStop(1, '#44403C');
      }
      ctx.beginPath();
      ctx.arc(px, py, 21, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  initDice() {
    // 1. Matte Ivory D6 Standard Die
    const mats = [
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(3), roughness: 0.32, metalness: 0.05 }), // +X
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(4), roughness: 0.32, metalness: 0.05 }), // -X
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(1, true), roughness: 0.28, metalness: 0.08 }), // +Y (emerald 1!)
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(6), roughness: 0.32, metalness: 0.05 }), // -Y
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(2), roughness: 0.32, metalness: 0.05 }), // +Z
      new THREE.MeshStandardMaterial({ map: this.makeD6PipTexture(5), roughness: 0.32, metalness: 0.05 })  // -Z
    ];
    const d6Geo = new RoundedBoxGeometry(1.08, 1.08, 1.08, 4, 0.16);
    this.d6Mesh = new THREE.Mesh(d6Geo, mats);
    this.d6Mesh.castShadow = true;
    this.d6Mesh.visible = false;
    this.diceGroup.add(this.d6Mesh);

    // Emerald glow ring beneath D6 when rolling a 1
    this.d6Ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.15, 32),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    this.d6Ring.rotation.x = -Math.PI / 2;
    this.diceGroup.add(this.d6Ring);

    // 2. Translucent Emerald Crystal D20 Icosahedron with gold frame & gold numerals (1..20)
    const d20Container = new THREE.Group();
    const rawGeo = new THREE.IcosahedronGeometry(0.92, 0);
    // Compute clean planar UV per triangle face so we can draw gold numerals 1..20 onto a 5×4 atlas!
    const nonIdx = rawGeo.toNonIndexed();
    const uvArr = new Float32Array((nonIdx.attributes.position.count) * 2);
    const atlas = document.createElement('canvas');
    atlas.width = 1024;
    atlas.height = 1024;
    const actx = atlas.getContext('2d');
    const cols = 5, rows = 4;
    const cw = 1024 / cols, ch = 1024 / rows;

    for (let f = 0; f < 20; f++) {
      const col = f % cols;
      const row = Math.floor(f / cols);
      const x0 = col * cw, y0 = row * ch;
      // Rich emerald crystal facet gradient
      const fg = actx.createRadialGradient(x0 + cw * 0.5, y0 + ch * 0.55, 8, x0 + cw * 0.5, y0 + ch * 0.5, cw * 0.65);
      fg.addColorStop(0, '#34D399');
      fg.addColorStop(0.5, '#059669');
      fg.addColorStop(1, '#022C22');
      actx.fillStyle = fg;
      actx.fillRect(x0, y0, cw, ch);
      // Gold triangle numeral
      actx.save();
      actx.translate(x0 + cw / 2, y0 + ch * 0.62);
      actx.font = 'bold 84px system-ui, -apple-system, sans-serif';
      actx.textAlign = 'center';
      actx.textBaseline = 'middle';
      actx.lineWidth = 5;
      actx.strokeStyle = '#78350F';
      actx.strokeText(String(f + 1), 0, 0);
      actx.fillStyle = '#FCD34D';
      actx.fillText(String(f + 1), 0, 0);
      actx.restore();

      // Map triangle vertices into UV cell (centered upright equilateral triangle)
      const uMin = (x0 + cw * 0.08) / 1024;
      const uMax = (x0 + cw * 0.92) / 1024;
      const uMid = (x0 + cw * 0.50) / 1024;
      const vBot = 1 - (y0 + ch * 0.88) / 1024;
      const vTop = 1 - (y0 + ch * 0.14) / 1024;
      const baseV = f * 3;
      uvArr[(baseV + 0) * 2] = uMin; uvArr[(baseV + 0) * 2 + 1] = vBot;
      uvArr[(baseV + 1) * 2] = uMax; uvArr[(baseV + 1) * 2 + 1] = vBot;
      uvArr[(baseV + 2) * 2] = uMid; uvArr[(baseV + 2) * 2 + 1] = vTop;
    }
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    nonIdx.computeVertexNormals();
    const d20Tex = new THREE.CanvasTexture(atlas);
    d20Tex.colorSpace = THREE.SRGBColorSpace;

    const d20Mat = new THREE.MeshPhysicalMaterial({
      map: d20Tex,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0x064e3b),
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.95
    });
    const d20Body = new THREE.Mesh(nonIdx, d20Mat);
    d20Body.castShadow = true;
    d20Container.add(d20Body);

    // Metallic gold wireframe edges
    const edges = new THREE.EdgesGeometry(rawGeo);
    const wire = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xfbbf24, linewidth: 2 }));
    wire.scale.setScalar(1.012);
    d20Container.add(wire);

    // Subtle inner emerald core light
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 })
    );
    d20Container.add(core);

    // Compute exact face normal rotations so rolling N points face N directly toward camera!
    this.d20FaceQuats = {};
    const posAttr = nonIdx.attributes.position;
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const targetDir = new THREE.Vector3(0, 0.72, 0.69).normalize(); // toward isometric camera
    for (let f = 0; f < 20; f++) {
      vA.fromBufferAttribute(posAttr, f * 3);
      vB.fromBufferAttribute(posAttr, f * 3 + 1);
      vC.fromBufferAttribute(posAttr, f * 3 + 2);
      const n = new THREE.Vector3().add(vA).add(vB).add(vC).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(n, targetDir);
      this.d20FaceQuats[f + 1] = q;
    }

    this.d20Mesh = d20Container;
    this.d20Mesh.visible = false;
    this.diceGroup.add(this.d20Mesh);
  }

  rollD6(value, onDone) {
    this.d6Mesh.visible = true;
    this.d6State.rolling = true;
    this.d6State.t = 0;
    this.d6State.dur = 0.65;
    this.d6State.value = value;
    this.d6State.targetQuat.copy(this.d6FaceQuats[value] || this.d6FaceQuats[1]);
    this.d6State.onDone = onDone;
  }

  rollD20(value, onDone) {
    this.d20Mesh.visible = true;
    this.d20State.rolling = true;
    this.d20State.t = 0;
    this.d20State.dur = 1.65;
    this.d20State.value = value;
    this.d20State.targetQuat.copy(this.d20FaceQuats[value] || this.d20FaceQuats[20]);
    this.d20State.onDone = onDone;
  }

  hideDice() {
    this.d6Mesh.visible = false;
    this.d20Mesh.visible = false;
    this.d6Ring.material.opacity = 0;
  }

  cancelPending() {
    this.d6State.rolling = false;
    this.d6State.onDone = null;
    this.d20State.rolling = false;
    this.d20State.onDone = null;
    this.animations.forEach(a => {
      if (a.obj) {
        a.obj.animating = false;
        if (a.obj.sprite) a.obj.sprite.material.rotation = 0;
      }
    });
    this.animations.length = 0;
    this.hideDice();
    this.setSelectionHighlights([], []);
  }

  // =========================================================================
  // ASSET TEXTURE LOADERS (USER'S EXTRACTED WATERMARK-FREE IMAGES)
  // =========================================================================
  loadTex(map, id, url, isSRGB = true) {
    if (map.has(id)) return map.get(id);
    const tex = this.texLoader.load(url);
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    map.set(id, tex);
    return tex;
  }

  setEquipped(equipped) {
    const prevBase = this.equipped.baseId;
    const prevGuardian = this.equipped.guardianId;
    const prevToken = this.equipped.tokenId;
    this.equipped = { ...equipped };

    if (this.geom && (prevBase !== equipped.baseId || prevGuardian !== equipped.guardianId)) {
      this.rebuildBoard(this.geom);
    }
    if (prevToken !== equipped.tokenId) {
      const tokenDef = TOKENS.find(t => t.id === equipped.tokenId) || TOKENS[0];
      const tex = this.loadTex(this.tokenTextures, tokenDef.id, tokenDef.img);
      this.tokens.forEach(tok => {
        tok.sprite.material.map = tex;
        tok.sprite.material.needsUpdate = true;
        const aspect = 1.0;
        tok.sprite.scale.set(tokenDef.height * aspect * 0.98, tokenDef.height, 1);
      });
    }
  }

  // =========================================================================
  // BUILD FULL 3D BOARD (SQUARE 2P/4P, PENTAGON 5P, HEXAGON 6P)
  // =========================================================================
  clearGroup(group) {
    while (group.children.length > 0) {
      const ch = group.children[0];
      group.remove(ch);
    }
  }

  makeTileTexture(colorHex = '#d5dad7', borderHex = '#0f241c', isStar = false, starColor = '#F59E0B', isArrow = false, arrowColor = '#10B981') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = borderHex;
    ctx.fillRect(0, 0, 128, 128);
    // Porcelain beveled inner tile
    const g = ctx.createLinearGradient(8, 8, 120, 120);
    g.addColorStop(0, '#ffffff44');
    g.addColorStop(0.5, '#00000000');
    g.addColorStop(1, '#00000044');
    ctx.fillStyle = colorHex;
    ctx.beginPath();
    ctx.roundRect(7, 7, 114, 114, 14);
    ctx.fill();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (isStar) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 42 : 19;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = starColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#78350F';
      ctx.stroke();
      ctx.restore();
    } else if (isArrow) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.fillStyle = arrowColor;
      ctx.beginPath();
      ctx.moveTo(0, -28); ctx.lineTo(24, 18); ctx.lineTo(0, 6); ctx.lineTo(-24, 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createStarMesh(radius = 0.24, color = 0xf59e0b) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius : radius * 0.44;
      const a = (i * Math.PI) / 5;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.2
    }));
    mesh.castShadow = true;
    return mesh;
  }

  rebuildBoard(geom) {
    this.geom = geom;
    this.clearGroup(this.boardGroup);
    this.tileMeshes.clear();
    this.homeLockDomes.clear();
    this.tempSafeStars.clear();
    this.baseMeshes = [];

    const baseTheme = BASES.find(b => b.id === this.equipped.baseId) || BASES[0];
    const guardianDef = GUARDIANS.find(g => g.id === this.equipped.guardianId) || GUARDIANS[0];

    // 1. Matte-black Obsidian Beveled Slab Platform
    if (geom.type === 'square') {
      const sz = geom.tileSize * 15.6;
      const slab = new THREE.Mesh(
        new RoundedBoxGeometry(sz, 0.56, sz, 3, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x0f1612, roughness: 0.35, metalness: 0.45 })
      );
      slab.position.y = -0.32;
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.boardGroup.add(slab);

      // Emerald glowing neon frame trim
      const rim = new THREE.Mesh(
        new RoundedBoxGeometry(sz + 0.16, 0.12, sz + 0.16, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.75, roughness: 0.2, metalness: 0.5 })
      );
      rim.position.y = -0.22;
      this.boardGroup.add(rim);

      // Outer gold trim bezel
      const goldTrim = new THREE.Mesh(
        new RoundedBoxGeometry(sz - 0.18, 0.08, sz - 0.18, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xd9a036, metalness: 0.85, roughness: 0.25 })
      );
      goldTrim.position.y = -0.04;
      this.boardGroup.add(goldTrim);
    } else {
      // True Regular Pentagon (5-sided) or Hexagon (6-sided) extruded matte obsidian slab!
      const shape = new THREE.Shape();
      const R = geom.boardRadius;
      // Orient polygon vertices so each arm sits flush on its flat outer edge (offset by π/N)
      for (let i = 0; i < geom.sides; i++) {
        const a = geom.baseAngleOffset + (i * 2 * Math.PI) / geom.sides + Math.PI / geom.sides;
        const px = Math.cos(a) * R;
        const py = -Math.sin(a) * R; // Shape XY rotates -PI/2 around X -> Y becomes -Z
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
      shape.closePath();

      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.52, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.16, bevelSegments: 3 });
      slabGeo.rotateX(-Math.PI / 2);
      const slab = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: 0x0f1612, roughness: 0.35, metalness: 0.45 }));
      slab.position.y = -0.58;
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.boardGroup.add(slab);

      // Glowing emerald neon perimeter border
      const rimGeo = new THREE.EdgesGeometry(slabGeo);
      const rim = new THREE.LineSegments(rimGeo, new THREE.LineBasicMaterial({ color: 0x10b981 }));
      rim.position.y = -0.57;
      this.boardGroup.add(rim);

      // Inner gold platform plate
      const innerShape = new THREE.Shape();
      const Ri = R * 0.96;
      for (let i = 0; i < geom.sides; i++) {
        const a = geom.baseAngleOffset + (i * 2 * Math.PI) / geom.sides + Math.PI / geom.sides;
        const px = Math.cos(a) * Ri;
        const py = -Math.sin(a) * Ri;
        if (i === 0) innerShape.moveTo(px, py);
        else innerShape.lineTo(px, py);
      }
      innerShape.closePath();
      const innerGeo = new THREE.ExtrudeGeometry(innerShape, { depth: 0.06, bevelEnabled: false });
      innerGeo.rotateX(-Math.PI / 2);
      const innerPlate = new THREE.Mesh(innerGeo, new THREE.MeshStandardMaterial({ color: 0x1a2c24, emissive: 0x061f16, emissiveIntensity: 0.35, roughness: 0.42, metalness: 0.36 }));
      innerPlate.position.y = -0.06;
      innerPlate.receiveShadow = true;
      this.boardGroup.add(innerPlate);
    }

    // 2. Shared Clockwise Outer Track Tiles
    const whiteTex = this.makeTileTexture('#d9e0dc', '#0d1914', false);
    const starTex = this.makeTileTexture('#2a3122', '#78350F', true, '#FBBF24');

    geom.trackTiles.forEach(tile => {
      let mat;
      if (tile.isStart && tile.startOwner !== null) {
        const col = geom.getSeatColor(tile.startOwner);
        mat = new THREE.MeshStandardMaterial({
          map: this.makeTileTexture(col.hex, col.dark, true, '#FDE68A'),
          roughness: 0.30,
          metalness: 0.22
        });
      } else if (tile.isSafe) {
        mat = new THREE.MeshStandardMaterial({ map: starTex, roughness: 0.28, metalness: 0.35 });
      } else {
        mat = new THREE.MeshStandardMaterial({ map: whiteTex, roughness: 0.38, metalness: 0.14 });
      }

      const geo = new RoundedBoxGeometry(tile.w, 0.12, tile.d, 2, 0.04);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(tile.x, 0.04, tile.z);
      mesh.rotation.y = tile.angle;
      mesh.receiveShadow = true;
      mesh.userData = { kind: 'tile', trackIdx: tile.index };
      this.boardGroup.add(mesh);
      this.tileMeshes.set(tile.index, mesh);

      // Subtle 3D golden star emblem on Safe Zones
      if (tile.isSafe) {
        const star = this.createStarMesh(0.21, 0xf59e0b);
        star.position.set(tile.x, 0.10, tile.z);
        star.rotation.y = tile.angle;
        this.boardGroup.add(star);
      }
    });

    // 3. Colored Home Lanes (leading to Center Goal)
    geom.homeLanes.forEach((lane, seat) => {
      const col = geom.getSeatColor(seat);
      const isSeatActive = geom.activePlayers.some(ap => ap.seat === seat);
      const laneTex = this.makeTileTexture(isSeatActive ? col.hex : '#27302c', isSeatActive ? col.dark : '#141a17', false);
      lane.forEach((tile) => {
        const mesh = new THREE.Mesh(
          new RoundedBoxGeometry(tile.w, 0.13, tile.d, 2, 0.04),
          new THREE.MeshStandardMaterial({
            map: laneTex,
            roughness: 0.28,
            metalness: 0.28,
            emissive: new THREE.Color(isSeatActive ? col.num : 0x000000),
            emissiveIntensity: isSeatActive ? 0.16 : 0
          })
        );
        mesh.position.set(tile.x, 0.045, tile.z);
        mesh.rotation.y = tile.angle;
        mesh.receiveShadow = true;
        this.boardGroup.add(mesh);
      });
    });

    // 4. Center Goal N-Way Portal + Equipped 3D Victory Guardian Hologram!
    this.buildCenterGoal(geom, guardianDef);

    // 5. Themed 3D Home Bases (User's extracted base artwork + 3D architectural accents!)
    geom.bases.forEach(base => {
      const isActive = geom.activePlayers.some(ap => ap.seat === base.seat);
      this.buildThemedBase(base, baseTheme, isActive);
    });

    // Frame board responsively for both desktop and mobile portrait (9:16)!
    this.setCameraPreset(this.cameraPreset || 'isometric');
    this.spherical.radius = this.targetSpherical.radius;
    this.spherical.phi = this.targetSpherical.phi;
    this.spherical.theta = this.targetSpherical.theta;
    this.updateCameraPosition(true);
  }

  buildCenterGoal(geom, guardianDef) {
    const r = geom.goalRadius;
    // Triangular colored wedges meeting seamlessly at (0, 0)
    const wedgeMat = (seat) => {
      const col = geom.getSeatColor(seat);
      const active = geom.activePlayers.some(ap => ap.seat === seat);
      return new THREE.MeshStandardMaterial({
        color: active ? col.num : 0x1e2924,
        emissive: active ? col.num : 0x000000,
        emissiveIntensity: active ? 0.28 : 0,
        roughness: 0.22,
        metalness: 0.45
      });
    };

    if (geom.type === 'square') {
      const corners = [
        [-r, r], [r, r],   // Bottom (Green 0)
        [-r, -r], [-r, r], // Left (Red 1)
        [r, -r], [-r, -r], // Top (Yellow 2)
        [r, r], [r, -r]    // Right (Blue 3)
      ];
      for (let s = 0; s < 4; s++) {
        const [x1, z1] = corners[s * 2];
        const [x2, z2] = corners[s * 2 + 1];
        const sh = new THREE.Shape();
        sh.moveTo(0, 0); sh.lineTo(x1, -z1); sh.lineTo(x2, -z2); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 });
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, wedgeMat(s));
        m.position.y = 0.02;
        this.boardGroup.add(m);
      }
    } else {
      for (let s = 0; s < geom.sides; s++) {
        const a1 = geom.baseAngleOffset + (s * 2 * Math.PI) / geom.sides - Math.PI / geom.sides;
        const a2 = geom.baseAngleOffset + (s * 2 * Math.PI) / geom.sides + Math.PI / geom.sides;
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.lineTo(Math.cos(a1) * r, -Math.sin(a1) * r);
        sh.lineTo(Math.cos(a2) * r, -Math.sin(a2) * r);
        sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 });
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, wedgeMat(s));
        m.position.y = 0.02;
        this.boardGroup.add(m);
      }
    }

    // Glowing emerald energy crystal ring at the very heart of Center Goal
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.055, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.7, metalness: 0.9, roughness: 0.15 })
    );
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.y = 0.18;
    this.boardGroup.add(coreRing);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshPhysicalMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9, roughness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.85 })
    );
    gem.position.y = 0.56;
    this.boardGroup.add(gem);
    this.centerGem = gem;

    // Floating holographic Victory Guardian circular golden medallion (user's extracted Guardian artwork!)
    const gTex = this.loadTex(this.guardianTextures, guardianDef.id, guardianDef.img);
    const holoGroup = new THREE.Group();
    holoGroup.position.set(0, 1.48, 0);

    // Circular gold coin/medallion bezel for true 3D tabletop polish (never looks like a flat sticker)
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.065, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.92, roughness: 0.16, emissive: 0x78350f, emissiveIntensity: 0.25 })
    );
    holoGroup.add(bezel);

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.74, 0.07, 48),
      new THREE.MeshStandardMaterial({ color: 0x091611, metalness: 0.55, roughness: 0.35 })
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.z = -0.02;
    holoGroup.add(backing);

    const discMat = new THREE.MeshBasicMaterial({ map: gTex, transparent: true, opacity: 0.96, side: THREE.FrontSide });
    const discFront = new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), discMat);
    discFront.position.z = 0.032;
    holoGroup.add(discFront);
    const discBack = new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), discMat);
    discBack.rotation.y = Math.PI;
    discBack.position.z = -0.06;
    holoGroup.add(discBack);

    this.boardGroup.add(holoGroup);
    this.centerHolo = holoGroup;
  }

  // Produce a crisp square cover-cropped base texture sharing ONE loaded Image per theme.id!
  makeSquareBaseFloorTexture(theme, playerHex, isActive) {
    const cacheKey = `${theme.id}_${playerHex}_${isActive ? '1' : '0'}`;
    if (this.baseTextures.has(cacheKey)) return this.baseTextures.get(cacheKey);
    if (!this.baseImgCache) this.baseImgCache = new Map();

    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isActive ? theme.floorTint : '#141a17';
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.baseTextures.set(cacheKey, tex);

    const paint = (img) => {
      const iw = img.naturalWidth, ih = img.naturalHeight;
      if (!iw || !ih) return;
      const cropS = Math.min(iw, ih * 0.62);
      const sx = (iw - cropS) / 2;
      const sy = Math.max(0, ih * 0.14);
      ctx.save();
      ctx.globalAlpha = isActive ? 0.90 : 0.30;
      ctx.drawImage(img, sx, sy, cropS, cropS, 0, 0, 512, 512);
      ctx.restore();

      const vig = ctx.createRadialGradient(256, 256, 130, 256, 256, 320);
      vig.addColorStop(0, 'rgba(0,0,0,0.05)');
      vig.addColorStop(1, isActive ? `${playerHex}99` : 'rgba(8,12,10,0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, 512, 512);

      ctx.strokeStyle = isActive ? '#F59E0Bbb' : 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 10;
      ctx.strokeRect(12, 12, 488, 488);
      tex.needsUpdate = true;
    };

    let entry = this.baseImgCache.get(theme.id);
    if (!entry) {
      const img = new Image();
      entry = { img, loaded: false, waiters: [] };
      img.onload = () => {
        entry.loaded = true;
        entry.waiters.forEach(fn => fn(img));
        entry.waiters.length = 0;
      };
      img.src = theme.img;
      this.baseImgCache.set(theme.id, entry);
    }
    if (entry.loaded) paint(entry.img);
    else entry.waiters.push(paint);
    return tex;
  }

  buildThemedBase(base, theme, isActive) {
    const group = new THREE.Group();
    group.position.set(base.x, 0, base.z);
    group.rotation.y = base.angle;

    const s = base.size;
    const pCol = base.color.num;

    // Base plinth deck
    const deck = new THREE.Mesh(
      new RoundedBoxGeometry(s, 0.22, s, 2, 0.14),
      new THREE.MeshStandardMaterial({
        color: isActive ? theme.wallColor : 0x202724,
        roughness: 0.42,
        metalness: 0.28
      })
    );
    deck.position.y = 0.02;
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    // Crisp un-stretched square cover-cropped artwork deck!
    const baseTex = this.makeSquareBaseFloorTexture(theme, base.color.hex, isActive);
    const floorMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      roughness: 0.36,
      metalness: 0.22
    });
    const innerPad = new THREE.Mesh(new RoundedBoxGeometry(s * 0.86, 0.08, s * 0.86, 2, 0.08), floorMat);
    innerPad.position.y = 0.12;
    innerPad.receiveShadow = true;
    group.add(innerPad);

    // Subtle glowing player-color rim trim
    const rim = new THREE.Mesh(
      new RoundedBoxGeometry(s * 0.92, 0.05, s * 0.92, 2, 0.06),
      new THREE.MeshStandardMaterial({
        color: pCol,
        emissive: pCol,
        emissiveIntensity: isActive ? 0.45 : 0.05,
        transparent: true,
        opacity: isActive ? 0.82 : 0.26
      })
    );
    rim.position.y = 0.085;
    group.add(rim);

    // Real 3D architectural corner props matched to equipped Base Theme!
    const cOff = s * 0.43;
    const propScale = this.geom.type === 'square' ? 1.0 : 0.72;
    const corners = [[-cOff, -cOff], [cOff, -cOff], [-cOff, cOff], [cOff, cOff]];
    corners.forEach(([cx, cz]) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(cx, 0.12, cz);
      pGrp.scale.setScalar(propScale);

      if (theme.archType === 'fortress') {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.21, 0.68, 12),
          new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.42, metalness: 0.25 })
        );
        tower.position.y = 0.34;
        tower.castShadow = true;
        pGrp.add(tower);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.23, 0.36, 12),
          new THREE.MeshStandardMaterial({ color: isActive ? pCol : 0x334155, metalness: 0.5, roughness: 0.24 })
        );
        cone.position.y = 0.84;
        pGrp.add(cone);
      } else if (theme.archType === 'temple') {
        const pil = new THREE.Mesh(
          new THREE.BoxGeometry(0.21, 0.74, 0.21),
          new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.65 })
        );
        pil.position.y = 0.37;
        pGrp.add(pil);
        const rune = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({ color: isActive ? pCol : 0x34d399 })
        );
        rune.position.y = 0.90;
        pGrp.add(rune);
      } else if (theme.archType === 'cyber') {
        const pylon = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.80, 0.16),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.2 })
        );
        pylon.position.y = 0.40;
        pGrp.add(pylon);
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.20, 0.46, 0.20),
          new THREE.MeshBasicMaterial({ color: isActive ? pCol : 0x06b6d4, transparent: true, opacity: 0.75 })
        );
        strip.position.y = 0.54;
        pGrp.add(strip);
      } else if (theme.archType === 'dragon') {
        const crystal = new THREE.Mesh(
          new THREE.ConeGeometry(0.17, 0.80, 6),
          new THREE.MeshPhysicalMaterial({ color: 0x10b981, emissive: isActive ? 0xf59e0b : 0x065f46, emissiveIntensity: 0.5, roughness: 0.12, clearcoat: 1 })
        );
        crystal.position.y = 0.40;
        crystal.rotation.z = (cx > 0 ? -0.16 : 0.16);
        pGrp.add(crystal);
      } else {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.15, 0.58, 8),
          new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.78 })
        );
        post.position.y = 0.29;
        pGrp.add(post);
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 })
        );
        orb.position.y = 0.66;
        pGrp.add(orb);
      }
      group.add(pGrp);
    });

    this.boardGroup.add(group);
    // 4 recessed glowing circular token pads inside the base (world space)
    const padRad = this.geom.type === 'square' ? 0.36 : 0.27;
    base.slots.forEach(sl => {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(padRad * 0.92, padRad * 1.04, 0.08, 24),
        new THREE.MeshStandardMaterial({
          color: 0x0b120e,
          emissive: pCol,
          emissiveIntensity: isActive ? 0.38 : 0.04,
          metalness: 0.72,
          roughness: 0.20
        })
      );
      pad.position.set(sl.x, 0.16, sl.z);
      pad.receiveShadow = true;
      this.boardGroup.add(pad);
    });

    // Home Lock 3D golden barrier dome (shown when Power #10 seals opponent base!)
    const lockDome = new THREE.Mesh(
      new THREE.SphereGeometry(s * 0.49, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.68 })
    );
    lockDome.position.set(base.x, 0.14, base.z);
    lockDome.visible = false;
    this.boardGroup.add(lockDome);
    this.homeLockDomes.set(base.seat, lockDome);
  }

  // =========================================================================
  // 3D TOKEN FIGURINES (USER'S 10 EXTRACTED 3D IMAGES + METALLIC PEDESTALS)
  // =========================================================================
  syncTokens(gameState) {
    if (!this.geom || !gameState) return;
    const tokenDef = TOKENS.find(t => t.id === this.equipped.tokenId) || TOKENS[0];
    const tex = this.loadTex(this.tokenTextures, tokenDef.id, tokenDef.img);

    const aliveKeys = new Set();
    gameState.players.forEach(pl => {
      pl.tokens.forEach((tok, idx) => {
        const key = `${pl.seat}_${idx}`;
        aliveKeys.add(key);
        let obj = this.tokens.get(key);
        if (!obj) {
          obj = this.createToken3D(pl.seat, idx, pl.color, tokenDef, tex);
          this.tokens.set(key, obj);
          this.tokensGroup.add(obj.root);
        }
        // Only snap directly when not currently animating
        if (!obj.animating) {
          const wp = getTokenWorldPos(this.geom, pl.seat, idx, tok.step);
          // Slight stacking offset if multiple tokens share the same tile
          const sameTilePeers = this.getPeersAt(gameState, wp, key);
          const ox = sameTilePeers.idx === -1 ? 0 : sameTilePeers.ox;
          const oz = sameTilePeers.idx === -1 ? 0 : sameTilePeers.oz;
          obj.root.position.set(wp.x + ox, wp.zone === 'base' ? 0.20 : 0.12, wp.z + oz);
          obj.baseY = obj.root.position.y;
          obj.step = tok.step;
        }
        // Update status FX overlays
        obj.shieldDome.visible = tok.shieldRounds > 0;
        obj.iceCube.visible = pl.frozenTurns > 0 && tok.step >= 0 && tok.step < this.geom.goalStep;
        obj.prankRing.visible = pl.prankTurns > 0 && tok.step >= 0;
        obj.sprite.material.opacity = tok.ghostRounds > 0 ? 0.52 : 1.0;
        obj.sprite.material.needsUpdate = true;
      });
    });

    // Cleanup old tokens when switching player count
    for (const [key, obj] of this.tokens.entries()) {
      if (!aliveKeys.has(key)) {
        this.tokensGroup.remove(obj.root);
        this.tokens.delete(key);
      }
    }

    // Sync Home Lock domes (#10)
    this.homeLockDomes.forEach((dome, seat) => {
      const pl = gameState.players.find(p => p.seat === seat);
      dome.visible = Boolean(pl && pl.homeLockRounds > 0);
    });

    // Sync Temporary Safe Zone stars (#14)
    const activeTemp = new Set(Object.keys(gameState.tempSafeZones || {}).map(Number));
    for (const [tIdx, mesh] of this.tempSafeStars.entries()) {
      if (!activeTemp.has(tIdx)) {
        this.fxGroup.remove(mesh);
        this.tempSafeStars.delete(tIdx);
      }
    }
    activeTemp.forEach(tIdx => {
      if (!this.tempSafeStars.has(tIdx)) {
        const tile = this.geom.trackTiles[tIdx];
        if (!tile) return;
        const star = this.createStarMesh(0.32, 0x10b981);
        star.position.set(tile.x, 0.15, tile.z);
        this.fxGroup.add(star);
        this.tempSafeStars.set(tIdx, star);
      }
    });
  }

  getPeersAt(gameState, wp, myKey) {
    const peers = [];
    gameState.players.forEach(pl => {
      pl.tokens.forEach((t, idx) => {
        const k = `${pl.seat}_${idx}`;
        const p = getTokenWorldPos(this.geom, pl.seat, idx, t.step);
        if (p.zone !== 'base' && Math.hypot(p.x - wp.x, p.z - wp.z) < 0.12) {
          peers.push(k);
        }
      });
    });
    if (peers.length <= 1) return { idx: -1, ox: 0, oz: 0 };
    const myIdx = peers.indexOf(myKey);
    const angle = (myIdx / peers.length) * Math.PI * 2;
    const rad = peers.length === 2 ? 0.18 : 0.22;
    return { idx: myIdx, ox: Math.cos(angle) * rad, oz: Math.sin(angle) * rad };
  }

  createToken3D(seat, tokenIdx, color, tokenDef, tex) {
    const root = new THREE.Group();
    root.userData = { kind: 'token', seat, tokenIdx };
    const isRadial = this.geom && this.geom.type !== 'square';
    const sc = isRadial ? 0.80 : 0.94;

    // 1. Sleek beveled 3D Metallic Pedestal tinted with Player Color
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * sc, 0.34 * sc, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: color.num, metalness: 0.72, roughness: 0.22 })
    );
    ped.position.y = 0.07;
    ped.castShadow = true;
    ped.receiveShadow = true;
    root.add(ped);

    // Gold trim ring around pedestal lip
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(0.30 * sc, 0.028 * sc, 12, 28),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.92, roughness: 0.18 })
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.125;
    root.add(lip);

    // 2. Player Selection / Aura Glow Ring on board
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.32 * sc, 0.45 * sc, 32),
      new THREE.MeshBasicMaterial({ color: color.num, side: THREE.DoubleSide, transparent: true, opacity: 0.38 })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.025;
    root.add(aura);

    // 3. User's High-Res Extracted 3D Figurine Artwork mounted as upright yaw-billboarded standee!
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, 0.04); // anchor feet neatly onto the 3D pedestal top!
    sprite.position.y = 0.12;
    sprite.scale.set(tokenDef.height * 0.92 * sc, tokenDef.height * 0.94 * sc, 1);
    root.add(sprite);

    // Invisible click hit cylinder for effortless mobile tapping
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.4, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.7;
    hit.userData = { kind: 'token', seat, tokenIdx };
    root.add(hit);

    // 4. Personal Shield (#11) — 3D Hexagonal Geodesic Emerald Energy Dome
    const shieldDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.68, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.65,
        wireframe: false,
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        clearcoat: 1
      })
    );
    const shieldWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.69, 1)),
      new THREE.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.75 })
    );
    shieldDome.add(shieldWire);
    shieldDome.position.y = 0.72;
    shieldDome.visible = false;
    root.add(shieldDome);

    // 5. Freeze Turn (#8) — Crystalline Ice Cube encasing token!
    const iceCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.38, 0.95),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.44,
        roughness: 0.05,
        clearcoat: 1
      })
    );
    iceCube.position.y = 0.72;
    iceCube.visible = false;
    root.add(iceCube);

    // 6. Voice Prank (#20) — Pulsing red waveform ring
    const prankRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.60, 24),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    prankRing.rotation.x = -Math.PI / 2;
    prankRing.position.y = 0.05;
    prankRing.visible = false;
    root.add(prankRing);

    return {
      seat, tokenIdx, key: `${seat}_${tokenIdx}`, color,
      root, ped, lip, aura, sprite, shieldDome, iceCube, prankRing,
      baseY: 0.16, animating: false, phase: Math.random() * Math.PI * 2
    };
  }

  // Highlight selectable tokens during move / special power targeting
  setSelectionHighlights(tokenKeys = [], tileIndices = []) {
    this.selectableTokens = new Set(tokenKeys);
    this.selectableTiles = new Set(tileIndices);
    this.tileMeshes.forEach((mesh, idx) => {
      if (this.selectableTiles.has(idx)) {
        mesh.material.emissive = new THREE.Color(0x10b981);
        mesh.material.emissiveIntensity = 0.65;
      } else {
        mesh.material.emissive = new THREE.Color(0x000000);
        mesh.material.emissiveIntensity = 0;
      }
    });
  }

  // =========================================================================
  // 60 FPS HOP-BY-HOP PARABOLIC ANIMATIONS + 0.8s CAPTURE REWIND ARC + FX
  // =========================================================================
  animateTokenPath(seat, tokenIdx, waypoints, { onStep, onComplete, isCapture = false, prankColor = null } = {}) {
    const obj = this.tokens.get(`${seat}_${tokenIdx}`);
    if (!obj || waypoints.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    obj.animating = true;
    this.animations.push({
      obj,
      waypoints,
      idx: 0,
      t: 0,
      hopDur: isCapture ? 0.8 : 0.24,
      isCapture,
      prankColor,
      onStep,
      onComplete
    });
  }

  spawnRipple(x, z, colorHex = 0x10b981, maxScale = 1.6) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.30, 28),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.14, z);
    this.fxGroup.add(mesh);
    this.fxList.push({ type: 'ripple', mesh, t: 0, dur: 0.48, maxScale });
  }

  spawnImpactBurst(x, z, colorHex = 0xef4444) {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.10, 0),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? colorHex : 0xfbbf24, transparent: true, opacity: 1 })
      );
      m.position.set(x, 0.45, z);
      const a = (i / count) * Math.PI * 2;
      const spd = 2.6 + Math.random() * 2.2;
      this.fxGroup.add(m);
      this.fxList.push({
        type: 'spark', mesh: m, t: 0, dur: 0.52,
        vx: Math.cos(a) * spd, vy: 2.2 + Math.random() * 2.5, vz: Math.sin(a) * spd
      });
    }
    this.spawnRipple(x, z, colorHex, 2.4);
  }

  spawnLaserBeam(fromPos, toPos, colorHex = 0xef4444) {
    const start = new THREE.Vector3(fromPos.x, 0.72, fromPos.z);
    const end = new THREE.Vector3(toPos.x, 0.55, toPos.z);
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.06, 0.06, dist, 10);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 }));
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.fxGroup.add(mesh);
    this.fxList.push({ type: 'laser', mesh, t: 0, dur: 0.42 });
    this.spawnImpactBurst(toPos.x, toPos.z, colorHex);
  }

  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height
    };
  }

  // =========================================================================
  // CAMERA CONTROLS (ORBIT, TILT, ZOOM, 3D / 2D TOP-DOWN PRESETS)
  // =========================================================================
  getResponsiveBaseRadius() {
    const w = this.container?.clientWidth || window.innerWidth || 1;
    const h = this.container?.clientHeight || window.innerHeight || 1;
    const aspect = w / Math.max(1, h);
    const halfFovV = Math.tan(THREE.MathUtils.degToRad(38 / 2));
    const halfFovH = halfFovV * aspect;
    // Actual board half-extent (square corners vs radial outer tip radius)
    const boardHalfExtent = this.geom
      ? (this.geom.type === 'square' ? this.geom.tileSize * 8.2 : this.geom.boardRadius * 1.02)
      : 7.4;
    // Guaranteed horizontal & vertical clearance (room for top turn pill + bottom dice dock!)
    const distH = (boardHalfExtent * 1.08) / Math.max(0.10, halfFovH);
    const distV = (boardHalfExtent * 1.32) / Math.max(0.10, halfFovV);
    return Math.max(distH, distV);
  }

  setCameraPreset(preset) {
    this.cameraPreset = preset;
    const baseR = this.getResponsiveBaseRadius();
    if (preset === 'top' || preset === '2d') {
      // Shift target slightly down (+z) so the board centers cleanly between top bar and bottom dice dock!
      this.camTarget.set(0, 0, 0.55);
      this.targetSpherical = { radius: baseR * 1.03, theta: 0, phi: 0.02 };
    } else if (preset === 'action') {
      this.camTarget.set(0, 0, 0.35);
      this.targetSpherical = { radius: baseR * 0.84, theta: 0.38, phi: 0.88 };
    } else {
      // Hero Isometric 3D angle
      this.camTarget.set(0, 0, 0.72);
      this.targetSpherical = { radius: baseR * 0.96, theta: 0, phi: 0.64 };
    }
  }

  updateCameraPosition(immediate = false) {
    const lerp = immediate ? 1 : 0.12;
    this.spherical.radius += (this.targetSpherical.radius - this.spherical.radius) * lerp;
    this.spherical.theta += (this.targetSpherical.theta - this.spherical.theta) * lerp;
    this.spherical.phi += (this.targetSpherical.phi - this.spherical.phi) * lerp;

    const { radius, theta, phi } = this.spherical;
    this.camera.position.set(
      this.camTarget.x + radius * Math.sin(phi) * Math.sin(theta),
      this.camTarget.y + radius * Math.cos(phi),
      this.camTarget.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    this.camera.lookAt(this.camTarget);
  }

  bindEvents() {
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';

    const onDown = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: pt.clientX, y: pt.clientY };
    };
    const onMove = (e) => {
      if (!this.isDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - this.lastPointer.x;
      const dy = pt.clientY - this.lastPointer.y;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
      this.targetSpherical.theta -= dx * 0.0065;
      this.targetSpherical.phi = Math.max(0.02, Math.min(1.22, this.targetSpherical.phi - dy * 0.0055));
      this.lastPointer = { x: pt.clientX, y: pt.clientY };
    };
    const onUp = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved) {
        const pt = e.changedTouches ? e.changedTouches[0] : e;
        this.handleTap(pt.clientX, pt.clientY);
      }
    };
    const onWheel = (e) => {
      this.targetSpherical.radius = Math.max(10, Math.min(46, this.targetSpherical.radius + e.deltaY * 0.014));
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('resize', () => this.resize());
    this._cleanup = () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }

  handleTap(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Check tokens first
    const tokHits = this.raycaster.intersectObjects(this.tokensGroup.children, true);
    for (const h of tokHits) {
      const ud = h.object.userData;
      if (ud && ud.kind === 'token') {
        if (this.callbacks.onTokenClick) this.callbacks.onTokenClick(ud.seat, ud.tokenIdx);
        return;
      }
    }
    // Check tiles (e.g., Safe Zone Creator #14)
    const tileHits = this.raycaster.intersectObjects(this.boardGroup.children, true);
    for (const h of tileHits) {
      const ud = h.object.userData;
      if (ud && ud.kind === 'tile' && this.callbacks.onTileClick) {
        this.callbacks.onTileClick(ud.trackIdx);
        return;
      }
    }
  }

  resize() {
    if (!this.container || !this.renderer) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.geom) this.setCameraPreset(this.cameraPreset || 'isometric');
  }

  // =========================================================================
  // MAIN 60 FPS RENDER LOOP
  // =========================================================================
  animate() {
    this._raf = requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    this.updateCameraPosition(false);

    // Animate center gem & circular golden Victory Guardian medallion
    // Hide cleanly in flat 2D Top-Down mode OR while dice are rolling so nothing ever overlaps!
    const diceActive = this.d6State.rolling || this.d20State.rolling || this.d20Mesh.visible;
    const isTop2D = this.cameraPreset === 'top' || this.cameraPreset === '2d' || this.spherical.phi < 0.22;
    if (this.centerGem) {
      this.centerGem.visible = !isTop2D && !diceActive;
      this.centerGem.rotation.y += dt * 1.4;
      this.centerGem.position.y = 0.56 + Math.sin(this.time * 2.4) * 0.08;
    }
    if (this.centerHolo) {
      this.centerHolo.visible = !isTop2D && !diceActive;
      this.centerHolo.position.y = 1.52 + Math.sin(this.time * 1.8) * 0.10;
      this.centerHolo.lookAt(this.camera.position.x, this.centerHolo.position.y, this.camera.position.z);
    }
    if (this.centerLight) {
      this.centerLight.intensity = 2.0 + Math.sin(this.time * 3) * 0.45;
    }
    if (this.motes) {
      this.motes.rotation.y += dt * 0.03;
    }

    // Idle pulse & selection highlights on tokens
    this.tokens.forEach(tok => {
      const sel = this.selectableTokens.has(tok.key);
      if (!tok.animating) {
        const bob = sel ? Math.abs(Math.sin(this.time * 6.5)) * 0.24 : Math.sin(this.time * 2.2 + tok.phase) * 0.025;
        tok.root.position.y = tok.baseY + bob;
      }
      tok.aura.material.opacity = sel ? (0.65 + Math.sin(this.time * 9) * 0.30) : 0.34;
      const asc = sel ? (1.28 + Math.sin(this.time * 9) * 0.16) : 1.0;
      tok.aura.scale.setScalar(asc);
      if (tok.shieldDome.visible) tok.shieldDome.rotation.y += dt * 1.1;
      if (tok.prankRing.visible) {
        const ps = 1.0 + Math.sin(this.time * 10) * 0.25;
        tok.prankRing.scale.setScalar(ps);
      }
    });

    // Update floating hop animations & 0.8s capture rewind arcs
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const a = this.animations[i];
      a.t += dt;
      const p = Math.min(1, a.t / a.hopDur);
      const from = a.idx === 0 ? a.obj.root.position.clone() : a.fromPos;
      if (!a.fromPos) a.fromPos = a.obj.root.position.clone();
      const target = a.waypoints[a.idx];

      // Smooth parabolic arc!
      const x = a.fromPos.x + (target.x - a.fromPos.x) * p;
      const z = a.fromPos.z + (target.z - a.fromPos.z) * p;
      const arcH = a.isCapture ? 3.2 : 1.15;
      const baseY = a.isCapture ? 0.20 : 0.14;
      const y = baseY + Math.sin(p * Math.PI) * arcH;
      a.obj.root.position.set(x, y, z);

      // Slight squash-stretch feel during hop
      if (a.isCapture) {
        a.obj.sprite.material.rotation = Math.sin(p * Math.PI * 2) * 0.28;
      }

      if (p >= 1) {
        a.obj.sprite.material.rotation = 0;
        a.obj.baseY = baseY;
        this.spawnRipple(target.x, target.z, a.isCapture ? 0xef4444 : (a.prankColor || a.obj.color.num), a.isCapture ? 1.8 : 1.35);
        if (a.onStep) {
          const sp = this.projectToScreen(target.x, 1.35, target.z);
          a.onStep(a.idx, target, sp);
        }
        a.fromPos = new THREE.Vector3(target.x, baseY, target.z);
        a.idx += 1;
        a.t = 0;
        if (a.idx >= a.waypoints.length) {
          a.obj.animating = false;
          this.animations.splice(i, 1);
          if (a.onComplete) a.onComplete();
        }
      }
    }

    // Update ephemeral FX
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.t += dt;
      const p = Math.min(1, fx.t / fx.dur);
      if (fx.type === 'ripple') {
        const sc = 1 + p * (fx.maxScale - 1);
        fx.mesh.scale.setScalar(sc);
        fx.mesh.material.opacity = 1 - p;
      } else if (fx.type === 'spark') {
        fx.mesh.position.x += fx.vx * dt;
        fx.mesh.position.y += (fx.vy - 9.2 * fx.t) * dt;
        fx.mesh.position.z += fx.vz * dt;
        fx.mesh.rotation.x += dt * 8;
        fx.mesh.material.opacity = 1 - p;
      } else if (fx.type === 'laser') {
        fx.mesh.material.opacity = 1 - p;
        fx.mesh.scale.set(1 + p * 0.8, 1 + p * 0.8, 1);
      }
      if (p >= 1) {
        this.fxGroup.remove(fx.mesh);
        this.fxList.splice(i, 1);
      }
    }

    // Update 3D D6 Bounce Physics Animation
    if (this.d6State.rolling) {
      this.d6State.t += dt;
      const p = Math.min(1, this.d6State.t / this.d6State.dur);
      const ease = 1 - Math.pow(1 - p, 3);
      const bounceY = Math.abs(Math.sin(p * Math.PI * 3.0)) * (1 - ease) * 3.1;
      this.d6Mesh.position.set(0, 1.55 + bounceY, 2.35);
      if (p < 0.72) {
        this.d6Mesh.rotation.x += dt * 16;
        this.d6Mesh.rotation.y += dt * 20;
        this.d6Mesh.rotation.z += dt * 11;
      } else {
        this.d6Mesh.quaternion.slerp(this.d6State.targetQuat, Math.min(1, dt * 16));
      }
      this.d6Ring.position.set(0, 0.24, 2.35);
      this.d6Ring.material.opacity = (this.d6State.value === 1 && p > 0.7) ? (0.85 * Math.sin(this.time * 12) * 0.25 + 0.6) : 0;
      if (p >= 1) {
        this.d6State.rolling = false;
        this.d6Mesh.quaternion.copy(this.d6State.targetQuat);
        const cb = this.d6State.onDone;
        this.d6State.onDone = null;
        if (cb) cb(this.d6State.value);
      }
    }

    // Update 3D D20 Slow-Motion Crystal Icosahedron Spin
    if (this.d20State.rolling) {
      this.d20State.t += dt;
      const p = Math.min(1, this.d20State.t / this.d20State.dur);
      const floatY = 2.6 + Math.sin(p * Math.PI) * 1.4;
      this.d20Mesh.position.set(0, floatY, 0.8);
      const scale = p < 0.15 ? (p / 0.15) * 1.25 : (p > 0.9 ? 1.25 : 1.25 + Math.sin(this.time * 8) * 0.06);
      this.d20Mesh.scale.setScalar(scale);
      if (p < 0.74) {
        const spinSlow = 1 - Math.pow(p / 0.74, 2);
        this.d20Mesh.rotation.x += dt * (14 * spinSlow + 1.2);
        this.d20Mesh.rotation.y += dt * (19 * spinSlow + 1.6);
      } else {
        this.d20Mesh.quaternion.slerp(this.d20State.targetQuat, Math.min(1, dt * 10));
      }
      if (p >= 1) {
        this.d20State.rolling = false;
        this.d20Mesh.quaternion.copy(this.d20State.targetQuat);
        const cb = this.d20State.onDone;
        this.d20State.onDone = null;
        if (cb) cb(this.d20State.value);
      }
    } else if (this.d20Mesh.visible) {
      this.d20Mesh.position.y = 2.75 + Math.sin(this.time * 3) * 0.14;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    if (this._cleanup) this._cleanup();
    if (this.renderer && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    this.renderer?.dispose();
  }
}
