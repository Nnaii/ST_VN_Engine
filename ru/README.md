# ST_VN_Engine (RU)

Лёгкий **ANTI-MVU** визуальный движок для SillyTavern (через расширение **TavernHelper**): автоматически меняет фоны, спрайты, освещение и эмоции по скрытому текстовому тегу в ответах бота — без числовых счётчиков, ползунков и кнопок.

## Возможности

- **Скрытый тег сцены** `[Сцена: Локация | Время | Свет | Поза | Эмоция | Отношение]` (вырезается через `TreeWalker`, не ломает кнопки, плагины и блоки `<code>`/`<pre>`).
- **A/B кроссфейд, многослойность и наряды (`v1.1`):** `cfg.layers`, контекстные оверлеи `cfg.outfitLayers` (с опциональным `fgByMood` поверх ремня/лямки) и префиксы `cfg.baseVariants`, честный `poseScale` (`0.98` только для сидячих, `1.0` для стоячих) и ожидание `img.decode()`.
- **WebP и ленивый прелоад (`v1.1`):** автоприоритет `.webp` по имени файла и фоновая подгрузка через `requestIdleCallback` строго для текущей сцены.
- **Центральная VN-посадка** (`thigh-up`) с фиксом iOS WebKit (без `calc()` в `top`/`height` и без отрицательного `bottom`).
- **Group Chats и переключение карточек (`v5`):** общий реестр в `window.parent` (для iframe TavernHelper), очистка на `pagehide`/`beforeunload`, уборка осиротевших сцен даже у карточек без спрайтов, автоматические слоты для 2, 3 и 4+ участников, высота solo `auto 100%` (`contain` только в групповых слотах) и общий `#bg1` / `#vn-fx-overlay`.
- **Манифест `assets_manifest.json`** (`tools/build_manifest.js`) — убирает спам 404 в консоли и добавляет `?v=<mtime>` для сброса кэша; есть безопасный fallback на `Image()`.
- **Локализованный парсер** (`lang: 'ru' | 'en'`, `tagNames`, `outdoorLocs`, `sharedLocMap`, `defaultMood`, `pulseMoods`, `bgExts`).

## Попробовать без SillyTavern

Открой [`../demo/ST_VN_Engine_Demo.html`](../demo/ST_VN_Engine_Demo.html) прямо в браузере (один автономный файл, без сервера и внешних запросов): можно пощёлкать эмоции, время/свет, зум, проверить защиту `<code>` и вбить собственный `[Сцена: ...]`.

## Быстрая установка (2–3 минуты)

1. **Скопируй демо-картинки** (или свои спрайты/фоны) в папки SillyTavern:
   - фоны из `../demo/backgrounds/*` → `<SillyTavern>/public/img/backgrounds/`
   - спрайты из `../demo/sprites/*` → `<SillyTavern>/data/default-user/characters/Demo/`
2. *(Опционально, но рекомендуется)* Собери манифест для реальных PNG/JPG/WebP:
   ```bash
   node ../tools/build_manifest.js --st-root "<путь к SillyTavern>"
   ```
3. **Вставь готовый скрипт `visual_sync_demo.js`** в SillyTavern:
   - открой **Extensions → TavernHelper → Scripts** → создай новый скрипт → вставь содержимое `visual_sync_demo.js` → сохрани и включи.
4. **Добавь шаблон в Author's Note** (ниже) и отправь сообщение персонажу `Demo` / `Демо`.

## Сборка под своего персонажа

1. Скопируй `config.example.json` в `my_char.json` и поменяй:
   - `id`, `spriteFolder`, `matchNames`, `heightVh`, `mobileHeightVh`
   - `defaultSprite` (например `calm.png`), `sittingSprite` (`calm_sitting.png`), `streetFallbackSprite` (`street_calm.png`)
   - `locToFile`, `locRules`, `moodRules`, `stageRules`, `moodToSprite`, `fallbackBg`
2. Запусти сборку (нужен только Node.js):
   ```bash
   node build_visual_sync.js --config my_char.json --out visual_sync_mychar.js
   ```
3. Вставь `visual_sync_mychar.js` в **TavernHelper**.

> Поддерживаются и карты из нескольких персонажей (`{ "char_a": { ... }, "char_b": { ... } }`) — просто передай такой файл через `--config`.

## Шаблон Author's Note

Вставь в **Author's Note** (Depth `2`, Role `System`):

```text
В самом конце каждого ответа добавляй строго одну служебную строку формата:
[Сцена: Локация | Время | Свет | Поза | Эмоция | Отношение]
Допустимые значения:
- Локация: комната, улица, парк, кафе
- Время: утро, день, вечер, ночь
- Свет: вкл, выкл
- Поза: стоит, сидит
- Эмоция: спокойная, ухмыляется, смущённая, злая, паника
- Отношение: знакомство, доверие, близко
Не комментируй и не объясняй этот тег в художественном тексте.
```

## Подсказка про регулярные выражения

Старайся не использовать lookbehind (`(?<!...)`, `(?<=...)`) в `locRules`/`moodRules`/`stageRules`: он не поддерживается в старых версиях Safari/iOS (`< 16.4`). В `config.example.json` уже используются безопасные границы `(^|[^а-яёa-z])`.

## Опциональные слои одежды (`outfitLayers`)

```json
"outfitLayers": [
  {
    "id": "apron",
    "file": "outfit_apron.png",
    "z": 2,
    "fgZ": 3,
    "locs": ["кафе"],
    "onText": "(?:^|[^\\p{L}])(?:надел|надева|накин|завяз)\\p{L}*\\s+фартук",
    "offText": "(?:^|[^\\p{L}])(?:снял|сняв|снима|развяз|стяг|стян|сброс)\\p{L}*\\s+фартук",
    "fgByMood": { "нежная": "soft_hand_fg.png" }
  }
]
```

> Слой проверяется строго в пределах текущей локации (`locs` задаёт состояние по умолчанию, последнее совпадение `onText` vs `offText` побеждает). Для полных альтернативных сетов спрайтов можно аналогично указать `baseVariants: [{ "id": "alt", "prefix": "alt_", "locs": [...], "onText": "...", "offText": "..." }]` с автоматическим fallback на обычные спрайты.

## Файлы папки `ru/`

| Файл                   | Назначение                                         |
| ---------------------- | -------------------------------------------------- |
| `visual_sync_core.js`  | Исходное ядро движка (дефолты `ru`)                |
| `config.example.json`  | Нейтральный пример конфига под `../demo/`          |
| `build_visual_sync.js` | Автономный сборщик с валидацией                    |
| `visual_sync_demo.js`  | Готовый скрипт, собранный из `config.example.json` |
| `README.md`            | Эта инструкция                                     |
