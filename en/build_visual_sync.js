#!/usr/bin/env node
// build_visual_sync.js (EN) — standalone bundler for ST_VN_Engine (TavernHelper).
// Supports both a single config ({ "id": "demo", ... }) and a config map ({ "char_a": { ... }, "char_b": { ... } }).
// Usage:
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
        'build_visual_sync.js — SillyTavern VN script bundler (TavernHelper)',
        '',
        'Options:',
        '  --core <path>      Path to visual_sync_core.js (default: ./visual_sync_core.js)',
        '  --config <path>    Path to config JSON (default: ./config.example.json)',
        '  --out <path>       Output file for a single config (default: ./visual_sync_<id>.js)',
        '  --out-dir <path>   Base output folder for a config map (default: script directory)',
        '  --single           Force treating the JSON file as a single config',
        '  --help, -h         Show this help'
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
        if (i + 1 >= argv.length) throw new Error(`Missing value for flag ${flag}`);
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
        else throw new Error(`Unknown argument: ${arg}`);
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
        throw new Error(`[${id}] outFile must be a relative path: ${relFile}`);
    }
    const root = path.resolve(outDir);
    const resolved = path.resolve(root, relFile);
    const rel = path.relative(root, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
        throw new Error(`[${id}] outFile escapes the output directory: ${relFile}`);
    }
    return resolved;
}

