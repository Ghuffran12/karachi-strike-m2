# KARACHI STRIKE

Third-person 3D action / zombie-survival game set in Karachi, built with React, Three.js (React Three Fiber), Zustand and Vite.
Everything is generated in code (geometry, shaders, and — in a later milestone — audio). No backend, no AI APIs, no external assets.

> **Status: milestone 2 of the build — one complete, playable chapter (DHA) on a new simulation core.**
> The README's "Not built yet" list below is kept honest; nothing in it is claimed to work.

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build -> dist/
npm run preview
npm test           # headless simulation, map and auto-play tests (Node 20+)
```

Deploy on Vercel: import the repo (Vite preset; `vercel.json` rewrites are included).

## Built and verified

* **Chapter 01 — DHA "Silent Neighbourhood"** (200 × 220 m night map): check-in kiosk, radio recovery, market clear, three follow-me rescues, school safe zone, beacon + two-wave defence, evacuation lot with a heavy infected, bonus objectives, checkpoints/saves.
* **Zombie system**: Dormant → Awakening → Wandering → Alerted → Pursuing → Attacking → Stunned → Defeated; Standard / Fast / Heavy / Special (Howler, Leaper) / Boss classes; hearing + sight + noise from shots, sprinting and the flashlight; shared flow-field pathing, pooling, distance activation, attacker ring.
* **Wave manager**: caps, intermissions, rewards and drops; spawns are placed hidden and a fixed walking distance from the player so every arrival can reach them.
* **Combat**: hitscan weapons (9 original fictional weapons in five slots), recoil/spread/bloom, headshots, reload, scopes, shock baton, non-lethal pulse emitter that never finishes an infected; separate health and armour, medkits and armour packs.
* **Loot**: nothing is auto-collected — walk up and press E (hold for some interactables). Crates, weapon pickups, mission items, inventory screen with use buttons.
* **Living city**: civilians, rescuers, children and animals that flee, cower, follow and are never targets or infected.
* **HUD**: health/armour, weapon + ammo, slots, objective + progress, compass with markers, rotating minimap, prompts with hold ring, toasts, subtitles, score feed, noise/threat indicator, hit markers, damage direction, boss bar, wave counter.
* **Controls**: keyboard + mouse (pointer lock) and a multi-touch layout (floating stick, look zone, action buttons).
* **Tests** (`npm test`): 10 simulation tests (movement, collision, shooting, zombie state machine, pickups, medkits/armour, waves, mission flow + checkpoint restore, civilians, noise), a map test (build + navigation connectivity + every named point reachable) and an auto-play bot that finishes the whole DHA chapter using only player inputs.
* **Rendering was checked in headless Chrome** (software GL) with screenshots of the menu, loading screen, gameplay, combat, inventory, pause and the touch layout. Frame rate on real hardware has not been measured.

## Not built yet

Opening cinematic "The Last Night" and tutorial, chapter intro/outro cinematics; chapters 2–5 (Gulistan-e-Johar, NIPA, 4K Nagan, Shahrah-e-Faisal) and their bosses; game modes (Survival, Team Objective, Sniper/Pistol/Rifle challenges, Free Roam), the training ground and the six competitive maps; audio (sound effects and music); full menu screens (mission/mode/map/character/equipment selection, graphics/audio/controls settings, achievements UI); Rapier physics (collisions currently use the project's own AABB world, which is what the tests exercise).

## Controls

| Action | Key | Action | Key |
|---|---|---|---|
| Move | W A S D | Reload | R |
| Look | Mouse (click to capture) | Interact / collect | E (hold where shown) |
| Fire / Aim | Mouse 1 / Mouse 2 | Flashlight | F |
| Jump | Space | Medkit / Armour pack | H / G |
| Sprint | Shift | Shock baton | V |
| Crouch | C (hold) | Weapons | 1–5 or wheel |
| Inventory | I | Pause | Esc |

## Structure

```
src/game/engine     Sim (headless world + loop), math, content loader
src/game/maps       MapBuilder, BuiltMap (AABB world), nav grid + flow fields, building/kit helpers
src/game/player     Player + movement motor          src/game/weapons   weapon definitions + hitscan
src/game/zombies    ZombieSystem + WaveManager       src/game/npcs      civilians, rescuers, animals
src/game/missions   MissionRunner, actions, chapters  src/game/loot      pickups, crates
src/game/render     R3F renderer (reads sim state)   src/game/ui        HUD + overlays
src/game/controls   keyboard/mouse/touch             src/screens        menus + Play
tests/              node --test suites               tools/             Playwright e2e/smoke helpers
```

The simulation never imports React or three.js, so tests and bots run it directly in Node; the renderer only reads its state.
