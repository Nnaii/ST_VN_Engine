#!/usr/bin/env node
// run_tests.js — zero-dependency test suite for ST_VN_Engine v1.1.0
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;

function test(name, fn) {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
}

test('ru & en visual_sync_core.js compile and differ only at default LANG line', () => {
    const ru = fs.readFileSync(path.join(ROOT, 'ru', 'visual_sync_core.js'), 'utf8');
    const en = fs.readFileSync(path.join(ROOT, 'en', 'visual_sync_core.js'), 'utf8');
    new vm.Script(ru, { filename: 'ru/visual_sync_core.js' });
    new vm.Script(en, { filename: 'en/visual_sync_core.js' });
    const rl = ru.split(/\r?\n/);
    const el = en.split(/\r?\n/);
    const diffs = [];
    for (let i = 0; i < Math.max(rl.length, el.length); i++) {
        if (rl[i] !== el[i]) diffs.push(i + 1);
    }
    assert.strictEqual(diffs.length, 1, `Expected 1 diff line, got: ${diffs.join(', ')}`);
    assert.ok(rl[diffs[0] - 1].includes("'ru'"), 'RU core must default to ru');
    assert.ok(el[diffs[0] - 1].includes("'en'"), 'EN core must default to en');
});

test('v1.1.0 core features present (WebP-first, idle preload, poseScale, outfitLayers, matchedLoc, warn)', () => {
    const core = fs.readFileSync(path.join(ROOT, 'en', 'visual_sync_core.js'), 'utf8');
    assert.ok(core.includes("['webp', 'png', 'jpg']"), 'default BG_EXTS must prefer webp');
    assert.ok(core.includes('`${stem}.webp`'), 'resolveManifestUrl must try .webp first');
    assert.ok(core.includes('requestIdleCallback'), 'lazy idle preload missing');
    assert.ok(core.includes('const poseScale = isSittingRendered ? 0.98 : 1.0;'), 'honest poseScale missing');
    assert.ok(core.includes('matchedLoc: loc !== undefined'), 'matchedLoc missing');
    assert.ok(core.includes('syncOutfitLayers'), 'outfitLayers missing');
    assert.ok(core.includes('resolveActiveBasePrefixes'), 'baseVariants missing');
    assert.ok(core.includes('invalid RegExp for'), 'compileOptRe warning missing');
});

test('demo bundles match config + core without lookbehinds', () => {
    for (const lang of ['ru', 'en']) {
        const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, lang, 'config.example.json'), 'utf8'));
        assert.strictEqual(cfg.bgExts[0], 'webp', `${lang} config should prefer webp`);
        const demoJs = fs.readFileSync(path.join(ROOT, lang, 'visual_sync_demo.js'), 'utf8');
        new vm.Script(demoJs, { filename: `${lang}/visual_sync_demo.js` });
        for (const rk of ['locRules', 'moodRules', 'stageRules']) {
            for (const [pat] of cfg[rk] || []) {
                assert.strictEqual(/\(\?<[=!]/.test(pat), false, `Lookbehind found in ${lang}.${rk}: ${pat}`);
                new RegExp(pat, 'i');
            }
        }
    }
});