function validateConfig(id, rawCfg, seenOutFiles, nameOwners) {
    if (!ID_RE.test(id)) {
        throw new Error(`Invalid id "${id}" (use ASCII letters, digits, "_" or "-", starting with a letter)`);
    }
    if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) {
        throw new Error(`[${id}] Config must be a JSON object`);
    }
    if (rawCfg.heightVh != null) {
        if (!Number.isFinite(rawCfg.heightVh) || rawCfg.heightVh <= 0) {
            throw new Error(`[${id}] Invalid heightVh: ${rawCfg.heightVh}`);
        }
        if (rawCfg.heightVh > 98) {
            console.warn(`WARN [${id}]: heightVh=${rawCfg.heightVh} > 98 may crop the top of the sprite on desktop (DESK_TOP < 0).`);
        }
    }
    for (const key of RULE_KEYS) {
        if (rawCfg[key] === undefined) continue;
        if (!Array.isArray(rawCfg[key])) {
            throw new Error(`[${id}] ${key} must be an array of [pattern, value] pairs`);
        }
        for (const pair of rawCfg[key]) {
            if (!Array.isArray(pair) || pair.length < 2 || typeof pair[0] !== 'string') {
                throw new Error(`[${id}] Invalid rule in ${key}: ${JSON.stringify(pair)}`);
            }
            try {
                new RegExp(pair[0], 'i');
            } catch (err) {
                throw new Error(`[${id}] Invalid RegExp in ${key}: "${pair[0]}" (${err.message})`);
            }
            if (LOOKBEHIND_RE.test(pair[0])) {
                console.warn(`WARN [${id}]: RegExp in ${key} uses lookbehind (${pair[0]}), which fails on Safari/iOS < 16.4.`);
            }
        }
    }
    if (Array.isArray(rawCfg.matchNames)) {
        for (const rawName of rawCfg.matchNames) {
            const name = String(rawName || '').trim().toLowerCase();
            if (!name) continue;
            if (nameOwners.has(name) && nameOwners.get(name) !== id) {
                console.warn(`WARN [${id}]: overlapping matchNames entry "${name}" with "${nameOwners.get(name)}"`);
            }
            nameOwners.set(name, id);
        }
    }
    if (rawCfg.outFile != null && typeof rawCfg.outFile !== 'string') {
        throw new Error(`[${id}] outFile must be a string`);
    }
    if (rawCfg.mobileHeightVh != null && (!Number.isFinite(rawCfg.mobileHeightVh) || rawCfg.mobileHeightVh <= 0)) {
        throw new Error(`[${id}] Invalid mobileHeightVh: ${rawCfg.mobileHeightVh}`);
    }
    if (rawCfg.bgExts != null && (!Array.isArray(rawCfg.bgExts) || rawCfg.bgExts.length === 0)) {
        throw new Error(`[${id}] bgExts must be a non-empty array`);
    }
    if (rawCfg.defaultScene != null && (typeof rawCfg.defaultScene !== 'object' || Array.isArray(rawCfg.defaultScene))) {
        throw new Error(`[${id}] defaultScene must be a JSON object`);
    }
    if (rawCfg.stageZoom != null) {
        if (typeof rawCfg.stageZoom !== 'object' || Array.isArray(rawCfg.stageZoom)) {
            throw new Error(`[${id}] stageZoom must be a JSON object`);
        }
        for (const [k, v] of Object.entries(rawCfg.stageZoom)) {
            if (!Number.isFinite(v)) throw new Error(`[${id}] stageZoom.${k} must be a finite number`);
        }
    }
    for (const [field, reqKey] of [['outfitLayers', 'file'], ['baseVariants', 'prefix']]) {
        if (rawCfg[field] === undefined) continue;
        if (!Array.isArray(rawCfg[field])) {
            throw new Error(`[${id}] ${field} must be an array`);
        }
        for (const item of rawCfg[field]) {
            if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim() || typeof item[reqKey] !== 'string' || !item[reqKey].trim()) {
                throw new Error(`[${id}] Each entry in ${field} requires non-empty string "id" and "${reqKey}"`);
            }
            if (item.locs !== undefined && !Array.isArray(item.locs)) {
                throw new Error(`[${id}] ${field}.${item.id}.locs must be an array`);
            }
            for (const rk of ['onText', 'offText']) {
                if (item[rk] === undefined || item[rk] === null || item[rk] === '') continue;
                if (typeof item[rk] !== 'string') throw new Error(`[${id}] ${field}.${item.id}.${rk} must be a string`);
                try {
                    new RegExp(item[rk], 'giu');
                } catch (err) {
                    throw new Error(`[${id}] Invalid RegExp in ${field}.${item.id}.${rk}: "${item[rk]}" (${err.message})`);
                }
                if (LOOKBEHIND_RE.test(item[rk])) {
                    console.warn(`WARN [${id}]: ${field}.${item.id}.${rk} uses lookbehind, which fails on Safari/iOS < 16.4.`);
                }
            }
            if (field === 'outfitLayers' && item.fgByMood !== undefined && (typeof item.fgByMood !== 'object' || item.fgByMood === null || Array.isArray(item.fgByMood))) {
                throw new Error(`[${id}] outfitLayers.${item.id}.fgByMood must be an object`);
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
    if (!fs.existsSync(opts.core)) throw new Error(`Core file not found: ${opts.core}`);
    if (!fs.existsSync(opts.config)) throw new Error(`Config file not found: ${opts.config}`);

    const coreCode = stripBom(fs.readFileSync(opts.core, 'utf8')).trim();
    if (!/function\s+initVisualSync\s*\(/.test(coreCode)) {
        throw new Error(`initVisualSync() not found in core file: ${opts.core}`);
    }

    let parsed;
    try {
        parsed = JSON.parse(stripBom(fs.readFileSync(opts.config, 'utf8')));
    } catch (err) {
        throw new Error(`JSON parse error (${opts.config}): ${err.message}`);
    }

    const entries = isSingleConfig(parsed, opts.single)
        ? [[String(parsed.id || 'demo').trim(), parsed]]
        : Object.entries(parsed);

    if (entries.length === 0) {
        throw new Error('Config contains no entries to build');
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
            throw new Error(`[${id}] Duplicate output path: ${outPath}`);
        }
        seenOutFiles.add(normKey);

        const bundled = [
            `// [visual_sync_${id}] — auto-built by ST_VN_Engine (edit your config JSON and rebuild)`,
            `// [Scene: Location | Time | Light | Pose | Mood | Stage]`,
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
