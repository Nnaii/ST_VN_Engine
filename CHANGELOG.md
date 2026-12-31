# Changelog

## v1.1.0 — 2026-12-31

### English
- **WebP-first stem resolution:** `resolveManifestUrl()` automatically prefers `.webp` siblings (`${stem}.webp` → exact file → `.jpg` / `.jpeg` / `.png`) with broken-URL fallback; default `bgExts` is now `["webp", "png", "jpg"]`.
- **Scene-scoped lazy preloading:** `schedulePreload()` uses `requestIdleCallback` (with `setTimeout(300)` fallback) to preload only the active mode (indoor vs outdoor), its `layers` / `outfitLayers` / `baseVariants`, and the top-2 current backgrounds.
- **Honest `poseScale`:** uses `0.98` only when a real sitting sprite (`sittingSprite` or `/sitting/i`) is rendered; all standing sprites render at `1.0` (removes the accidental `1.03` scale drift).
- **Optional layered outfits (`cfg.outfitLayers`) & base variants (`cfg.baseVariants`):** toggle transparent overlay layers (with optional per-mood `fgByMood` foreground hand layer and `z`/`fgZ` ordering) or alternate sprite prefixes by location (`locs`) and context regexes (`onText`/`offText`), strictly scoped to the current location.
- **`parseTagBody()` now returns `matchedLoc`** so callers know whether a message explicitly changed the location.

### Русский
- **Приоритет WebP по имени файла:** `resolveManifestUrl()` автоматически ищет `.webp`-копию (`${stem}.webp` → исходный файл → `.jpg` / `.jpeg` / `.png`) с fallback при битом URL; `bgExts` по умолчанию — `["webp", "png", "jpg"]`.
- **Ленивая фоновая подгрузка по сцене:** `schedulePreload()` через `requestIdleCallback` (fallback `setTimeout(300)`) подгружает только текущий режим (улица vs дом), его слои/`outfitLayers`/`baseVariants` и 2 ближайших фона.
- **Честный `poseScale`:** коэффициент `0.98` применяется только когда реально показан сидячий спрайт (`sittingSprite` или `/sitting/i`); все стоячие спрайты рисуются в масштабе `1.0` (убран старый перекос `1.03`).
- **Опциональные слои одежды (`cfg.outfitLayers`) и варианты базы (`cfg.baseVariants`):** контекстное включение/выключение прозрачных оверлеев (с опциональным `fgByMood` поверх одежды и порядком `z`/`fgZ`) или префиксов спрайтов по локациям (`locs`) и глаголам (`onText`/`offText`) строго в рамках текущей локации.
- **`parseTagBody()` теперь возвращает `matchedLoc`**, чтобы отличать явную смену локации от унаследованной.

## v1.0.0 — 2026-12-28

First public MIT release of **ST_VN_Engine** — a lightweight ANTI-MVU visual novel engine for SillyTavern (TavernHelper).

### English
- **Tag-driven scenes without Regex extension:** parses and safely hides `[Scene: Location | Time | Light | Pose | Mood | Stage]` (and RU `[Сцена: ...]`) via DOM `TreeWalker`, skipping `<code>`/`<pre>` and preserving listeners and streaming messages.
- **Standalone RU & EN packages:** `ru/` and `en/` builds with `config.example.json`, `build_visual_sync.js` bundler, pre-built `visual_sync_demo.js`, and setup guides.
- **Hardened TavernHelper iframe lifecycle (`v5`):**
  - Shared `window.parent` registry across same-origin TavernHelper iframes.
  - Cleanup bound to `pagehide` and `beforeunload` (prevents ghost sprites when switching cards).
  - `sweepOrphanStages()` clears leftover stages even when switching to a character without sprites.
  - Solo height restored to `background-size: auto 100%` (`contain` used only inside multi-character Group Chat slots).
- **Group Chats:** automatic slots for 2, 3, and 4+ active scripts with shared `#bg1` and `#vn-fx-overlay` ownership.
- **Visual polish:** A/B crossfade with `img.decode()` before swap, optional multi-layer sprites (`cfg.layers`), time/light filters, mood animations, trust zoom, and iOS WebKit-safe framing (`vh`/`dvh`, no `calc()` in `top`/`height`, no negative `bottom`).
- **Asset tools (`tools/`):** cross-platform `build_manifest.js` (PNG/JPEG/WebP/SVG + EXIF + `?v=<mtime>` cache-busting, zero 404 spam) and Windows `cutout_sprite.ps1` / `.bat` (exterior BFS flood-fill, defringe, dark preview).
- **Neutral demo pack (`demo/`):** 100% hand-coded SVG sprites + room background (zero AI art, zero third-party IP) and a standalone single-file offline browser demo (`demo/ST_VN_Engine_Demo.html`).

### Русский
- **Сцены по тегу без расширения Regex:** считывает и аккуратно прячет `[Сцена: Локация | Время | Свет | Поза | Эмоция | Отношение]` (и EN `[Scene: ...]`) через DOM `TreeWalker`, не трогает `<code>`/`<pre>`, события и стриминг.
- **Отдельные сборки RU и EN:** `ru/` и `en/` с `config.example.json`, автономным сборщиком `build_visual_sync.js`, готовым `visual_sync_demo.js` и гайдами.
- **Надёжный жизненный цикл в iframe TavernHelper (`v5`):** общий реестр в `window.parent`, очистка на `pagehide`/`beforeunload`, уборка осиротевших спрайтов даже при переключении на карточку без скрипта, автовысота solo `auto 100%` (`contain` только в групповых слотах).
- **Group Chats:** автоматические слоты для 2, 3 и 4+ скриптов, общий владелец `#bg1` и `#vn-fx-overlay`.
- **Визуал и iOS WebKit:** A/B кроссфейд с `img.decode()`, поддержка слоёв `cfg.layers`, фильтры времени/света, анимации эмоций, зум доверия и посадка без `calc()` в `top`/`height` и без отрицательного `bottom`.
- **Инструменты (`tools/`):** кроссплатформенный `build_manifest.js` и Windows-утилита вырезки `cutout_sprite.ps1` / `.bat`.
- **Нейтральное демо (`demo/`):** чистые SVG-спрайты и фон (без AI-арта и чужих IP) + автономное оффлайн-демо в одном файле (`demo/ST_VN_Engine_Demo.html`).
