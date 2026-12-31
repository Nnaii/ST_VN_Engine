# ST_VN_Engine

**Lightweight ANTI-MVU visual novel engine for SillyTavern (TavernHelper).**  
**Лёгкий ANTI-MVU визуальный движок для SillyTavern (TavernHelper).**

No numeric counters, no heavy frameworks — just a single hidden scene tag in each bot reply driving backgrounds, sprites, lighting filters, mood animations, and Group Chats slots.

- **Русская версия и установка за 2–3 минуты:** [`ru/README.md`](ru/README.md)
- **English version & 2–3 min setup:** [`en/README.md`](en/README.md)
- **Tools (sprite cutout & manifest builder):** [`tools/README.md`](tools/README.md)
- **Troubleshooting, Compatibility & v1.1 Upgrade:** [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md)
- **Try without SillyTavern / Попробовать без SillyTavern:** open [`demo/ST_VN_Engine_Demo.html`](demo/ST_VN_Engine_Demo.html) locally in any browser (single offline EN/RU file, 0 external requests, showcases `v1.1.0` `outfitLayers`).

## Features / Возможности

| Feature | EN | RU |
| --- | --- | --- |
| Tag-driven scenes | `[Scene: Location \| Time \| Light \| Pose \| Mood \| Stage]` | `[Сцена: Локация \| Время \| Свет \| Поза \| Эмоция \| Отношение]` |
| Safe tag hiding | DOM `TreeWalker` (skips `<code>`/`<pre>`, keeps listeners) | DOM `TreeWalker` (не трогает `<code>`/`<pre>`, сохраняет события) |
| Sprite rendering | Single PNG/WebP/SVG with A/B crossfade, `cfg.layers`, `cfg.outfitLayers`, `cfg.baseVariants` | Одиночные спрайты с A/B кроссфейдом, слои `cfg.layers`, `cfg.outfitLayers`, `cfg.baseVariants` |
| Anti-flicker & WebP | `assets_manifest.json` (`?v=<mtime>`), WebP-first resolution, idle `preload`, `img.decode()` | Манифест `assets_manifest.json` (`?v=<mtime>`), приоритет WebP, ленивый `preload`, `img.decode()` |
| Lighting & mood FX | Time/light filters, vignette FX, mood pulse & idle breath | Фильтры времени/света, виньетки FX, пульс эмоций и дыхание |
| Mobile & iOS WebKit | `thigh-up` framing, `vh`/`dvh`, no negative `bottom` | `thigh-up` посадка, `vh`/`dvh`, без отрицательного `bottom` |
| Group Chats & lifecycle (`v5`) | Shared `window.parent` registry, `pagehide` cleanup, orphan stage sweep, slots for 2/3/4+ scripts, solo `auto 100%` height | Общий `window.parent`-реестр, очистка на `pagehide`, уборка «призраков», слоты 2/3/4+, автовысота solo `auto 100%` |
| Offline browser demo | Single-file `demo/ST_VN_Engine_Demo.html` (no ST needed) | Автономный `demo/ST_VN_Engine_Demo.html` (работает без ST) |
| Neutral demo assets | Included 100% SVG pack (no AI art, no third-party IP) | Встроенный SVG-пакет (без AI-арта и чужих прав) |

## Structure / Структура папки

```text
ST_VN_Engine/
├── README.md                  # This overview / Эта витрина
├── TROUBLESHOOTING.md         # Compat matrix, FAQ & v1.0->v1.1 upgrade
├── CHANGELOG.md               # Release history
├── LICENSE                    # MIT License
├── .github/workflows/ci.yml   # Node syntax check, bundle build & tests
├── tests/run_tests.js         # Zero-dependency automated test suite
├── ru/                        # Russian build & defaults / Русская версия
│   ├── visual_sync_core.js    # Core source (default lang: 'ru')
│   ├── config.example.json    # Neutral Demo config
│   ├── build_visual_sync.js   # Standalone bundler with v1.1 validation
│   ├── visual_sync_demo.js    # Pre-built script for Demo
│   └── README.md              # RU setup & Author's Note
├── en/                        # English build & defaults / Английская версия
│   ├── visual_sync_core.js    # Core source (default lang: 'en')
│   ├── config.example.json    # Neutral Demo config
│   ├── build_visual_sync.js   # Standalone bundler with v1.1 validation
│   ├── visual_sync_demo.js    # Pre-built script for Demo
│   └── README.md              # EN setup & Author's Note
├── tools/                     # Asset pipeline helpers / Инструменты
│   ├── cutout_sprite.ps1      # White-background exterior BFS cutout (Windows)
│   ├── cutout_sprite.bat      # Drag-and-drop launcher with Bypass
│   ├── build_manifest.js      # Generates public/img/assets_manifest.json
│   └── README.md
└── demo/                      # Minimal neutral SVG demo pack (0% AI art)
    ├── ST_VN_Engine_Demo.html # Standalone EN/RU v1.1.0 offline browser demo
    ├── sprites/               # calm, smug, shy, angry, outfit_apron (.svg)
    └── backgrounds/           # demo_room_day.svg
```

## License

[MIT](LICENSE) · [Changelog](CHANGELOG.md)
