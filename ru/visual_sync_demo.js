// [visual_sync_demo] — автосборка ST_VN_Engine (не правь вручную, пересобери из конфига)
// [Сцена: Локация | Время | Свет | Поза | Эмоция | Отношение]
(() => {
// visual_sync_core.js — единое лёгкое ядро синхронизации фонов и спрайтов (ANTI-MVU)
// Lightweight visual novel engine for SillyTavern (single & multi-layer sprites, A/B crossfade,
// Group Chats slots, assets_manifest.json with Image() fallback, RU/EN tag localization).
//
// Поддерживаемые локали / Supported locales: 'ru' (по умолчанию), 'en'.
// Ключевые опции cfg (все локализационные поля опциональны):
//   lang, tagNames, timeValues, lightValues, poseValues, timeRules, lightRules, poseRules,
//   locRules, moodRules, stageRules, outdoorLocs, sharedLocMap, defaultMood, pulseMoods,
//   defaultSprite, sittingSprite, streetFallbackSprite, streetPrefix, bgExts,
//   bgBasePath, spriteBasePath, manifestUrl, maxScanMessages, legacyCleanup.

function initVisualSync(cfg) {
    if (!cfg || typeof cfg !== 'object') {
        console.error('visual_sync_core: missing config object');
        return null;
    }

    const ID = String(cfg.id || '').trim();
    if (!/^[a-z][a-z0-9_-]*$/i.test(ID)) {
        console.error('visual_sync_core: invalid cfg.id:', cfg.id);
        return null;
    }

    const hasOwn = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);
    const normalizeSlash = (p) => {
        const s = String(p || '').trim();
        if (!s) return '/';
        return s.endsWith('/') ? s : `${s}/`;
    };
    const encodePathSegment = (seg) =>
        encodeURIComponent(String(seg || '').normalize('NFC'))
            .replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const encodeFilePath = (file) =>
        String(file || '').split('/').filter(Boolean).map(encodePathSegment).join('/');
    const cssUrl = (url) =>
        `url("${String(url || '')
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\r/g, '\\d ')
            .replace(/\n/g, '\\a ')}")`;
    const escapeRegExp = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const normalizeKey = (s) => String(s || '').trim().toLowerCase();

    const LOCALE_DEFAULTS = {
        ru: {
            tagNames: ['Сцена', 'Scene'],
            timeValues: { morning: 'утро', day: 'день', evening: 'вечер', night: 'ночь' },
            lightValues: { on: 'вкл', off: 'выкл' },
            poseValues: { sit: 'сидит', stand: 'стоит' },
            timeRules: [
                ['(^|[^а-яёa-z])утр', 'утро'],
                ['(^|[^а-яёa-z])вечер', 'вечер'],
                ['(^|[^а-яёa-z])(ноч|полноч)', 'ночь'],
                ['(^|[^а-яёa-z])(дн[ёея]|ден[ь]|днём|днем|полден|полудн)', 'день']
            ],
            lightRules: [
                ['(^|[^а-яёa-z])(выкл|без\\s+свет|нет\\s+свет|не\\s+включ|потух|погас|темн|сумерк|полумрак)', 'выкл'],
                ['(^|[^а-яёa-z])(вкл|горит|зажж|ярк|светло|лампа|торшер|свеч)', 'вкл']
            ],
            poseRules: [
                ['(^|[^а-яёa-z])(сид|леж|присел|усел|развал|полулеж|на\\s+кроват|на\\s+диван|в\\s+кресл)', 'сидит'],
                ['(^|[^а-яёa-z])(сто[ияюй]|вста|ид[ёе]т|шаг|прислон|оперл|оперш)', 'стоит'],
                ['(^|[^а-яёa-z])(кроват|диван|кресл)', 'сидит']
            ],
            outdoorLocs: ['улица', 'парк'],
            sharedLocMap: {
                'улица': 'shared_street',
                'парк': 'shared_park',
                'кафе': 'shared_cafe',
                'кофейня': 'shared_cafe',
                'столовая': 'shared_cafe'
            },
            defaultMood: 'спокойная',
            sittingSprite: 'calm_sitting.png',
            streetFallbackSprite: 'street_calm.png',
            pulseMoods: ['паника', 'злая', 'смущённая', 'ухмыляется'],
            defaultScene: { loc: 'комната', time: 'день', light: 'вкл', pose: 'стоит', mood: 'спокойная', stage: 'нейтрально' }
        },
        en: {
            tagNames: ['Scene'],
            timeValues: { morning: 'morning', day: 'day', evening: 'evening', night: 'night' },
            lightValues: { on: 'on', off: 'off' },
            poseValues: { sit: 'sitting', stand: 'standing' },
            timeRules: [
                ['\\b(morning|dawn|sunrise)\\b', 'morning'],
                ['\\b(evening|sunset|dusk)\\b', 'evening'],
                ['\\b(night|midnight|late\\s+night)\\b', 'night'],
                ['\\b(day|daytime|noon|midday|afternoon)\\b', 'day']
            ],
            lightRules: [
                ['\\b(off|lights?\\s+off|no\\s+light|dark|dim|unlit|not\\s+on|turned\\s+off)\\b', 'off'],
                ['\\b(on|lights?\\s+on|lit|bright|lamp|candle)\\b', 'on']
            ],
            poseRules: [
                ['\\b(sit|sits|sitting|seated|lie|lies|lying|lounging|reclining|kneel|kneeling)\\b', 'sitting'],
                ['\\b(stand|stands|standing|walk|walks|walking|step|leaning)\\b', 'standing'],
                ['\\b(bed|sofa|couch|chair)\\b', 'sitting']
            ],
            outdoorLocs: ['street', 'park'],
            sharedLocMap: {
                'street': 'shared_street',
                'park': 'shared_park',
                'cafe': 'shared_cafe',
                'coffee': 'shared_cafe',
                'cafeteria': 'shared_cafe'
            },
            defaultMood: 'calm',
            sittingSprite: 'calm_sitting.png',
            streetFallbackSprite: 'street_calm.png',
            pulseMoods: ['panic', 'angry', 'shy', 'smug'],
            defaultScene: { loc: 'room', time: 'day', light: 'on', pose: 'standing', mood: 'calm', stage: 'neutral' }
        }
    };

    const LANG = (cfg.lang || 'ru') === 'en' ? 'en' : 'ru';
    const LOCALE = LOCALE_DEFAULTS[LANG];

    const TIME_VALS = { ...LOCALE.timeValues, ...(cfg.timeValues || {}) };
    const LIGHT_VALS = { ...LOCALE.lightValues, ...(cfg.lightValues || {}) };
    const POSE_VALS = { ...LOCALE.poseValues, ...(cfg.poseValues || {}) };
    const TAG_NAMES = Array.isArray(cfg.tagNames) && cfg.tagNames.length > 0
        ? cfg.tagNames.map((t) => String(t || '').trim()).filter(Boolean)
        : LOCALE.tagNames;
    const tagPattern = TAG_NAMES.map(escapeRegExp).join('|') || 'Scene';
    const TAG_MATCH_ALL_RE = new RegExp(`\\[\\s*(?:${tagPattern})\\s*:\\s*([^\\]]*)\\]`, 'gi');
    const TAG_TEST_RE = new RegExp(`\\[\\s*(?:${tagPattern})\\s*:`, 'i');
    const TAG_STRIP_RE = new RegExp(`\\r?\\n?\\s*\\[\\s*(?:${tagPattern})\\s*:[^\\]]*\\]`, 'gi');

    const OUTDOOR_LOCS = (Array.isArray(cfg.outdoorLocs) ? cfg.outdoorLocs : LOCALE.outdoorLocs).map(normalizeKey);
    const SHARED_LOC_MAP = Object.create(null);
    const rawSharedMap = cfg.sharedLocMap && typeof cfg.sharedLocMap === 'object' ? cfg.sharedLocMap : LOCALE.sharedLocMap;
    for (const k of Object.keys(rawSharedMap)) {
        if (rawSharedMap[k]) SHARED_LOC_MAP[normalizeKey(k)] = String(rawSharedMap[k]);
    }

    const DEFAULT_MOOD = cfg.defaultMood != null ? String(cfg.defaultMood) : LOCALE.defaultMood;
    const DEFAULT_SPRITE = String(cfg.defaultSprite || 'calm.png');
    const SITTING_SPRITE = cfg.sittingSprite === undefined ? LOCALE.sittingSprite : (cfg.sittingSprite || null);
    const STREET_FALLBACK_SPRITE = cfg.streetFallbackSprite === undefined ? LOCALE.streetFallbackSprite : (cfg.streetFallbackSprite || null);
    const STREET_PREFIX = cfg.streetPrefix === undefined ? 'street_' : String(cfg.streetPrefix || '');
    const PULSE_MOODS = (Array.isArray(cfg.pulseMoods) ? cfg.pulseMoods : LOCALE.pulseMoods).map(normalizeKey);

    function compileOptRe(pattern, label) {
        if (!pattern) return null;
        try {
            return new RegExp(String(pattern), 'giu');
        } catch (err) {
            console.warn(`visual_sync_${ID}: invalid RegExp for ${label || 'pattern'} ("${pattern}"):`, err && err.message ? err.message : err);
            return null;
        }
    }

    const OUTFIT_LAYERS = Array.isArray(cfg.outfitLayers)
        ? cfg.outfitLayers
            .filter((o) => o && typeof o === 'object' && o.id && o.file)
            .map((o) => ({
                id: String(o.id),
                file: String(o.file),
                z: Number.isFinite(o.z) ? o.z : 2,
                fgZ: Number.isFinite(o.fgZ) ? o.fgZ : 3,
                locs: Array.isArray(o.locs) ? o.locs.map(normalizeKey) : [],
                onRe: compileOptRe(o.onText, `outfitLayers.${o.id}.onText`),
                offRe: compileOptRe(o.offText, `outfitLayers.${o.id}.offText`),
                fgByMood: (o.fgByMood && typeof o.fgByMood === 'object') ? o.fgByMood : null
            }))
        : [];

    const BASE_VARIANTS = Array.isArray(cfg.baseVariants)
        ? cfg.baseVariants
            .filter((b) => b && typeof b === 'object' && b.id && b.prefix)
            .map((b) => ({
                id: String(b.id),
                prefix: String(b.prefix),
                locs: Array.isArray(b.locs) ? b.locs.map(normalizeKey) : [],
                onRe: compileOptRe(b.onText, `baseVariants.${b.id}.onText`),
                offRe: compileOptRe(b.offText, `baseVariants.${b.id}.offText`)
            }))
        : [];

    function lastMatchEnd(re, text) {
        if (!re || !text) return -1;
        re.lastIndex = 0;
        let last = -1;
        let m;
        while ((m = re.exec(text)) !== null) {
            last = m.index + m[0].length;
            if (m[0].length === 0) re.lastIndex++;
        }
        return last;
    }

    function evalContextFlag(def, sceneLocKey, recentTexts) {
        let active = def.locs.length > 0 && def.locs.includes(sceneLocKey);
        if (!def.onRe && !def.offRe) return active;
        // Проверяем сообщения от старого к новому строго в рамках текущей локации
        const scoped = [];
        for (let i = 0; i < recentTexts.length; i++) {
            const entry = recentTexts[i];
            if (entry.loc && normalizeKey(entry.loc) !== sceneLocKey) break;
            scoped.push(entry.text);
        }
        for (let i = scoped.length - 1; i >= 0; i--) {
            const txt = scoped[i];
            const onEnd = lastMatchEnd(def.onRe, txt);
            const offEnd = lastMatchEnd(def.offRe, txt);
            if (onEnd > offEnd) active = true;
            else if (offEnd > onEnd) active = false;
        }
        return active;
    }

    function resolveActiveOutfitLayers(scene, recentTexts) {
        if (OUTFIT_LAYERS.length === 0) return [];
        const locKey = normalizeKey(scene.loc);
        const moodKey = normalizeKey(scene.mood);
        const out = [];
        for (const def of OUTFIT_LAYERS) {
            if (!evalContextFlag(def, locKey, recentTexts)) continue;
            out.push({ id: def.id, file: def.file, z: def.z });
            if (def.fgByMood) {
                for (const [mk, fgFile] of Object.entries(def.fgByMood)) {
                    if (fgFile && normalizeKey(mk) === moodKey) {
                        out.push({ id: `${def.id}__fg`, file: String(fgFile), z: def.fgZ });
                        break;
                    }
                }
            }
        }
        return out;
    }

    function resolveActiveBasePrefixes(scene, recentTexts) {
        if (BASE_VARIANTS.length === 0) return [];
        const locKey = normalizeKey(scene.loc);
        const out = [];
        for (const def of BASE_VARIANTS) {
            if (evalContextFlag(def, locKey, recentTexts)) out.push(def.prefix);
        }
        return out;
    }
    const BG_EXTS = Array.isArray(cfg.bgExts) && cfg.bgExts.length > 0
        ? cfg.bgExts.map((e) => String(e || '').replace(/^\./, '').toLowerCase()).filter(Boolean)
        : ['webp', 'png', 'jpg'];
    const DEFAULT_SCENE = { ...LOCALE.defaultScene, ...(cfg.defaultScene || {}) };
    const MAX_SCAN_MESSAGES = Number.isInteger(cfg.maxScanMessages) && cfg.maxScanMessages > 0 ? cfg.maxScanMessages : 50;
    const MAX_TAG_LOOKBACK = 10;

    const SPRITE_FOLDER = String(cfg.spriteFolder || ID).replace(/^\/+|\/+$/g, '').normalize('NFC');
    const BG_BASE_PATH = normalizeSlash(cfg.bgBasePath || '/img/backgrounds/');
    const MANIFEST_URL = String(cfg.manifestUrl || '/img/assets_manifest.json');
    const SPRITE_BASE_PATH = cfg.spriteBasePath
        ? normalizeSlash(cfg.spriteBasePath)
        : `/characters/${encodePathSegment(SPRITE_FOLDER)}/`;

    const HEIGHT_VH = Number.isFinite(cfg.heightVh) && cfg.heightVh > 0 ? cfg.heightVh : 86;
    const MOBILE_HEIGHT_VH = Number.isFinite(cfg.mobileHeightVh) && cfg.mobileHeightVh > 0 ? cfg.mobileHeightVh : 60;
    // Центральная thigh-up посадка (iOS fix: без calc() и отрицательного bottom)
    const DESK_H = HEIGHT_VH + 14;
    const DESK_TOP = 112 - DESK_H;
    const MOB_H = MOBILE_HEIGHT_VH + 20;
    const MOB_TOP = 100 - MOB_H;

    const BG_OWNER_ATTR = 'data-vn-bg-owner';
    const BG_KEY_ATTR = 'data-vn-bg-key';
    const LEGACY_BG_ATTR = `data-${ID}-bg`;
    const STAGE_ID = `${ID}-sprite-stage`;
    const SHARED_FX_ID = 'vn-fx-overlay';
    const LEGACY_FX_ID = `${ID}-fx-overlay`;
    const STYLE_ID = `${ID}-visual-styles-v5`;

    const MATCH_NAMES = (Array.isArray(cfg.matchNames) && cfg.matchNames.length > 0 ? cfg.matchNames : [ID])
        .map((n) => String(n || '').trim().toLowerCase())
        .filter(Boolean);

    function compileRules(rawRules, fallbackRules, label) {
        const list = Array.isArray(rawRules) ? rawRules : fallbackRules;
        const compiled = [];
        for (const entry of list || []) {
            if (!Array.isArray(entry) || entry.length < 2) continue;
            const [pattern, value] = entry;
            if (pattern == null || pattern === '') continue;
            try {
                const re = pattern instanceof RegExp
                    ? new RegExp(pattern.source, pattern.flags.replace(/g/g, ''))
                    : new RegExp(String(pattern), 'i');
                compiled.push([re, value]);
            } catch (err) {
                console.warn(`visual_sync_${ID}: skipped invalid ${label} regex:`, pattern, err?.message || err);
            }
        }
        return compiled;
    }

    const locRules = compileRules(cfg.locRules, [], 'locRules');
    const timeRules = compileRules(cfg.timeRules, LOCALE.timeRules, 'timeRules');
    const lightRules = compileRules(cfg.lightRules, LOCALE.lightRules, 'lightRules');
    const poseRules = compileRules(cfg.poseRules, LOCALE.poseRules, 'poseRules');
    const moodRules = compileRules(cfg.moodRules, [], 'moodRules');
    const stageRules = compileRules(cfg.stageRules, [], 'stageRules');

    const localWindow = typeof window !== 'undefined' ? window : globalThis;
    let sharedWindow = localWindow;
    try {
        if (localWindow.parent && localWindow.parent !== localWindow) {
            void localWindow.parent.__stVnRegistry;
            sharedWindow = localWindow.parent;
        }
    } catch (_) {
        sharedWindow = localWindow;
    }
    const registry = sharedWindow.__stVnRegistry || (sharedWindow.__stVnRegistry = { instances: Object.create(null), groups: Object.create(null) });
    if (registry.instances[ID] && typeof registry.instances[ID].dispose === 'function') {
        try { registry.instances[ID].dispose(); } catch (_) { /* ignore */ }
    }

    const NEGATIVE_CACHE_TTL = 60000;
    const MANIFEST_RETRY_MS = 30000;
    const MANIFEST_TIMEOUT_MS = 5000;
    const BROKEN_URL_TTL = 30000;
    const RASTER_INDEXED_RE = /\.(png|jpe?g|webp)$/i;

    const existCache = new Map();
    const inFlightProbes = new Map();
    const preloadedUrls = new Set();
    const brokenManifestUrls = new Map();
    const boundEvents = [];

    let manifestData = null;
    let manifestPromise = null;
    let manifestRetryAt = 0;
    let pendingReq = 0;
    let lastValidScene = null;
    let lastMood = '';
    let activeSlot = 0;
    let syncTimer = null;
    let pulseTimer = null;
    let preloadTimer = null;
    let idlePreloadId = null;
    let bootTimers = [];
    let disposed = false;
    let currentGroupId = null;

    function isValidManifest(data) {
        return Boolean(
            data &&
            typeof data === 'object' &&
            ((data.backgrounds && typeof data.backgrounds === 'object' && !Array.isArray(data.backgrounds)) ||
             (data.characters && typeof data.characters === 'object' && !Array.isArray(data.characters)))
        );
    }

    function loadManifest() {
        if (manifestData) return Promise.resolve(manifestData);
        if (manifestPromise) return manifestPromise;
        if (Date.now() < manifestRetryAt) return Promise.resolve(null);
        if (typeof fetch !== 'function') return Promise.resolve(null);

        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), MANIFEST_TIMEOUT_MS) : null;
        const sep = MANIFEST_URL.includes('?') ? '&' : '?';

        manifestPromise = fetch(`${MANIFEST_URL}${sep}t=${Date.now()}`, {
            cache: 'no-store',
            ...(controller ? { signal: controller.signal } : {})
        })
            .then((r) => (r && r.ok ? r.json() : null))
            .then((data) => {
                if (isValidManifest(data)) {
                    manifestData = data;
                    manifestRetryAt = 0;
                    return data;
                }
                manifestData = null;
                manifestRetryAt = Date.now() + MANIFEST_RETRY_MS;
                return null;
            })
            .catch(() => {
                manifestData = null;
                manifestRetryAt = Date.now() + MANIFEST_RETRY_MS;
                return null;
            })
            .finally(() => {
                if (timeoutId) clearTimeout(timeoutId);
                manifestPromise = null;
            });

        return manifestPromise;
    }

    function lookupManifestMeta(dict, key) {
        if (!dict || typeof dict !== 'object') return null;
        const nfc = String(key || '').normalize('NFC');
        if (hasOwn(dict, nfc)) return dict[nfc];
        if (hasOwn(dict, key)) return dict[key];
        return null;
    }

    function isBrokenUrl(url) {
        const ts = brokenManifestUrls.get(url);
        if (!ts) return false;
        if (Date.now() - ts > BROKEN_URL_TTL) {
            brokenManifestUrls.delete(url);
            return false;
        }
        return true;
    }

    function resolveManifestUrl(kind, file) {
        if (!manifestData) return null;
        const cleanFile = String(file || '').replace(/^\/+/, '');
        if (!cleanFile) return false;

        const isRaster = RASTER_INDEXED_RE.test(cleanFile);
        const stem = isRaster ? cleanFile.replace(RASTER_INDEXED_RE, '') : '';
        const candidates = isRaster
            ? [...new Set([`${stem}.webp`, cleanFile, `${stem}.jpg`, `${stem}.jpeg`, `${stem}.png`])]
            : [cleanFile];

        const dict = kind === 'bg'
            ? manifestData.backgrounds
            : lookupManifestMeta(manifestData.characters, SPRITE_FOLDER);
        const basePrefix = kind === 'bg' ? BG_BASE_PATH : SPRITE_BASE_PATH;

        let sawBroken = false;
        for (const cand of candidates) {
            const meta = lookupManifestMeta(dict, cand);
            if (!meta) continue;
            const version = meta.mtime != null ? `?v=${encodeURIComponent(String(meta.mtime))}` : '';
            const url = `${basePrefix}${encodeFilePath(cand)}${version}`;
            if (isBrokenUrl(url)) {
                sawBroken = true;
                continue;
            }
            return { url, meta };
        }

        if (sawBroken) return null;
        // Если файл не растровый (напр. demo .svg) и не попал в индекс манифеста — пробуем Image() fallback
        if (!isRaster && !manifestData.svg_indexed) return null;
        return false;
    }

    function buildAssetUrl(kind, file) {
        const cleanFile = String(file || '').replace(/^\/+/, '');
        return kind === 'bg'
            ? `${BG_BASE_PATH}${encodeFilePath(cleanFile)}`
            : `${SPRITE_BASE_PATH}${encodeFilePath(cleanFile)}`;
    }

    function checkAssetExists(kind, file) {
        const fromManifest = resolveManifestUrl(kind, file);
        if (fromManifest === false) return Promise.resolve(null);
        if (fromManifest && fromManifest.url) return Promise.resolve(fromManifest.url);

        const url = buildAssetUrl(kind, file);
        const cached = existCache.get(url);
        if (cached) {
            if (cached.ok) return Promise.resolve(url);
            if (Date.now() - cached.ts < NEGATIVE_CACHE_TTL) return Promise.resolve(null);
            existCache.delete(url);
        }
        if (inFlightProbes.has(url)) return inFlightProbes.get(url);

        const probe = new Promise((resolve) => {
            if (typeof Image !== 'function') {
                resolve(null);
                return;
            }
            const img = new Image();
            const finish = (ok) => {
                existCache.set(url, { ok, ts: Date.now() });
                inFlightProbes.delete(url);
                resolve(ok ? url : null);
            };
            img.onload = () => finish(true);
            img.onerror = () => finish(false);
            img.src = url;
        });

        inFlightProbes.set(url, probe);
        return probe;
    }

    function preloadAssets(kind, files) {
        if (typeof Image !== 'function') return;
        for (const f of files) {
            if (!f) continue;
            const m = resolveManifestUrl(kind, f);
            const url = m && m.url ? m.url : null;
            if (!url || preloadedUrls.has(url)) continue;
            preloadedUrls.add(url);
            const img = new Image();
            img.src = url;
        }
    }

    function cancelIdlePreload() {
        if (preloadTimer != null) {
            clearTimeout(preloadTimer);
            preloadTimer = null;
        }
        if (idlePreloadId != null && typeof localWindow.cancelIdleCallback === 'function') {
            try { localWindow.cancelIdleCallback(idlePreloadId); } catch (_) { /* ignore */ }
            idlePreloadId = null;
        }
    }

    function schedulePreload(scene, includeBg) {
        cancelIdlePreload();
        const run = () => {
            preloadTimer = null;
            idlePreloadId = null;
            if (disposed || !scene) return;
            const plan = collectPreloadList(scene);
            if (includeBg && plan.bgs.length > 0) preloadAssets('bg', plan.bgs);
            if (plan.sprs.length > 0) preloadAssets('spr', plan.sprs);
        };
        if (typeof localWindow.requestIdleCallback === 'function') {
            idlePreloadId = localWindow.requestIdleCallback(run, { timeout: 1500 });
        } else {
            preloadTimer = setTimeout(run, 300);
        }
    }

    function loadAndDecodeImage(url) {
        if (typeof Image !== 'function') return Promise.resolve(true);
        return new Promise((resolve) => {
            const img = new Image();
            let settled = false;
            const done = (ok) => {
                if (settled) return;
                settled = true;
                resolve(ok);
            };
            img.onload = () => {
                if (typeof img.decode === 'function') {
                    img.decode().then(() => done(true)).catch(() => done(img.naturalWidth > 0 || /\.svg(?:[?#]|$)/i.test(url)));
                } else {
                    done(true);
                }
            };
            img.onerror = () => done(false);
            img.src = url;
        });
    }

    function matchByRules(raw, rules) {
        if (!raw) return undefined;
        for (const [re, value] of rules) {
            if (re.test(raw)) return value;
        }
        return undefined;
    }

    function extractRawSceneTags(rawText) {
        if (!rawText) return [];
        TAG_MATCH_ALL_RE.lastIndex = 0;
        const out = [];
        let m;
        while ((m = TAG_MATCH_ALL_RE.exec(rawText)) !== null) {
            out.push(m[1] || '');
        }
        return out;
    }

    function parseTagBody(body, fallback) {
        const parts = String(body || '').split('|').map((s) => s.trim().toLowerCase());
        const loc = matchByRules(parts[0] || '', locRules);
        const time = matchByRules(parts[1] || '', timeRules);
        const light = matchByRules(parts[2] || '', lightRules);
        const pose = matchByRules(parts[3] || '', poseRules);
        const mood = matchByRules(parts[4] || '', moodRules);
        const stage = matchByRules(parts[5] || '', stageRules);

        return {
            scene: {
                loc: loc !== undefined ? loc : fallback.loc,
                time: time !== undefined ? time : fallback.time,
                light: light !== undefined ? light : fallback.light,
                pose: pose !== undefined ? pose : fallback.pose,
                mood: mood !== undefined ? mood : fallback.mood,
                stage: stage !== undefined ? stage : fallback.stage
            },
            matchedLoc: loc !== undefined,
            matchedAll: [loc, time, light, pose, mood, stage].every((v) => v !== undefined)
        };
    }

    function parseSceneTag(rawText, prevScene) {
        const bodies = extractRawSceneTags(rawText);
        if (bodies.length === 0) return null;
        let current = { ...DEFAULT_SCENE, ...(prevScene || {}) };
        for (const body of bodies) {
            current = parseTagBody(body, current).scene;
        }
        return current;
    }

    function isInsideIgnoredElement(node, stopAt) {
        let el = node.parentElement;
        while (el && el !== stopAt) {
            const tag = el.tagName;
            if (tag === 'CODE' || tag === 'PRE' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'KBD') {
                return true;
            }
            el = el.parentElement;
        }
        return false;
    }

    function hideSceneTagInDom($botEl) {
        const $txt = $botEl.find('.mes_text');
        if ($txt.length === 0) return;
        const root = $txt[0];
        if (!root) return;

        const fullText = $txt.text() || '';
        const textLen = String(fullText.length);
        if ($txt.attr('data-scene-cleaned') === '1' && $txt.attr('data-scene-raw-len') === textLen) {
            return;
        }
        if (!TAG_TEST_RE.test(fullText)) {
            $txt.attr('data-scene-cleaned', '1').attr('data-scene-raw-len', textLen);
            return;
        }

        if (typeof document === 'undefined' || typeof document.createTreeWalker !== 'function') {
            return;
        }

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        const nodes = [];
        let n;
        while ((n = walker.nextNode())) {
            if (!isInsideIgnoredElement(n, root)) nodes.push(n);
        }

        let hasUnclosedMarker = false;
        let mutated = false;
        for (const textNode of nodes) {
            const orig = textNode.nodeValue || '';
            if (!TAG_TEST_RE.test(orig)) continue;
            TAG_STRIP_RE.lastIndex = 0;
            const updated = orig.replace(TAG_STRIP_RE, '');
            if (updated !== orig) {
                textNode.nodeValue = updated;
                mutated = true;
                if (updated.trim() === '' && textNode.previousSibling && textNode.previousSibling.nodeName === 'BR') {
                    textNode.previousSibling.remove();
                }
            }
            if (TAG_TEST_RE.test(updated)) {
                hasUnclosedMarker = true;
            }
        }

        const finalLen = String(($txt.text() || '').length);
        if (!hasUnclosedMarker) {
            $txt.attr('data-scene-cleaned', '1').attr('data-scene-raw-len', finalLen);
        } else if (mutated) {
            $txt.removeAttr('data-scene-cleaned').attr('data-scene-raw-len', finalLen);
        } else {
            $txt.removeAttr('data-scene-cleaned');
        }
    }

    function pushBgVariants(out, prefix, time, light, includeLightSplit) {
        if (!prefix) return;
        const addExts = (stem, css) => {
            for (const ext of BG_EXTS) {
                out.push({ file: `${stem}.${ext}`, css });
            }
        };
        if (time === TIME_VALS.night) {
            if (includeLightSplit) {
                const suf = light === LIGHT_VALS.on ? 'night_lights_on' : 'night_lights_off';
                addExts(`${prefix}_${suf}`, false);
            }
            addExts(`${prefix}_night`, false);
        } else if (time === TIME_VALS.evening) {
            addExts(`${prefix}_evening`, false);
        } else if (time === TIME_VALS.morning) {
            addExts(`${prefix}_morning`, false);
        }
        addExts(`${prefix}_day`, time !== TIME_VALS.day);
    }

    function getBgCandidates(loc, time, light) {
        const out = [];
        const locKey = normalizeKey(loc);
        const base = hasOwn(cfg.locToFile, loc) ? cfg.locToFile[loc] : (hasOwn(cfg.locToFile, locKey) ? cfg.locToFile[locKey] : null);
        if (base) {
            pushBgVariants(out, base, time, light, true);
        }
        // Общие фоны shared_* (экономят генерации для улицы, парка, кафе)
        const sharedKey = hasOwn(SHARED_LOC_MAP, locKey) ? SHARED_LOC_MAP[locKey] : null;
        if (sharedKey) {
            pushBgVariants(out, sharedKey, time, light, false);
        }
        return out;
    }

    function isOutdoorLoc(loc) {
        return OUTDOOR_LOCS.includes(normalizeKey(loc));
    }

    function getBgFilter(loc, time, light) {
        const outdoor = isOutdoorLoc(loc);
        if (time === TIME_VALS.morning) return { filter: 'brightness(0.98) saturate(1.06)', tint: 'linear-gradient(180deg, rgba(255,205,165,0.1), rgba(255,175,130,0.14))' };
        if (time === TIME_VALS.day) return { filter: !outdoor && light === LIGHT_VALS.off ? 'brightness(0.86)' : 'none', tint: 'linear-gradient(0deg, rgba(0,0,0,0), rgba(0,0,0,0))' };
        if (time === TIME_VALS.evening) return { filter: 'brightness(0.78) sepia(0.24) saturate(1.18)', tint: 'linear-gradient(180deg, rgba(255,110,60,0.2), rgba(45,20,60,0.34))' };
        if (!outdoor && light === LIGHT_VALS.on) return { filter: 'brightness(0.76) sepia(0.12) contrast(1.05)', tint: 'linear-gradient(180deg, rgba(255,215,150,0.1), rgba(15,15,30,0.36))' };
        return { filter: 'brightness(0.42) saturate(0.78) contrast(1.08)', tint: 'linear-gradient(180deg, rgba(12,18,45,0.52), rgba(6,8,22,0.7))' };
    }

    function getSpriteFilter(loc, time, light) {
        const outdoor = isOutdoorLoc(loc);
        if (time === TIME_VALS.morning) return light === LIGHT_VALS.off && !outdoor ? 'brightness(0.92) saturate(0.96)' : 'brightness(1.02) saturate(1.03)';
        if (time === TIME_VALS.day) return light === LIGHT_VALS.off && !outdoor ? 'brightness(0.86) saturate(0.94)' : 'brightness(0.96) saturate(0.96)';
        if (time === TIME_VALS.evening) return light === LIGHT_VALS.off && !outdoor ? 'brightness(0.7) sepia(0.15) saturate(1.05)' : 'brightness(0.92) sepia(0.1) saturate(1.08)';
        if (!outdoor && light === LIGHT_VALS.on) return 'brightness(0.9) sepia(0.06)';
        return 'brightness(0.74) saturate(0.88)';
    }

    function getGradientFallback(loc, time) {
        const gradients = cfg.bgGradients && typeof cfg.bgGradients === 'object' ? cfg.bgGradients : {};
        const locKey = normalizeKey(loc);
        const pal = (hasOwn(gradients, loc) ? gradients[loc] : (hasOwn(gradients, locKey) ? gradients[locKey] : null))
            || (hasOwn(gradients, 'default') ? gradients.default : null)
            || {
                morning: 'linear-gradient(180deg, #4b556f 0%, #8a7c7b 55%, #2b3042 100%)',
                day: 'linear-gradient(180deg, #2b3242 0%, #3a4257 50%, #1e2330 100%)',
                evening: 'linear-gradient(180deg, #3c2b43 0%, #7d4a50 52%, #1d1a2c 100%)',
                night: 'linear-gradient(180deg, #0a0d16 0%, #141a29 55%, #070a11 100%)'
            };
        if (time === TIME_VALS.night) return pal.night || pal.day;
        if (time === TIME_VALS.evening) return pal.evening || pal.night || pal.day;
        if (time === TIME_VALS.morning) return pal.morning || pal.day;
        return pal.day;
    }

    function applyBgStyle(bgImage, bgFilter, key) {
        const $bg1 = $('#bg1');
        if ($bg1.length === 0) return;
        if ($bg1.attr(BG_OWNER_ATTR) === ID && $bg1.attr(BG_KEY_ATTR) === key) return;
        $bg1
            .removeAttr(LEGACY_BG_ATTR)
            .attr(BG_OWNER_ATTR, ID)
            .attr(BG_KEY_ATTR, key)
            .css({
                'background-image': bgImage,
                'background-size': 'cover',
                'background-position': 'center',
                'background-repeat': 'no-repeat',
                'filter': bgFilter,
                'transition': 'filter 1.2s ease-in-out'
            });
    }

    function resetBgIfOwned() {
        const $bg1 = $('#bg1');
        if ($bg1.length === 0) return;
        const owner = $bg1.attr(BG_OWNER_ATTR);
        if (owner === ID || (!owner && $bg1.attr(LEGACY_BG_ATTR))) {
            $bg1
                .removeAttr(BG_OWNER_ATTR)
                .removeAttr(BG_KEY_ATTR)
                .removeAttr(LEGACY_BG_ATTR)
                .css({
                    'background-image': '',
                    'background-size': '',
                    'background-position': '',
                    'background-repeat': '',
                    'filter': '',
                    'transition': ''
                });
        }
    }

    function clearFxIfOwned(removeEl) {
        $(`#${LEGACY_FX_ID}`).remove();
        const $fx = $(`#${SHARED_FX_ID}`);
        if ($fx.length === 0) return;
        if ($fx.attr('data-vn-owner') === ID) {
            if (removeEl) {
                $fx.remove();
            } else {
                $fx.removeClass('fx-warm fx-hot fx-panic fx-morning fx-night').removeAttr('data-vn-owner');
            }
        }
    }

    function clearStageAndFx(resetBg) {
        clearTimeout(pulseTimer);
        pulseTimer = null;
        $(`#${STAGE_ID}`).remove();
        clearFxIfOwned(true);
        if (resetBg) resetBgIfOwned();
        lastValidScene = null;
        lastMood = '';
    }

    function sweepOrphanStages(isGroup) {
        const $allStages = $('[data-vn-stage="1"], [id$="-sprite-stage"]');
        if ($allStages && typeof $allStages.each === 'function') {
            $allStages.each((_, node) => {
                if (!node || node.id === STAGE_ID) return;
                const owner = node.getAttribute('data-vn-owner') || String(node.id || '').replace(/-sprite-stage$/, '');
                if (!isGroup || !owner || !hasOwn(registry.instances, owner)) {
                    $(node).remove();
                }
            });
        }
        if (!isGroup) {
            const $allStyles = $('style[data-vn-style], style[id$="-visual-styles"], style[id$="-visual-styles-v2"], style[id$="-visual-styles-v3"], style[id$="-visual-styles-v4"], style[id$="-visual-styles-v5"]');
            if ($allStyles && typeof $allStyles.each === 'function') {
                $allStyles.each((_, node) => {
                    if (!node || node.id === STYLE_ID) return;
                    const owner = node.getAttribute('data-vn-style') || String(node.id || '').replace(/-visual-styles(?:-v\d+)?$/, '');
                    if (!owner || owner !== ID) {
                        $(node).remove();
                    }
                });
            }
        }
    }

    function ensureVisualStyles() {
        $(`#${ID}-visual-styles, #${ID}-visual-styles-v2, #${ID}-visual-styles-v3, #${ID}-visual-styles-v4, #${STYLE_ID}`).remove();
        $('head').append(`
            <style id="${STYLE_ID}" data-vn-style="${ID}">
                #${STAGE_ID} {
                    --sprite-base-x: -50%;
                    --sprite-scale: 1;
                    --sprite-filter: none;
                    position: fixed;
                    top: ${DESK_TOP}vh;
                    top: ${DESK_TOP}dvh;
                    bottom: auto;
                    left: 50%;
                    right: auto;
                    height: ${DESK_H}vh;
                    height: ${DESK_H}dvh;
                    width: min(62vw, 90vh);
                    width: min(62vw, 90dvh);
                    pointer-events: none;
                    z-index: 5;
                    transform-origin: bottom center;
                    transform: translateX(var(--sprite-base-x)) scale(var(--sprite-scale));
                    filter: var(--sprite-filter) drop-shadow(0 8px 22px rgba(20, 26, 42, 0.24));
                    transition: left 0.45s ease-in-out, filter 0.6s ease-in-out, opacity 0.45s ease-in-out;
                    opacity: 0.98;
                    animation: ${ID}IdleBreath 4.8s ease-in-out infinite;
                }
                #${STAGE_ID}.slot-left {
                    left: 24%;
                    width: min(44vw, 72vh);
                    width: min(44vw, 72dvh);
                }
                #${STAGE_ID}.slot-center {
                    left: 50%;
                    width: min(38vw, 68vh);
                    width: min(38vw, 68dvh);
                }
                #${STAGE_ID}.slot-right {
                    left: 76%;
                    width: min(44vw, 72vh);
                    width: min(44vw, 72dvh);
                }
                #${STAGE_ID}.slot-trio.slot-left {
                    left: 18%;
                    width: min(34vw, 66vh);
                    width: min(34vw, 66dvh);
                }
                #${STAGE_ID}.slot-trio.slot-center {
                    left: 50%;
                    width: min(34vw, 66vh);
                    width: min(34vw, 66dvh);
                }
                #${STAGE_ID}.slot-trio.slot-right {
                    left: 82%;
                    width: min(34vw, 66vh);
                    width: min(34vw, 66dvh);
                }
                #${STAGE_ID}.is-speaking {
                    z-index: 6;
                    opacity: 1;
                }
                #${STAGE_ID}.is-dimmed {
                    z-index: 4;
                    opacity: 0.88;
                    filter: brightness(0.74) saturate(0.85) var(--sprite-filter) drop-shadow(0 6px 16px rgba(15, 20, 35, 0.2));
                }
                #${STAGE_ID} .vn-layer {
                    position: absolute;
                    inset: 0;
                    background-size: auto 100%;
                    background-repeat: no-repeat;
                    background-position: bottom center;
                    opacity: 0;
                    transition: opacity 0.28s ease-in-out;
                }
                #${STAGE_ID} .vn-slot-a,
                #${STAGE_ID} .vn-slot-b {
                    z-index: 1;
                }
                #${STAGE_ID} .vn-outfit-layer {
                    pointer-events: none;
                }
                #${STAGE_ID}.slot-left .vn-layer,
                #${STAGE_ID}.slot-center .vn-layer,
                #${STAGE_ID}.slot-right .vn-layer,
                #${STAGE_ID}.slot-multi .vn-layer {
                    background-size: contain;
                }
                #${STAGE_ID} .vn-layer.is-active { opacity: 1; }
                @media (max-width: 768px) {
                    #${STAGE_ID} {
                        --sprite-base-x: -50%;
                        top: ${MOB_TOP}vh;
                        top: ${MOB_TOP}dvh;
                        bottom: auto;
                        left: 50%;
                        right: auto;
                        height: ${MOB_H}vh;
                        height: ${MOB_H}dvh;
                        width: 100vw;
                        z-index: 5;
                    }
                    #${STAGE_ID} .vn-layer {
                        background-size: auto 100%;
                        background-position: bottom center;
                    }
                    #${STAGE_ID}.slot-left .vn-layer,
                    #${STAGE_ID}.slot-center .vn-layer,
                    #${STAGE_ID}.slot-right .vn-layer,
                    #${STAGE_ID}.slot-multi .vn-layer {
                        background-size: contain;
                    }
                    #${STAGE_ID}.slot-left {
                        left: 24%;
                        width: 56vw;
                    }
                    #${STAGE_ID}.slot-right {
                        left: 76%;
                        width: 56vw;
                    }
                    #${STAGE_ID}.slot-trio.slot-left {
                        left: 18%;
                        width: 48vw;
                    }
                    #${STAGE_ID}.slot-trio.slot-center {
                        left: 50%;
                        width: 48vw;
                    }
                    #${STAGE_ID}.slot-trio.slot-right {
                        left: 82%;
                        width: 48vw;
                    }
                }
                @keyframes ${ID}IdleBreath {
                    0%, 100% { transform: translate(var(--sprite-base-x), 0px) scale(var(--sprite-scale)); }
                    50% { transform: translate(var(--sprite-base-x), -2px) scale(calc(var(--sprite-scale) * 1.005), calc(var(--sprite-scale) * 1.012)); }
                }
                @keyframes ${ID}MoodPulse {
                    0% { transform: translate(var(--sprite-base-x), 0px) scale(var(--sprite-scale)); }
                    40% { transform: translate(var(--sprite-base-x), -6px) scale(calc(var(--sprite-scale) * 1.022)); }
                    100% { transform: translate(var(--sprite-base-x), 0px) scale(var(--sprite-scale)); }
                }
                @keyframes ${ID}PanicShake {
                    0%, 100% { transform: translate(var(--sprite-base-x), 0px) scale(calc(var(--sprite-scale) * 1.01)); }
                    25% { transform: translate(calc(var(--sprite-base-x) - 3px), -2px) scale(calc(var(--sprite-scale) * 1.015)); }
                    75% { transform: translate(calc(var(--sprite-base-x) + 3px), -1px) scale(calc(var(--sprite-scale) * 1.015)); }
                }
                @keyframes ${ID}AngryTense {
                    0%, 100% { transform: translate(var(--sprite-base-x), 0px) scale(calc(var(--sprite-scale) * 1.02)); }
                    45% { transform: translate(var(--sprite-base-x), -3px) scale(calc(var(--sprite-scale) * 1.032)); }
                }
                @keyframes ${ID}ShyShift {
                    0%, 100% { transform: translate(var(--sprite-base-x), 0px) scale(var(--sprite-scale)); }
                    50% { transform: translate(calc(var(--sprite-base-x) + 3px), 2px) scale(calc(var(--sprite-scale) * 0.996)); }
                }
                @keyframes ${ID}SleepySlump {
                    0%, 100% { transform: translate(var(--sprite-base-x), 6px) scale(var(--sprite-scale)); }
                    50% { transform: translate(var(--sprite-base-x), 9px) scale(calc(var(--sprite-scale) * 0.995)); }
                }
                #${STAGE_ID}.is-panic { animation: ${ID}PanicShake 0.65s ease-in-out infinite; }
                #${STAGE_ID}.is-angry { animation: ${ID}AngryTense 2.6s ease-in-out infinite; }
                #${STAGE_ID}.is-shy { animation: ${ID}ShyShift 4.2s ease-in-out infinite; }
                #${STAGE_ID}.is-sleepy { animation: ${ID}SleepySlump 6.2s ease-in-out infinite; }
                #${STAGE_ID}.is-pulse { animation: ${ID}MoodPulse 0.36s ease-out 1; }
                #${SHARED_FX_ID} {
                    position: fixed;
                    inset: 0;
                    pointer-events: none;
                    z-index: 7;
                    opacity: 0;
                    transition: opacity 0.8s ease;
                }
                #${SHARED_FX_ID}.fx-warm {
                    opacity: 0.42;
                    background: radial-gradient(circle at center, transparent 58%, rgba(255, 145, 170, 0.26) 100%);
                }
                #${SHARED_FX_ID}.fx-hot {
                    opacity: 0.38;
                    background: radial-gradient(circle at center, transparent 55%, rgba(255, 155, 95, 0.24) 100%);
                }
                #${SHARED_FX_ID}.fx-panic {
                    opacity: 0.38;
                    background: radial-gradient(circle at center, transparent 56%, rgba(120, 165, 255, 0.25) 100%);
                }
                #${SHARED_FX_ID}.fx-morning {
                    opacity: 0.34;
                    background: linear-gradient(128deg, rgba(255, 224, 175, 0.28) 0%, rgba(255, 210, 150, 0.08) 38%, transparent 66%);
                }
                #${SHARED_FX_ID}.fx-night {
                    opacity: 0.45;
                    background: radial-gradient(circle at center, transparent 48%, rgba(10, 16, 38, 0.55) 100%);
                }
                @media (prefers-reduced-motion: reduce) {
                    #${STAGE_ID}, #${STAGE_ID} .vn-layer, #${SHARED_FX_ID}, #bg1[${BG_OWNER_ATTR}="${ID}"] {
                        animation: none !important;
                        transition: none !important;
                    }
                }
            </style>
        `);
    }

    function resolveSpriteFile(mood, pose) {
        const sitFallback = SITTING_SPRITE || DEFAULT_SPRITE;
        if (mood === DEFAULT_MOOD) return pose === POSE_VALS.sit ? sitFallback : DEFAULT_SPRITE;
        const moodMap = cfg.moodToSprite;
        if (hasOwn(moodMap, mood) && moodMap[mood]) return moodMap[mood];
        return pose === POSE_VALS.sit ? sitFallback : DEFAULT_SPRITE;
    }

    function matchesMyName(raw) {
        const cur = String(raw || '')
            .replace(/\.(png|jpe?g|webp|svg)$/i, '')
            .trim()
            .toLowerCase();
        if (!cur) return false;
        return MATCH_NAMES.some((n) => {
            if (n.length <= 3) {
                return new RegExp(`(^|[^a-zа-яё0-9])${escapeRegExp(n)}([^a-zа-яё0-9]|$)`, 'i').test(cur);
            }
            return cur.includes(n);
        });
    }

    function getStContext() {
        try {
            const st = sharedWindow.SillyTavern || localWindow.SillyTavern;
            return st?.getContext?.() || null;
        } catch {
            return null;
        }
    }

    function unregisterFromGroups() {
        for (const gid of Object.keys(registry.groups)) {
            const bucket = registry.groups[gid];
            if (bucket && hasOwn(bucket, ID)) {
                delete bucket[ID];
                if (Object.keys(bucket).length === 0) delete registry.groups[gid];
            }
        }
        currentGroupId = null;
    }

    function computeGroupSlot(groupId, myIdx, members) {
        const gid = String(groupId);
        if (currentGroupId && currentGroupId !== gid) {
            unregisterFromGroups();
        }
        currentGroupId = gid;

        const bucket = registry.groups[gid] || (registry.groups[gid] = Object.create(null));
        const isNewEntry = !hasOwn(bucket, ID);
        bucket[ID] = { id: ID, memberIdx: myIdx };

        // Вычищаем устаревшие записи, которых больше нет в группе или инстансе
        for (const peerId of Object.keys(bucket)) {
            const peer = bucket[peerId];
            if (!hasOwn(registry.instances, peerId) || !peer || peer.memberIdx < 0 || peer.memberIdx >= members.length) {
                delete bucket[peerId];
            }
        }

        const activeList = Object.values(bucket).sort((a, b) => (a.memberIdx - b.memberIdx) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        if (isNewEntry && activeList.length > 1) {
            for (const peer of activeList) {
                if (peer.id !== ID && typeof registry.instances[peer.id]?.onRosterChange === 'function') {
                    registry.instances[peer.id].onRosterChange();
                }
            }
        }

        const count = activeList.length;
        const pos = activeList.findIndex((p) => p.id === ID);
        if (count <= 1 || pos === -1) return { slot: '', trio: false, inlineLeft: '', inlineWidth: '' };
        if (count === 2) return { slot: pos === 0 ? 'left' : 'right', trio: false, inlineLeft: '', inlineWidth: '' };
        if (count === 3) {
            return { slot: pos === 0 ? 'left' : (pos === 1 ? 'center' : 'right'), trio: true, inlineLeft: '', inlineWidth: '' };
        }
        const leftPct = 14 + (72 * pos) / (count - 1);
        const maxVw = Math.max(22, Math.floor(88 / count));
        return {
            slot: 'multi',
            trio: false,
            inlineLeft: `${leftPct.toFixed(1)}%`,
            inlineWidth: `min(${maxVw}vw, 62dvh)`
        };
    }

    function isMySoloActive(ctx) {
        if (typeof getCurrentCharacterName === 'function') {
            const cur = String(getCurrentCharacterName() || '').trim().toLowerCase();
            if (!cur) return false;
            return matchesMyName(cur);
        }
        if (ctx && ctx.name2 != null && String(ctx.name2).trim() !== '') {
            return matchesMyName(ctx.name2);
        }
        return true;
    }

    function getGroupState() {
        const ctx = getStContext();
        if (!ctx?.groupId) {
            unregisterFromGroups();
            return { isGroup: false, active: isMySoloActive(ctx), slot: '', trio: false, inlineLeft: '', inlineWidth: '', members: [] };
        }
        const grp = (ctx.groups || []).find((g) => String(g.id) === String(ctx.groupId));
        const members = Array.isArray(grp?.members) ? grp.members : [];
        const myIdx = members.findIndex((m) => matchesMyName(m));
        if (myIdx === -1) {
            unregisterFromGroups();
            return { isGroup: true, active: false, slot: '', trio: false, inlineLeft: '', inlineWidth: '', members };
        }
        const slotInfo = computeGroupSlot(ctx.groupId, myIdx, members);
        return { isGroup: true, active: true, ...slotInfo, members };
    }

    function getMessageSpeaker($el) {
        return String($el.attr('ch_name') || $el.find('.name_text').first().text() || '').trim();
    }

    async function renderSprite($stage, sprFile, sprUrl, isStale) {
        const baseKey = sprFile.replace(/\.(png|jpe?g|webp|svg)$/i, '');
        const layerDef = hasOwn(cfg.layers, baseKey) ? cfg.layers[baseKey] : null;
        if (Array.isArray(layerDef) && layerDef.length > 0) {
            if ($stage.attr('data-spr') === sprFile && $stage.attr('data-spr-mode') === 'layers') return true;
            const resolvedLayers = await Promise.all(
                layerDef.map(async (l) => {
                    if (!l || !l.file) return null;
                    const url = await checkAssetExists('spr', l.file);
                    if (!url) return null;
                    const ok = await loadAndDecodeImage(url);
                    if (!ok) {
                        brokenManifestUrls.set(url, Date.now());
                        return null;
                    }
                    return { l, url };
                })
            );
            if (isStale()) return false;
            const validLayers = resolvedLayers.filter(Boolean);
            if (validLayers.length === 0) return false;

            $stage.attr('data-spr', sprFile).attr('data-spr-url', sprUrl).attr('data-spr-mode', 'layers').empty();
            for (const { l, url } of validLayers) {
                const $l = $('<div>', { class: 'vn-layer is-active' }).css({
                    'background-image': cssUrl(url),
                    'transform-origin': l.origin || 'bottom center',
                    'animation': l.animation || 'none',
                    'z-index': l.z ?? 1
                });
                $stage.append($l);
            }
            return true;
        }

        // Обычный одиночный спрайт с плавным A/B кроссфейдом (ждём decode до переключения)
        let $a = $stage.find('.vn-slot-a');
        let $b = $stage.find('.vn-slot-b');
        if ($a.length > 0 && $b.length > 0 && $stage.attr('data-spr-mode') === 'single' &&
            $stage.attr('data-spr') === sprFile && $stage.attr('data-spr-url') === sprUrl) {
            return true;
        }

        const decoded = await loadAndDecodeImage(sprUrl);
        if (isStale()) return false;
        if (!decoded) {
            brokenManifestUrls.set(sprUrl, Date.now());
            return false;
        }

        if ($a.length === 0 || $b.length === 0 || $stage.attr('data-spr-mode') !== 'single') {
            $stage.find('.vn-layer').not('.vn-outfit-layer').remove();
            $a = $('<div>', { class: 'vn-layer vn-slot-a' });
            $b = $('<div>', { class: 'vn-layer vn-slot-b' });
            $stage.prepend($a, $b);
            activeSlot = 0;
            $a.css('background-image', cssUrl(sprUrl)).addClass('is-active');
            $stage.attr('data-spr', sprFile).attr('data-spr-url', sprUrl).attr('data-spr-mode', 'single');
            return true;
        }

        const $next = activeSlot === 0 ? $b : $a;
        const $prev = activeSlot === 0 ? $a : $b;
        $next.css('background-image', cssUrl(sprUrl)).addClass('is-active');
        $prev.removeClass('is-active');
        activeSlot = activeSlot === 0 ? 1 : 0;
        $stage.attr('data-spr', sprFile).attr('data-spr-url', sprUrl).attr('data-spr-mode', 'single');
        return true;
    }

    async function syncOutfitLayers($stage, activeLayers, isStale) {
        if (!$stage || $stage.length === 0) return;
        const keepIds = new Set();
        for (const layer of activeLayers) {
            const url = await checkAssetExists('spr', layer.file);
            if (isStale()) return;
            if (!url) continue;
            const decoded = await loadAndDecodeImage(url);
            if (isStale()) return;
            if (!decoded) {
                brokenManifestUrls.set(url, Date.now());
                continue;
            }
            keepIds.add(layer.id);
            let $el = $stage.find('.vn-outfit-layer').filter((_, n) => n.getAttribute('data-outfit-id') === layer.id);
            if ($el.length === 0) {
                $el = $('<div>', { class: 'vn-layer vn-outfit-layer', 'data-outfit-id': layer.id });
                $stage.append($el);
            }
            if ($el.attr('data-outfit-url') !== url) {
                $el.css({ 'background-image': cssUrl(url), 'z-index': String(layer.z) }).attr('data-outfit-url', url);
            } else {
                $el.css('z-index', String(layer.z));
            }
            $el.addClass('is-active');
        }
        $stage.find('.vn-outfit-layer').each((_, n) => {
            const oid = n.getAttribute('data-outfit-id');
            if (!keepIds.has(oid)) {
                $(n).removeClass('is-active');
            }
        });
    }

    async function readMessageRawText($el, isStale) {
        let rawText = $el.find('.mes_text').text() || '';
        const rawAttr = $el.attr('mesid');
        const rawId = rawAttr != null && String(rawAttr).trim() !== '' ? Number(rawAttr) : NaN;
        if (Number.isInteger(rawId) && rawId >= 0 && typeof getChatMessages === 'function') {
            try {
                const msg = await getChatMessages(rawId);
                if (isStale()) return null;
                const chatText = msg?.[0]?.message ?? msg?.[0]?.mes;
                if (chatText != null) rawText = String(chatText);
            } catch (err) {
                console.warn(`visual_sync_${ID}: getChatMessages(${rawId}) failed:`, err?.message || err);
            }
        }
        return rawText;
    }

    function collectPreloadList(scene) {
        const moodMap = cfg.moodToSprite && typeof cfg.moodToSprite === 'object' ? cfg.moodToSprite : {};
        const moodValues = Object.values(moodMap).filter(Boolean);
        const outdoor = Boolean(scene && isOutdoorLoc(scene.loc));
        const sprs = outdoor && STREET_PREFIX
            ? [STREET_FALLBACK_SPRITE, `${STREET_PREFIX}${DEFAULT_SPRITE}`, ...moodValues.map((f) => `${STREET_PREFIX}${f}`), DEFAULT_SPRITE]
            : [DEFAULT_SPRITE, SITTING_SPRITE, ...moodValues];
        if (cfg.layers && typeof cfg.layers === 'object') {
            const allowedStems = new Set(sprs.filter(Boolean).map((f) => f.replace(RASTER_INDEXED_RE, '')));
            for (const [k, list] of Object.entries(cfg.layers)) {
                if (!allowedStems.has(k) || !Array.isArray(list)) continue;
                for (const l of list) {
                    if (l && l.file) sprs.push(l.file);
                }
            }
        }
        if (OUTFIT_LAYERS.length > 0) {
            for (const def of OUTFIT_LAYERS) {
                if (def.file) sprs.push(def.file);
                if (def.fgByMood) {
                    for (const fgFile of Object.values(def.fgByMood)) {
                        if (fgFile) sprs.push(String(fgFile));
                    }
                }
            }
        }
        if (BASE_VARIANTS.length > 0) {
            for (const b of BASE_VARIANTS) {
                sprs.push(`${b.prefix}${DEFAULT_SPRITE}`);
                for (const f of moodValues) sprs.push(`${b.prefix}${f}`);
            }
        }
        const bgs = [];
        if (scene) {
            for (const c of getBgCandidates(scene.loc, scene.time, scene.light)) {
                if (c && c.file) bgs.push(c.file);
                if (bgs.length >= 2) break;
            }
            if (cfg.fallbackBg) bgs.push(cfg.fallbackBg);
        }
        return {
            sprs: [...new Set(sprs.filter(Boolean))],
            bgs: [...new Set(bgs.filter(Boolean))]
        };
    }

    async function syncVisuals(opts) {
        if (disposed) return;
        const resetHysteresis = Boolean(opts && opts.resetHysteresis);

        try {
            const grpState = getGroupState();
            if (!grpState.active) {
                pendingReq++;
                clearTimeout(syncTimer);
                syncTimer = null;
                clearStageAndFx(!grpState.isGroup);
                return;
            }
            sweepOrphanStages(grpState.isGroup);

            if (cfg.legacyCleanup) {
                $('#mvu-sprite-container, #mvu-fx-overlay').remove();
            }

            const botMessages = $('.mes')
                .filter((_, el) => {
                    const $el = $(el);
                    return $el.attr('is_user') !== 'true' && !$el.hasClass('is_user') && $el.attr('is_system') !== 'true';
                })
                .toArray();

            if (botMessages.length === 0) {
                pendingReq++;
                clearTimeout(syncTimer);
                syncTimer = null;
                clearStageAndFx(!grpState.isGroup);
                return;
            }

            const reqId = ++pendingReq;
            const isStale = () => disposed || reqId !== pendingReq;

            await loadManifest();
            if (isStale()) return;

            const lastBotEl = $(botMessages[botMessages.length - 1]);
            const lastSpeaker = getMessageSpeaker(lastBotEl);
            const isSpeaking = grpState.isGroup
                ? Boolean(lastSpeaker && matchesMyName(lastSpeaker))
                : (!lastSpeaker || matchesMyName(lastSpeaker));

            // Читаем rawText и парсим ДО hideSceneTagInDom, чтобы не потерять тег при fallback на DOM
            const collectedTagLists = [];
            const recentMineTexts = [];
            const trackOutfitText = OUTFIT_LAYERS.length > 0 || BASE_VARIANTS.length > 0;
            let scannedMine = 0;
            let resolvedAll = false;
            for (let i = botMessages.length - 1; i >= 0; i--) {
                const $el = $(botMessages[i]);
                const speaker = getMessageSpeaker($el);
                const isMine = !grpState.isGroup || (Boolean(speaker) && matchesMyName(speaker));
                if (!isMine) continue;

                const needText = trackOutfitText && recentMineTexts.length < 12;
                const needParse = !resolvedAll && scannedMine < MAX_SCAN_MESSAGES && collectedTagLists.length < MAX_TAG_LOOKBACK;
                if (needParse || needText) {
                    const rawText = await readMessageRawText($el, isStale);
                    if (isStale()) return;
                    hideSceneTagInDom($el);
                    scannedMine++;

                    const rawTags = extractRawSceneTags(rawText);
                    let msgLoc = '';
                    if (rawTags.length > 0) {
                        const lastBody = rawTags[rawTags.length - 1];
                        const parsed = parseTagBody(lastBody, DEFAULT_SCENE);
                        if (parsed.matchedLoc) msgLoc = parsed.scene.loc;
                        if (needParse) {
                            collectedTagLists.push(rawTags);
                            if (parsed.matchedAll) resolvedAll = true;
                        }
                    }
                    if (needText) {
                        recentMineTexts.push({ text: rawText, loc: msgLoc });
                    }
                } else {
                    hideSceneTagInDom($el);
                }
            }

            let scene;
            if (collectedTagLists.length > 0) {
                const baseFallback = resetHysteresis || !lastValidScene ? DEFAULT_SCENE : lastValidScene;
                let cur = { ...DEFAULT_SCENE, ...baseFallback };
                for (let t = collectedTagLists.length - 1; t >= 0; t--) {
                    for (const body of collectedTagLists[t]) {
                        cur = parseTagBody(body, cur).scene;
                    }
                }
                scene = cur;
            } else {
                scene = resetHysteresis || !lastValidScene ? { ...DEFAULT_SCENE } : lastValidScene;
            }
            lastValidScene = scene;

            // 1. Фон (в групповом чате фон обновляет только говорящий персонаж)
            if (isSpeaking) {
                const bgCandidates = getBgCandidates(scene.loc, scene.time, scene.light);
                let matchedBg = null;
                for (const c of bgCandidates) {
                    const url = await checkAssetExists('bg', c.file);
                    if (isStale()) return;
                    if (url) { matchedBg = { url, css: c.css }; break; }
                }
                if (!matchedBg && cfg.fallbackBg) {
                    const url = await checkAssetExists('bg', cfg.fallbackBg);
                    if (isStale()) return;
                    if (url) matchedBg = { url, css: scene.time !== TIME_VALS.day };
                }
                if (matchedBg) {
                    if (matchedBg.css) {
                        const ls = getBgFilter(scene.loc, scene.time, scene.light);
                        applyBgStyle(`${ls.tint}, ${cssUrl(matchedBg.url)}`, ls.filter, `${matchedBg.url}|${ls.filter}`);
                    } else {
                        applyBgStyle(cssUrl(matchedBg.url), 'none', matchedBg.url);
                    }
                } else {
                    const grad = getGradientFallback(scene.loc, scene.time);
                    applyBgStyle(grad, 'none', grad);
                }
            }

            // 2. Спрайт (+ опциональное базовое тело, street_*-версия и слои одежды)
            const baseSprFile = resolveSpriteFile(scene.mood, scene.pose);
            const outdoor = isOutdoorLoc(scene.loc);
            const basePrefixes = resolveActiveBasePrefixes(scene, recentMineTexts);
            const basePrefixed = basePrefixes.map((p) => `${p}${baseSprFile}`);
            const candidates = outdoor
                ? [...basePrefixed, STREET_PREFIX ? `${STREET_PREFIX}${baseSprFile}` : '', STREET_FALLBACK_SPRITE, baseSprFile, SITTING_SPRITE && scene.pose === POSE_VALS.sit ? SITTING_SPRITE : '', DEFAULT_SPRITE]
                : [...basePrefixed, baseSprFile, SITTING_SPRITE && scene.pose === POSE_VALS.sit ? SITTING_SPRITE : '', DEFAULT_SPRITE];

            ensureVisualStyles();
            let $stage = $(`#${STAGE_ID}`);
            let createdStage = false;
            if ($stage.length === 0) {
                $stage = $('<div>', { id: STAGE_ID, 'data-vn-stage': '1', 'data-vn-owner': ID });
                createdStage = true;
            } else {
                $stage.attr('data-vn-stage', '1').attr('data-vn-owner', ID);
            }

            let rendered = false;
            let renderedFile = '';
            for (const f of [...new Set(candidates.filter(Boolean))]) {
                const url = await checkAssetExists('spr', f);
                if (isStale()) return;
                if (!url) continue;
                const ok = await renderSprite($stage, f, url, isStale);
                if (isStale()) return;
                if (ok) { rendered = true; renderedFile = f; break; }
            }

            if (!rendered) {
                if (!isSpeaking) clearFxIfOwned(false);
                return;
            }

            if (OUTFIT_LAYERS.length > 0) {
                const activeOutfits = resolveActiveOutfitLayers(scene, recentMineTexts);
                await syncOutfitLayers($stage, activeOutfits, isStale);
                if (isStale()) return;
            }

            const isSittingRendered = Boolean(renderedFile && ((SITTING_SPRITE && renderedFile === SITTING_SPRITE) || /sitting/i.test(renderedFile)));
            const poseScale = isSittingRendered ? 0.98 : 1.0;
            const zoomAdd = hasOwn(cfg.stageZoom, scene.stage) ? Number(cfg.stageZoom[scene.stage]) || 0 : 0;
            const groupScaleAdj = grpState.isGroup ? (isSpeaking ? 0.03 : -0.04) : 0;
            const el = $stage[0];
            if (el) {
                el.style.setProperty('--sprite-filter', getSpriteFilter(scene.loc, scene.time, scene.light));
                el.style.setProperty('--sprite-scale', String(Number((poseScale + zoomAdd + groupScaleAdj).toFixed(3))));
                el.style.left = grpState.inlineLeft || '';
                el.style.width = grpState.inlineWidth || '';
            }

            $stage.removeClass('slot-left slot-center slot-right slot-trio slot-multi is-speaking is-dimmed');
            if (grpState.isGroup && grpState.slot) {
                if (grpState.trio) $stage.addClass('slot-trio');
                $stage.addClass(`slot-${grpState.slot} ${isSpeaking ? 'is-speaking' : 'is-dimmed'}`);
            }

            if (createdStage && !$stage[0]?.parentNode) {
                $('body').append($stage);
            }

            const moodChanged = Boolean(lastMood && lastMood !== scene.mood);
            lastMood = scene.mood;
            $stage.removeClass('is-panic is-angry is-shy is-sleepy is-pulse');
            clearTimeout(pulseTimer);
            pulseTimer = null;

            if (el && (!grpState.isGroup || isSpeaking) && moodChanged && PULSE_MOODS.includes(normalizeKey(scene.mood))) {
                void el.offsetWidth;
                $stage.addClass('is-pulse');
                pulseTimer = setTimeout(() => {
                    pulseTimer = null;
                    if (!disposed) $stage.removeClass('is-pulse');
                }, 380);
            }

            const moodClass = hasOwn(cfg.moodClasses, scene.mood) ? cfg.moodClasses[scene.mood] : '';
            if (moodClass && (!grpState.isGroup || isSpeaking)) $stage.addClass(moodClass);

            if (isSpeaking) {
                $(`#${LEGACY_FX_ID}`).remove();
                let $fx = $(`#${SHARED_FX_ID}`);
                if ($fx.length === 0) {
                    $fx = $('<div>', { id: SHARED_FX_ID });
                    $('body').append($fx);
                }
                $fx.attr('data-vn-owner', ID).removeClass('fx-warm fx-hot fx-panic fx-morning fx-night');
                const fxClass = hasOwn(cfg.fxClasses, scene.mood) ? cfg.fxClasses[scene.mood] : '';
                if (fxClass) $fx.addClass(fxClass);
                else if (scene.time === TIME_VALS.morning) $fx.addClass('fx-morning');
                else if (scene.time === TIME_VALS.night && scene.light === LIGHT_VALS.off) $fx.addClass('fx-night');
            } else {
                clearFxIfOwned(false);
            }

            // Ленивый прелоад в свободное время только для текущей локации/режима (улица vs дом)
            schedulePreload(scene, isSpeaking);
        } catch (e) {
            console.error(`visual_sync_${ID} Error:`, e);
        }
    }

    function scheduleVisualSync(delay = 200, resetHysteresis = false) {
        if (disposed) return;
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
            syncTimer = null;
            syncVisuals(resetHysteresis ? { resetHysteresis: true } : undefined);
        }, delay);
    }

    function clearAllTimers() {
        clearTimeout(syncTimer);
        syncTimer = null;
        clearTimeout(pulseTimer);
        pulseTimer = null;
        cancelIdlePreload();
        for (const t of bootTimers) clearTimeout(t);
        bootTimers = [];
    }

    function bindEvent(eventName, handler) {
        if (typeof eventOn !== 'function' || !eventName) return;
        eventOn(eventName, handler);
        boundEvents.push([eventName, handler]);
    }

    function onUnload() {
        dispose();
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        pendingReq++;
        clearAllTimers();
        if (typeof localWindow.removeEventListener === 'function') {
            try { localWindow.removeEventListener('pagehide', onUnload); } catch (_) { /* ignore */ }
            try { localWindow.removeEventListener('beforeunload', onUnload); } catch (_) { /* ignore */ }
        }
        if (typeof eventRemoveListener === 'function') {
            for (const [ev, fn] of boundEvents) {
                try { eventRemoveListener(ev, fn); } catch (_) { /* ignore */ }
            }
        }
        boundEvents.length = 0;
        unregisterFromGroups();
        clearStageAndFx(true);
        $(`#${STYLE_ID}`).remove();
        if (registry.instances[ID] && registry.instances[ID].dispose === dispose) {
            delete registry.instances[ID];
        }
    }

    const handle = {
        dispose,
        onRosterChange: () => scheduleVisualSync(60, false)
    };
    registry.instances[ID] = handle;

    if (typeof localWindow.addEventListener === 'function') {
        try { localWindow.addEventListener('pagehide', onUnload); } catch (_) { /* ignore */ }
        try { localWindow.addEventListener('beforeunload', onUnload); } catch (_) { /* ignore */ }
    }

    bootTimers.push(setTimeout(() => syncVisuals(), 900));
    bootTimers.push(setTimeout(() => syncVisuals(), 2200));

    if (typeof tavern_events !== 'undefined' && typeof eventOn === 'function') {
        bindEvent(tavern_events.MESSAGE_RECEIVED, () => scheduleVisualSync(250, false));
        bindEvent(tavern_events.CHARACTER_MESSAGE_RENDERED, () => scheduleVisualSync(200, false));
        bindEvent(tavern_events.MESSAGE_SWIPED, () => scheduleVisualSync(200, true));
        bindEvent(tavern_events.MESSAGE_EDITED, () => scheduleVisualSync(200, true));
        bindEvent(tavern_events.MESSAGE_UPDATED, () => scheduleVisualSync(200, true));
        bindEvent(tavern_events.MESSAGE_DELETED, () => scheduleVisualSync(200, true));
        bindEvent(tavern_events.CHAT_CHANGED, () => {
            pendingReq++;
            clearAllTimers();
            unregisterFromGroups();
            clearStageAndFx(true);
            const st = getGroupState();
            if (st.active) {
                sweepOrphanStages(st.isGroup);
                scheduleVisualSync(500, true);
            }
        });
    }

    return handle;
}

initVisualSync({
  "id": "demo",
  "lang": "ru",
  "tagNames": [
    "Сцена",
    "Scene"
  ],
  "spriteFolder": "Demo",
  "matchNames": [
    "демо",
    "demo"
  ],
  "heightVh": 86,
  "mobileHeightVh": 60,
  "defaultSprite": "calm.svg",
  "sittingSprite": null,
  "streetFallbackSprite": null,
  "fallbackBg": "demo_room_day.svg",
  "bgExts": [
    "webp",
    "png",
    "jpg",
    "svg"
  ],
  "outdoorLocs": [
    "улица",
    "парк"
  ],
  "sharedLocMap": {
    "улица": "shared_street",
    "парк": "shared_park",
    "кафе": "shared_cafe",
    "кофейня": "shared_cafe",
    "столовая": "shared_cafe"
  },
  "defaultMood": "спокойная",
  "pulseMoods": [
    "злая",
    "смущённая",
    "ухмыляется",
    "паника"
  ],
  "defaultScene": {
    "loc": "комната",
    "time": "день",
    "light": "вкл",
    "pose": "стоит",
    "mood": "спокойная",
    "stage": "знакомство"
  },
  "locToFile": {
    "комната": "demo_room",
    "улица": "shared_street",
    "парк": "shared_park",
    "кафе": "shared_cafe"
  },
  "locRules": [
    [
      "(^|[^а-яёa-z])парк",
      "парк"
    ],
    [
      "(^|[^а-яёa-z])улиц",
      "улица"
    ],
    [
      "(^|[^а-яёa-z])(кафе|кофейн|столов)",
      "кафе"
    ],
    [
      "(^|[^а-яёa-z])(комнат|спальн|дом|гостин)",
      "комната"
    ]
  ],
  "moodRules": [
    [
      "(^|[^а-яёa-z])(ухмыл|игрив|хитр|самодоволь|флирт|насмеш|улыб)",
      "ухмыляется"
    ],
    [
      "(^|[^а-яёa-z])(смущ|красн|неловк|стесн|растер)",
      "смущённая"
    ],
    [
      "(^|[^а-яёa-z])(зл(ая|ой|ит|ишь|ость)|раздраж|обид|сердит|сердится|хмур|возмущ)",
      "злая"
    ],
    [
      "(^|[^а-яёa-z])(пани|испуг|ужас|тревог)",
      "паника"
    ],
    [
      "(^|[^а-яёa-z])(спокой|обычн|ровн|нейтрал)",
      "спокойная"
    ]
  ],
  "stageRules": [
    [
      "(^|[^а-яёa-z])близ",
      "близко"
    ],
    [
      "(^|[^а-яёa-z])довер",
      "доверие"
    ],
    [
      "(^|[^а-яёa-z])знаком",
      "знакомство"
    ]
  ],
  "moodToSprite": {
    "ухмыляется": "smug.svg",
    "смущённая": "shy.svg",
    "злая": "angry.svg",
    "паника": "angry.svg"
  },
  "moodClasses": {
    "злая": "is-angry",
    "смущённая": "is-shy",
    "паника": "is-panic"
  },
  "fxClasses": {
    "смущённая": "fx-warm",
    "паника": "fx-panic"
  },
  "stageZoom": {
    "доверие": 0.03,
    "близко": 0.05
  }
});
})();
