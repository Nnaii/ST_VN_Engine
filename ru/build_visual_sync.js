#!/usr/bin/env node
// build_visual_sync.js (RU) — автономный сборщик скрипта ST_VN_Engine для TavernHelper.
// Поддерживает один конфиг ({ "id": "demo", ... }) и карту конфигов ({ "char_a": { ... }, "char_b": { ... } }).
// Использование:
//   node build_visual_sync.js
//   node build_visual_sync.js --config my_char.json --out visual_sync_mychar.js
//   node build_visual_sync.js --core ./visual_sync_core.js --config ./configs.json --out-dir ./dist

'use strict';

const fs = require('fs');
const path = require('path');

const ID_RE = /^[a-z][a-z0-9_-]*$/i;
const LOOKBEHIND_RE = /\(\?<[=!]/;
const RULE_KEYS = ['locRules', 'moodRules', 'stageRules', 'timeRules', 'lightRules', 'poseRules'];

function printHelp() {
    console.log([
        'build_visual_sync.js — сборщик VN-скрипта для SillyTavern (TavernHelper)',
        '',
        'Параметры:',
        '  --core <path>      Путь к visual_sync_core.js (по умолчанию ./visual_sync_core.js)',
        '  --config <path>    Путь к JSON-конфигу (по умолчанию ./config.example.json)',
        '  --out <path>       Выходной файл для одиночного конфига (по умолчанию ./visual_sync_<id>.js)',
        '  --out-dir <path>   Базовая папка вывода для карты конфигов (по умолчанию текущая папка скрипта)',
        '  --single           Принудительно трактовать JSON как один конфиг',
        '  --help, -h         Показать эту справку'
    ].join('\n'));
}

function parseArgs(argv) {
    const opts = {
        core: path.join(__dirname, 'visual_sync_core.js'),
        config: path.join(__dirname, 'config.example.json'),
        out: null,
        outDir: __dirname,
        single: false,
        help: false
    };
    const needValue = (flag, i) => {
        if (i + 1 >= argv.length) throw new Error(`Пропущено значение для флага ${flag}`);
        return argv[i + 1];
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
        if (arg === '--single') { opts.single = true; continue; }
        const eqIdx = arg.indexOf('=');
        const flag = eqIdx > 0 ? arg.slice(0, eqIdx) : arg;
        const readVal = () => (eqIdx > 0 ? arg.slice(eqIdx + 1) : needValue(flag, i++));
        if (flag === '--core') opts.core = path.resolve(readVal());
        else if (flag === '--config') opts.config = path.resolve(readVal());
        else if (flag === '--out') opts.out = path.resolve(readVal());
        else if (flag === '--out-dir') opts.outDir = path.resolve(readVal());
        else throw new Error(`Неизвестный аргумент: ${arg}`);
    }
    return opts;
}

function stripBom(text) {
    return text.replace(/^\uFEFF/, '');
}

function isSingleConfig(obj, forceSingle) {
    if (forceSingle) return true;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return typeof obj.id === 'string' ||
        typeof obj.spriteFolder === 'string' ||
        (obj.locToFile && typeof obj.locToFile === 'object') ||
        (obj.moodToSprite && typeof obj.moodToSprite === 'object');
}

function resolveSafeOutPath(outDir, relFile, id) {
    if (path.isAbsolute(relFile)) {
        throw new Error(`[${id}] outFile не должен быть абсолютным путём: ${relFile}`);
    }
    const root = path.resolve(outDir);
    const resolved = path.resolve(root, relFile);
    const rel = path.relative(root, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`[${id}] outFile выходит за пределы папки вывода: ${relFile}`);
    }
    return resolved;
}

