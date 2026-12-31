# Troubleshooting & Compatibility / Решение проблем и совместимость

---

## English

### Compatibility Matrix

| Component | Supported / Tested | Notes |
| --- | --- | --- |
| **SillyTavern** | 1.12+ (desktop & mobile web) | Disable or avoid overlapping built-in **Expressions** / **VN Mode** sprites for the same character. |
| **TavernHelper** *(JS-Slash-Runner)* | v3 / v4 iframe script runner | Required to load `visual_sync_*.js` scripts inside SillyTavern. |
| **Node.js** *(bundler & manifest tools)* | Node 18+ (tested on Node 20–26) | Zero npm dependencies needed. |
| **Desktop browsers** | Chrome, Edge, Firefox | Full support including `requestIdleCallback` and `WebP`. |
| **Mobile browsers** | Android Chrome, iOS Safari 16.4+ | Avoid regex lookbehinds (`(?<=...)`, `(?<!...)`) for older Safari `< 16.4`. |

### Upgrading from `v1.0.0` to `v1.1.0`

1. Replace `visual_sync_core.js` with the `v1.1.0` copy (existing configs remain 100% compatible).
2. Re-run `build_visual_sync.js` for each character config and paste the new compiled script into **TavernHelper**.
3. *(Optional)* Add `.webp` siblings next to your PNG/JPG backgrounds and sprites, then re-run `tools/build_manifest.js`. `v1.1.0` automatically prefers `.webp` when present and falls back cleanly otherwise.
4. *(Optional)* Add `outfitLayers` or `baseVariants` to your config JSON to toggle clothing overlays or alternate sprite sets by location and dialogue verbs.
5. Note on scale: `v1.1.0` uses an honest `poseScale` (`0.98` only when a sitting sprite is rendered; `1.0` for standing sprites instead of `1.03`).

### Common Issues

- **Sprites do not appear / console shows 404 errors:**  
  Generate `public/img/assets_manifest.json` using `node tools/build_manifest.js --st-root "<path to SillyTavern>"`. Make sure the character's folder name in `data/<user>/characters/<Folder>/` matches `cfg.spriteFolder` exactly.
- **Multi-user SillyTavern or reverse-proxy subpath:**  
  `tools/build_manifest.js` defaults to `default-user`. Pass `--chars-dir`, `--bg-dir`, and `--out` explicitly for other accounts, and set `bgBasePath`, `spriteBasePath`, and `manifestUrl` in your character config JSON if ST runs under a subpath (e.g. `/st/`).
- **Double sprites appear:**  
  Turn off SillyTavern's built-in **Expressions** extension for characters controlled by `ST_VN_Engine`.
- **An `outfitLayers` or `baseVariants` regex does not trigger:**  
  Check the browser DevTools console for `invalid RegExp` warnings (`build_visual_sync.js` also validates `onText`/`offText` at build time in `v1.1.0`). Remember that layer evaluation is strictly scoped to the current location.
- **Bottom of sprite clipped on mobile:**  
  Keep `mobileHeightVh` conservative (e.g. `53–62`), avoid negative `bottom`, and remember `ST_VN_Engine` uses `dvh` for viewport height rather than frozen `window.innerHeight`.
- **Demo link shows raw HTML on GitHub:**  
  Download or clone the repo and open `demo/ST_VN_Engine_Demo.html` locally (or host `demo/` via GitHub Pages).

### Disclaimer

`ST_VN_Engine` is an independent open-source project under the MIT License. It is not affiliated with, endorsed by, or maintained by the SillyTavern or TavernHelper (JS-Slash-Runner) teams.

---

## Русский

### Матрица совместимости

| Компонент | Поддержка | Примечание |
| --- | --- | --- |
| **SillyTavern** | 1.12+ (ПК и мобильный браузер) | Отключи встроенные **Expressions / VN Mode** для тех же персонажей, чтобы не было двойных спрайтов. |
| **TavernHelper** *(JS-Slash-Runner)* | v3 / v4 | Нужен для запуска скриптов `visual_sync_*.js`. |
| **Node.js** *(сборка и манифест)* | Node 18+ (проверено на 20–26) | Без `npm install` и внешних зависимостей. |
| **ПК-браузеры** | Chrome, Edge, Firefox | Полная поддержка `requestIdleCallback` и `WebP`. |
| **Мобильные браузеры** | Android Chrome, iOS Safari 16.4+ | Избегай lookbehind (`(?<=...)`, `(?<!...)`) ради совместимости со старым Safari `< 16.4`. |

### Обновление с `v1.0.0` на `v1.1.0`

1. Замени `visual_sync_core.js` на версию `v1.1.0` (старые конфиги полностью совместимы).
2. Пересобери каждый скрипт через `build_visual_sync.js` и обнови его в **TavernHelper**.
3. *(По желанию)* Положи `.webp`-копии рядом с PNG/JPG фонами и спрайтами и пересобери `tools/build_manifest.js` — движок сам выберет `.webp`.
4. *(По желанию)* Добавь `outfitLayers` или `baseVariants` в конфиг для контекстных слоёв одежды и альтернативных сетов спрайтов.
5. Учти, что в `v1.1.0` исправлен `poseScale`: `0.98` ставится только если реально показан сидячий спрайт; все стоячие рисуются в `1.0` (вместо `1.03`).

### Частые проблемы

- **Спрайт не виден / в консоли 404:** пересобери `public/img/assets_manifest.json` (`node tools/build_manifest.js --st-root "<путь к ST>"`) и проверь точное совпадение имени папки в `characters/` с `spriteFolder`.
- **Несколько пользователей ST или подпуть за прокси:** передавай `--chars-dir`, `--bg-dir`, `--out` вручную (`default-user` — только дефолт) и задавай `bgBasePath`, `spriteBasePath`, `manifestUrl` в конфиге.
- **Двойные спрайты на экране:** отключи встроенное расширение **Expressions** у персонажей, подключённых к `ST_VN_Engine`.
- **Не срабатывает `outfitLayers` / `baseVariants`:** проверь консоль на `invalid RegExp` (в `v1.1.0` валидатор ловит ошибки ещё при сборке) и помни, что состояние слоя считается строго внутри текущей локации.
- **На телефоне режутся ноги:** проверь `mobileHeightVh` (обычно `53–62`), не используй отрицательный `bottom`.

### Отказ от ответственности

`ST_VN_Engine` — независимый MIT-проект, не аффилированный с командами SillyTavern и TavernHelper (JS-Slash-Runner).
