# VK Ludo • 3D Special Dice Edition

100% offline-first commercial-grade **3D Ludo** built with **Three.js WebGL**, **Vite**, **Web Audio API**, and **Capacitor** (ready for Android APK builds via GitHub Actions).

## Features
- **True 3D Boards:** 2P Duel, 4P Classic Square, 5P Regular Pentagon, and 6P Hexagon
- **Dual 3D Dice System:** Matte Ivory D6 + Translucent Emerald Crystal D20 Icosahedron (triggers on rolling `1` with 2-round cooldown)
- **All 20 Special Dice Powers** including Offline Mic **Voice Prank (#20)**
- **Customization Hub (100% Free):** 10 3D Token Models, 6 Victory Guardians, 5 Starting Base Themes (all Gemini watermarks removed)
- **Offline Audio Synth:** Dice bounces, crystal chimes, hops, capture rewind arc, shields, lasers, and victory chords
- **Persistent Profile:** `localStorage` saves level, coins, equipped 3D skins, settings, and match history

## Local Development
```bash
npm install
npm run dev
```

## Build Android APK
Every push to `main` runs `.github/workflows/build-apk.yml` and uploads **`VK-Ludo-3D-debug-apk`** as a downloadable GitHub Actions artifact.