function validateConfig(id, rawCfg, seenOutFiles, nameOwners) {
    if (!ID_RE.test(id)) {
        throw new Error(`Некорректный id "${id}" (разрешены латиница, цифры, "_" и "-", начало с буквы)`);
    }
    if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) {
        throw new Error(`[${id}] Конфиг должен быть JSON-объектом`);
    }
    if (rawCfg.heightVh != null) {
        if (!Number.isFinite(rawCfg.heightVh) || rawCfg.heightVh <= 0) {
            throw new Error(`[${id}] Некорректный heightVh: ${rawCfg.heightVh}`);
        }
        if (rawCfg.heightVh > 98) {
            console.warn(`WARN [${id}]: heightVh=${rawCfg.heightVh} > 98 — на десктопе может обрезаться макушка (DESK_TOP < 0).`);
        }
    }
    for (const key of RULE_KEYS) {
        if (rawCfg[key] === undefined) continue;
        if (!Array.isArray(rawCfg[key])) {
            throw new Error(`[${id}] Поле ${key} должно быть массивом пар [pattern, value]`);
        }
        for (const pair of rawCfg[key]) {
            if (!Array.isArray(pair) || pair.length < 2 || typeof pair[0] !== 'string') {
                throw new Error(`[${id}] Некорректное правило в ${key}: ${JSON.stringify(pair)}`);
            }
            try {
                new RegExp(pair[0], 'i');
            } catch (err) {
                throw new Error(`[${id}] Невалидный RegExp в ${key}: "${pair[0]}" (${err.message})`);
            }
            if (LOOKBEHIND_RE.test(pair[0])) {
                console.warn(`WARN [${id}]: RegExp в ${key} содержит lookbehind (${pair[0]}) — не работает в Safari/iOS < 16.4.`);
            }
        }
    }
    if (Array.isArray(rawCfg.matchNames)) {
        for (const rawName of rawCfg.matchNames) {
            const name = String(rawName || '').trim().toLowerCase();
            if (!name) continue;
            if (nameOwners.has(name) && nameOwners.get(name) !== id) {
                console.warn(`WARN [${id}]: пересечение matchNames "${name}" с "${nameOwners.get(name)}"`);
            }
            nameOwners.set(name, id);
        }
    }
    if (rawCfg.outFile != null && typeof rawCfg.outFile !== 'string') {
        throw new Error(`[${id}] outFile должен быть строкой`);
    }
    if (rawCfg.mobileHeightVh != null && (!Number.isFinite(rawCfg.mobileHeightVh) || rawCfg.mobileHeightVh <= 0)) {
        throw new Error(`[${id}] Некорректный mobileHeightVh: ${rawCfg.mobileHeightVh}`);
    }
    if (rawCfg.bgExts != null && (!Array.isArray(rawCfg.bgExts) || rawCfg.bgExts.length === 0)) {
        throw new Error(`[${id}] bgExts должен быть непустым массивом`);
    }
    if (rawCfg.defaultScene != null && (typeof rawCfg.defaultScene !== 'object' || Array.isArray(rawCfg.defaultScene))) {
        throw new Error(`[${id}] defaultScene должен быть JSON-объектом`);
    }
    if (rawCfg.stageZoom != null) {
        if (typeof rawCfg.stageZoom !== 'object' || Array.isArray(rawCfg.stageZoom)) {
            throw new Error(`[${id}] stageZoom должен быть JSON-объектом`);
        }
        for (const [k, v] of Object.entries(rawCfg.stageZoom)) {
            if (!Number.isFinite(v)) throw new Error(`[${id}] stageZoom.${k} должен быть числом`);
        }
    }
    for (const [field, reqKey] of [['outfitLayers', 'file'], ['baseVariants', 'prefix']]) {
        if (rawCfg[field] === undefined) continue;
        if (!Array.isArray(rawCfg[field])) {
            throw new Error(`[${id}] Поле ${field} должно быть массивом`);
        }
        for (const item of rawCfg[field]) {
            if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim() || typeof item[reqKey] !== 'string' || !item[reqKey].trim()) {
                throw new Error(`[${id}] Каждый элемент ${field} требует непустые строковые поля "id" и "${reqKey}"`);
            }
            if (item.locs !== undefined && !Array.isArray(item.locs)) {
                throw new Error(`[${id}] ${field}.${item.id}.locs должен быть массивом`);
            }
            for (const rk of ['onText', 'offText']) {
                if (item[rk] === undefined || item[rk] === null || item[rk] === '') continue;
                if (typeof item[rk] !== 'string') throw new Error(`[${id}] ${field}.${item.id}.${rk} должен быть строкой`);
                try {
                    new RegExp(item[rk], 'giu');
                } catch (err) {
                    throw new Error(`[${id}] Невалидный RegExp в ${field}.${item.id}.${rk}: "${item[rk]}" (${err.message})`);
                }
                if (LOOKBEHIND_RE.test(item[rk])) {
                    console.warn(`WARN [${id}]: ${field}.${item.id}.${rk} содержит lookbehind — не работает в Safari/iOS < 16.4.`);
                }
            }
            if (field === 'outfitLayers' && item.fgByMood !== undefined && (typeof item.fgByMood !== 'object' || item.fgByMood === null || Array.isArray(item.fgByMood))) {
                throw new Error(`[${id}] outfitLayers.${item.id}.fgByMood должен быть объектом`);
            }
        }
    }
}

