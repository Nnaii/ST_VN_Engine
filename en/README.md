# ST_VN_Engine (EN)

A lightweight **ANTI-MVU** visual novel overlay for SillyTavern (via **TavernHelper**): swaps backgrounds, character sprites, lighting filters, and mood animations from a single hidden tag in the bot's reply — no counters, sliders, or UI clutter.

## Highlights

- **Hidden scene tag** `[Scene: Location | Time | Light | Pose | Mood | Stage]` stripped safely via DOM `TreeWalker` (preserves buttons, extension listeners, and `<code>`/`<pre>` blocks).
- **A/B crossfade, multi-layer sprites & outfits (`v1.1`):** `cfg.layers`, context-aware transparent overlays `cfg.outfitLayers` (with optional per-mood `fgByMood` foreground layer), alternate prefixes `cfg.baseVariants`, honest `poseScale` (`0.98` only for real sitting sprites, `1.0` for standing), and `img.decode()` before swap.
- **WebP-first & lazy idle preload (`v1.1`):** automatic `.webp` stem resolution and `requestIdleCallback` preloading scoped to the active indoor/outdoor mode and top-2 backgrounds.
- **Centered VN framing** (`thigh-up`) with an iOS WebKit fix (no `calc()` in `top`/`height`, no negative `bottom`).
- **Group Chats & iframe lifecycle (`v5`):** shared `window.parent` registry across TavernHelper iframes, `pagehide`/`beforeunload` cleanup, orphan stage sweep (even when switching to a card without sprites), auto slots for 2/3/4+ active scripts, solo `auto 100%` height (`contain` only inside group slots), shared `#bg1` and `#vn-fx-overlay`.
- **Asset manifest (`assets_manifest.json`)** via `tools/build_manifest.js` — eliminates 404 console spam and adds `?v=<mtime>` cache-busting, with safe `Image()` fallback.
- **Localized parser:** `lang: 'en' | 'ru'`, `tagNames`, `outdoorLocs`, `sharedLocMap`, `defaultMood`, `pulseMoods`, `bgExts`.

## Try Without SillyTavern

Open [`../demo/ST_VN_Engine_Demo.html`](../demo/ST_VN_Engine_Demo.html) directly in any browser (single offline file, zero external requests): toggle moods, time/light, zoom, test `<code>` tag preservation, or submit custom `[Scene: ...]` / `[Сцена: ...]` tags.

## Quick Setup (2–3 minutes)

1. **Copy the demo assets** (or your own sprites/backgrounds) into SillyTavern:
   - backgrounds from `../demo/backgrounds/*` → `<SillyTavern>/public/img/backgrounds/`
   - sprites from `../demo/sprites/*` → `<SillyTavern>/data/default-user/characters/Demo/`
2. *(Optional, recommended for PNG/JPG/WebP packs)* Generate the manifest:
   ```bash
   node ../tools/build_manifest.js --st-root "<path to SillyTavern>"
   ```
3. **Add `visual_sync_demo.js` to SillyTavern:**
   - open **Extensions → TavernHelper → Scripts** → create a new script → paste `visual_sync_demo.js` → save and enable it.
4. **Paste the Author's Note template below** and chat with a character named `Demo`.

## Build Your Own Character Script

1. Copy `config.example.json` to `my_char.json` and update:
   - `id`, `spriteFolder`, `matchNames`, `heightVh`, `mobileHeightVh`
   - `defaultSprite` (e.g. `calm.png`), `sittingSprite` (`calm_sitting.png`), `streetFallbackSprite` (`street_calm.png`)
   - `locToFile`, `locRules`, `moodRules`, `stageRules`, `moodToSprite`, `fallbackBg`
2. Run the standalone bundler (requires Node.js only):
   ```bash
   node build_visual_sync.js --config my_char.json --out visual_sync_mychar.js
   ```
3. Paste `visual_sync_mychar.js` into **TavernHelper**.

> Multi-character JSON maps (`{ "char_a": { ... }, "char_b": { ... } }`) are also supported via `--config`.

## Author's Note Template

Paste into **Author's Note** (Depth `2`, Role `System`):

```text
At the very end of every reply, append exactly one tag line:
[Scene: Location | Time | Light | Pose | Mood | Stage]
Allowed values:
- Location: room, street, park, cafe
- Time: morning, day, evening, night
- Light: on, off
- Pose: standing, sitting
- Mood: calm, smug, shy, angry, panic
- Stage: intro, trust, close
Do not mention, explain, or comment on this tag in the narrative.
```

## Regex Compatibility Note

Avoid lookbehind (`(?<!...)`, `(?<=...)`) in `locRules`/`moodRules`/`stageRules`, as Safari/iOS `< 16.4` does not support it. `config.example.json` uses portable `\b` boundaries.

## Optional Outfit Layers (`outfitLayers`)

```json
"outfitLayers": [
  {
    "id": "apron",
    "file": "outfit_apron.png",
    "z": 2,
    "fgZ": 3,
    "locs": ["cafe"],
    "onText": "\\b(?:puts?|putting|ties?|tying|wears?|wearing)\\b[^.!?\\n]{0,20}\\bapron\\b",
    "offText": "\\b(?:takes?|taking|unties?|untying|removes?|removing)\\b[^.!?\\n]{0,20}\\bapron\\b",
    "fgByMood": { "soft": "soft_hand_fg.png" }
  }
]
```

> Layers are evaluated strictly within the current location (`locs` sets the default state; the latest match of `onText` vs `offText` wins). For full alternate sprite sets, add `baseVariants: [{ "id": "alt", "prefix": "alt_", "locs": [...], "onText": "...", "offText": "..." }]` with automatic fallback to regular sprites.

## Files in `en/`

| File | Purpose |
| --- | --- |
| `visual_sync_core.js` | Engine core source (EN defaults) |
| `config.example.json` | Neutral sample config wired to `../demo/` |
| `build_visual_sync.js` | Standalone bundler with validation |
| `visual_sync_demo.js` | Pre-built script from `config.example.json` |
| `README.md` | This guide |