test('build_visual_sync.js validates valid & rejects invalid v1.1 outfitLayers regex', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stvn-test-'));
    try {
        const goodCfg = {
            id: 'tester',
            spriteFolder: 'Tester',
            outfitLayers: [{
                id: 'apron',
                file: 'outfit_apron.svg',
                z: 2,
                fgZ: 3,
                locs: ['cafe'],
                onText: '\\bputs?\\b\\s+on\\s+apron\\b',
                offText: '\\btakes?\\b\\s+off\\s+apron\\b',
                fgByMood: { soft: 'soft_hand_fg.svg' }
            }],
            baseVariants: [{ id: 'alt', prefix: 'alt_', locs: ['park'] }],
            mobileHeightVh: 58,
            stageZoom: { close: 0.05 },
            bgExts: ['webp', 'png', 'svg']
        };
        const goodPath = path.join(tmpDir, 'good.json');
        const outPath = path.join(tmpDir, 'out.js');
        fs.writeFileSync(goodPath, JSON.stringify(goodCfg), 'utf8');
        execFileSync('node', [
            path.join(ROOT, 'en', 'build_visual_sync.js'),
            '--core', path.join(ROOT, 'en', 'visual_sync_core.js'),
            '--config', goodPath,
            '--out', outPath
        ], { stdio: 'pipe' });
        assert.ok(fs.existsSync(outPath), 'Valid v1.1 build should produce output');

        const badCfg = { ...goodCfg, outfitLayers: [{ id: 'apron', file: 'a.png', onText: '[unclosed' }] };
        const badPath = path.join(tmpDir, 'bad.json');
        fs.writeFileSync(badPath, JSON.stringify(badCfg), 'utf8');
        let failed = false;
        try {
            execFileSync('node', [
                path.join(ROOT, 'en', 'build_visual_sync.js'),
                '--core', path.join(ROOT, 'en', 'visual_sync_core.js'),
                '--config', badPath,
                '--out', path.join(tmpDir, 'bad_out.js')
            ], { stdio: 'pipe' });
        } catch (_) {
            failed = true;
        }
        assert.strictEqual(failed, true, 'Invalid outfitLayers onText RegExp must fail build');
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('tools/build_manifest.js indexes neutral demo SVGs cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stvn-man-'));
    try {
        const outFile = path.join(tmpDir, 'assets_manifest.json');
        const charsDir = path.join(tmpDir, 'chars');
        fs.mkdirSync(path.join(charsDir, 'Demo'), { recursive: true });
        for (const f of fs.readdirSync(path.join(ROOT, 'demo', 'sprites'))) {
            fs.copyFileSync(path.join(ROOT, 'demo', 'sprites', f), path.join(charsDir, 'Demo', f));
        }
        execFileSync('node', [
            path.join(ROOT, 'tools', 'build_manifest.js'),
            '--bg-dir', path.join(ROOT, 'demo', 'backgrounds'),
            '--chars-dir', charsDir,
            '--out', outFile
        ], { stdio: 'pipe' });
        const man = JSON.parse(fs.readFileSync(outFile, 'utf8'));
        assert.deepStrictEqual(man.backgrounds['demo_room_day.svg'].w, 1280);
        assert.deepStrictEqual(man.backgrounds['demo_room_day.svg'].h, 720);
        assert.deepStrictEqual(man.characters.Demo['calm.svg'].w, 400);
        assert.deepStrictEqual(man.characters.Demo['outfit_apron.svg'].h, 600);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('EN/RU README outfitLayers regex examples compile and match expected phrases', () => {
    for (const [lang, onStr, offStr, negStr] of [
        ['en', 'She puts on her apron and smiles.', 'She unties her apron quickly.', 'She looks at the wall.'],
        ['ru', 'Она надела фартук и улыбнулась.', 'Она развязала фартук перед сном.', 'Она смотрит на стену.']
    ]) {
        const md = fs.readFileSync(path.join(ROOT, lang, 'README.md'), 'utf8');
        const onMatch = md.match(/"onText":\s*"([^"]+)"/);
        const offMatch = md.match(/"offText":\s*"([^"]+)"/);
        assert.ok(onMatch && offMatch, `${lang} README missing outfitLayers example`);
        const onRe = new RegExp(JSON.parse(`"${onMatch[1]}"`), 'giu');
        const offRe = new RegExp(JSON.parse(`"${offMatch[1]}"`), 'giu');
        assert.strictEqual(onRe.test(onStr), true, `${lang} onText failed: ${onStr}`);
        assert.strictEqual(offRe.test(offStr), true, `${lang} offText failed: ${offStr}`);
        onRe.lastIndex = 0; offRe.lastIndex = 0;
        assert.strictEqual(onRe.test(negStr), false, `${lang} onText false-positive: ${negStr}`);
        assert.strictEqual(offRe.test(negStr), false, `${lang} offText false-positive: ${negStr}`);
    }
});

test('demo/ST_VN_Engine_Demo.html has valid JS and includes v1.1.0 features + EN/RU switch', () => {
    const html = fs.readFileSync(path.join(ROOT, 'demo', 'ST_VN_Engine_Demo.html'), 'utf8');
    const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length >= 1, 'Demo HTML missing <script>');
    scripts.forEach((m, i) => new vm.Script(m[1], { filename: `demo_script_${i}.js` }));
    assert.ok(html.includes('outfitLayers'), 'Demo HTML must showcase outfitLayers');
    assert.ok(html.includes('lang-toggle') || html.includes('data-lang'), 'Demo HTML must include EN/RU toggle');
    assert.strictEqual(/data:image\/(?:png|jpe?g|webp);base64,/i.test(html), false, 'Demo HTML must not embed raster images');
});

console.log(`\nALL ${passed} TESTS PASSED!`);