function writeFileAtomic(targetPath, content) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    try {
        fs.writeFileSync(tmpPath, content, 'utf8');
        try {
            fs.renameSync(tmpPath, targetPath);
        } catch (err) {
            if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EEXIST')) {
                fs.rmSync(targetPath, { force: true });
                fs.renameSync(tmpPath, targetPath);
            } else {
                throw err;
            }
        }
    } catch (err) {
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) { /* ignore */ }
        throw err;
    }
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }
    if (!fs.existsSync(opts.core)) throw new Error(`Файл ядра не найден: ${opts.core}`);
    if (!fs.existsSync(opts.config)) throw new Error(`Файл конфига не найден: ${opts.config}`);

    const coreCode = stripBom(fs.readFileSync(opts.core, 'utf8')).trim();
    if (!/function\s+initVisualSync\s*\(/.test(coreCode)) {
        throw new Error(`В файле ядра не найдена функция initVisualSync(): ${opts.core}`);
    }

    let parsed;
    try {
        parsed = JSON.parse(stripBom(fs.readFileSync(opts.config, 'utf8')));
    } catch (err) {
        throw new Error(`Ошибка разбора JSON (${opts.config}): ${err.message}`);
    }

    const entries = isSingleConfig(parsed, opts.single)
        ? [[String(parsed.id || 'demo').trim(), parsed]]
        : Object.entries(parsed);

    if (entries.length === 0) {
        throw new Error('В конфиге нет ни одной записи для сборки');
    }

    const seenOutFiles = new Set();
    const nameOwners = new Map();
    const artifacts = [];

    for (const [id, rawCfg] of entries) {
        validateConfig(id, rawCfg, seenOutFiles, nameOwners);
        const { outFile, ...runtimeCfg } = rawCfg;
        const fullCfg = { ...runtimeCfg, id };

        let outPath;
        if (entries.length === 1 && opts.out) {
            outPath = opts.out;
        } else {
            const relOut = outFile || `visual_sync_${id}.js`;
            outPath = resolveSafeOutPath(opts.outDir, relOut, id);
        }

        const normKey = outPath.toLowerCase();
        if (seenOutFiles.has(normKey)) {
            throw new Error(`[${id}] Дублирующийся выходной файл: ${outPath}`);
        }
        seenOutFiles.add(normKey);

        const bundled = [
            `// [visual_sync_${id}] — автосборка ST_VN_Engine (не правь вручную, пересобери из конфига)`,
            `// [Сцена: Локация | Время | Свет | Поза | Эмоция | Отношение]`,
            `(() => {`,
            coreCode,
            ``,
            `initVisualSync(${JSON.stringify(fullCfg, null, 2)});`,
            `})();`,
            ``
        ].join('\n');

        artifacts.push({ id, outPath, bundled });
    }

    for (const item of artifacts) {
        writeFileAtomic(item.outPath, item.bundled);
        const kb = (Buffer.byteLength(item.bundled, 'utf8') / 1024).toFixed(1);
        console.log(`SYNC OK → ${item.outPath} (${kb} KB)`);
    }
}

try {
    main();
} catch (err) {
    console.error(`BUILD ERROR: ${err.message}`);
    process.exit(1);
}
