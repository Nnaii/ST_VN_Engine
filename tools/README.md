# Tools / Утилиты

Utility scripts for preparing VN sprites and generating `assets_manifest.json` for SillyTavern.
Вспомогательные скрипты для подготовки VN-спрайтов и генерации `assets_manifest.json` под SillyTavern.

---

## 1. `build_manifest.js` (Cross-platform / Node.js)

Generates `assets_manifest.json` with real `w` / `h` dimensions and `mtime` timestamps (eliminates 404 console spam and busts browser cache). Supports **PNG**, **JPEG** (all SOF markers + streaming header read + EXIF orientation), **WebP** (`VP8` / `VP8L` / `VP8X` + EXIF orientation), and **SVG**. Writes atomically via temp file + rename.

Генерирует `assets_manifest.json` с реальными размерами (`w` / `h`) и `mtime` для сброса кэша (убирает спам 404 в консоли). Поддерживает **PNG**, **JPEG** (все SOF-маркеры, потоковое чтение заголовков и EXIF-ориентацию), **WebP** (`VP8` / `VP8L` / `VP8X` и EXIF) и **SVG**. Пишет файл атомарно через `.tmp` + `rename`.

### Usage / Запуск

```bash
# Standard SillyTavern layout (стандартная структура SillyTavern):
node build_manifest.js --st-root "/path/to/SillyTavern"

# Custom paths (произвольные пути):
node build_manifest.js \
  --bg-dir "./backgrounds" \
  --chars-dir "./characters" \
  --out "./assets_manifest.json"

# Help (справка):
node build_manifest.js --help
```

Environment variables / Переменные окружения: `ST_ROOT`, `ST_BG_DIR`, `ST_CHARS_DIR`, `ST_MANIFEST_OUT`.
Optional flag / Доп. флаг: `--allow-empty` (write an empty manifest if neither directory exists).

---

## 2. `cutout_sprite.ps1` + `cutout_sprite.bat` (Windows only)

Removes white/light exterior background from sprites using 4-connected exterior BFS flood-fill from image borders. White fur, shirts, and highlights enclosed inside character outlines remain intact. Always outputs a 32-bit transparent PNG (atomic replace).

Вырезает внешний белый/светлый фон со спрайтов с помощью 4-связного BFS flood-fill от краёв картинки. Белый мех, рубашки и блики внутри контура не повреждаются. Всегда сохраняет 32-bit прозрачный PNG с атомарной заменой файла.

> **Note / Примечание:** WebP input is not supported by built-in Windows `System.Drawing` (GDI+). Convert WebP to PNG or JPG first.
> Встроенный `System.Drawing` не читает WebP — сначала конвертируйте в PNG или JPG.

### Quick start / Быстрый старт

- **Drag & drop:** drop a `.png` or `.jpg` sprite onto `cutout_sprite.bat` → creates `<name>_cutout.png` next to it.
- **CLI (bypasses Restricted ExecutionPolicy / обходит ExecutionPolicy):**

```powershell
# Basic / Базовый запуск:
.\cutout_sprite.bat "sprite.jpg" "sprite.png"

# Or via PowerShell directly / Или напрямую через PowerShell:
powershell -NoProfile -ExecutionPolicy Bypass -File .\cutout_sprite.ps1 `
  -InputPath "sprite.jpg" `
  -OutputPath "sprite.png" `
  -Threshold 242 `
  -PadBottom 0 `
  -PreviewDark "sprite_dark.png"
```

### Useful flags / Полезные параметры

| Flag | Default | Description |
| --- | --- | --- |
| `-Threshold` | `242` | RGB cutoff (`0..255`) for background detection |
| `-PadBottom` | `16` | Exact bottom padding in px. **Use `0` for thigh-up / waist-up VN sprites** (используйте `0` для thigh-up спрайтов!) |
| `-PadSide` | `12` | Exact left/right padding in px (no edge clipping) |
| `-PadTop` | `=PadSide` | Exact top padding in px |
| `-PadBottomPct` | `0` | Bottom padding as `%` of silhouette height (keeps foot proportion consistent across emotions) |
| `-CanvasW` / `-CanvasH` | `0` | Optional uniform output canvas (centers horizontally, aligns bottom edge) |
| `-ExtraSeeds` | `""` | Closed background pockets `"x,y;x,y"` (e.g., gap between arm and torso) |
| `-SeedFile` | `""` | Text file with `x,y` coordinates per line (`#` comments allowed) |
| `-PreviewDark` | `""` | Save dark-background preview PNG (`#1E222B`) to check edge halos |
| `-NoDefringe` | off | Disable 1px edge softening / color decontamination |
| `-IgnoreSpecks` | off | Ignore isolated `< 4 px` dust specks when calculating bounding box |
| `-AllowEmpty` | off | Allow saving a blank PNG instead of exiting with code `1` |
| `-PreserveDpi` | off | Copy source DPI metadata to the output PNG |

Full built-in help / Встроенная справка: `Get-Help .\cutout_sprite.ps1 -Full`
