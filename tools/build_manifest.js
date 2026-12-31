#!/usr/bin/env node
// build_manifest.js — генерирует assets_manifest.json для SillyTavern (PNG / JPEG / WebP / SVG).
// Generates assets_manifest.json with real image dimensions (w x h) and mtime for cache-busting.

'use strict';

const fs = require('fs');
const path = require('path');

const IMG_EXT = /\.(png|jpe?g|webp|svg)$/i;
const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));

function printHelp(stream) {
    const lines = [
        'build_manifest.js — generate assets_manifest.json for SillyTavern VN sprites & backgrounds',
        'Генератор assets_manifest.json для фонов и спрайтов SillyTavern (PNG / JPEG / WebP / SVG).',
        '',
        'Usage / Использование:',
        '  node build_manifest.js --st-root "/path/to/SillyTavern"',
        '  node build_manifest.js --bg-dir "./backgrounds" --chars-dir "./characters" --out "./assets_manifest.json"',
        '',
        'Options / Параметры:',
        '  --st-root <path>     SillyTavern root directory (env: ST_ROOT)',
        '  --bg-dir <path>      Backgrounds directory (env: ST_BG_DIR)',
        '                       Default: <st-root>/public/img/backgrounds',
        '  --chars-dir <path>   Characters sprites directory (env: ST_CHARS_DIR)',
        '                       Default: <st-root>/data/default-user/characters',
        '  --out <path>         Output JSON manifest path (env: ST_MANIFEST_OUT)',
        '                       Default: <st-root>/public/img/assets_manifest.json',
        '  --allow-empty        Write an empty manifest if neither bg-dir nor chars-dir exists',
        '  -h, --help           Show this help / Показать справку',
        ''
    ];
    stream.write(lines.join('\n'));
}

function parseArgs(argv) {
    const opts = {
        stRoot: process.env.ST_ROOT || null,
        bgDir: process.env.ST_BG_DIR || null,
        charsDir: process.env.ST_CHARS_DIR || null,
        outFile: process.env.ST_MANIFEST_OUT || null,
        allowEmpty: false,
        help: false
    };

    const flagMap = {
        '--st-root': 'stRoot',
        '--bg-dir': 'bgDir',
        '--chars-dir': 'charsDir',
        '--out': 'outFile'
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '-h' || arg === '--help') {
            opts.help = true;
            continue;
        }
        if (arg === '--allow-empty') {
            opts.allowEmpty = true;
            continue;
        }

        const eqIdx = arg.indexOf('=');
        const key = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
        const prop = Object.prototype.hasOwnProperty.call(flagMap, key) ? flagMap[key] : null;
        if (!prop) {
            throw new Error(`Unknown option: ${arg}`);
        }

        let val;
        if (eqIdx >= 0) {
            val = arg.slice(eqIdx + 1);
        } else {
            if (i + 1 >= argv.length) {
                throw new Error(`Missing value for option: ${key}`);
            }
            val = argv[++i];
        }
        if (!val) {
            throw new Error(`Empty value for option: ${key}`);
        }
        opts[prop] = val;
    }

    if (opts.help) return opts;

    if (!opts.bgDir && opts.stRoot) {
        opts.bgDir = path.join(opts.stRoot, 'public', 'img', 'backgrounds');
    }
    if (!opts.charsDir && opts.stRoot) {
        opts.charsDir = path.join(opts.stRoot, 'data', 'default-user', 'characters');
    }
    if (!opts.outFile && opts.stRoot) {
        opts.outFile = path.join(opts.stRoot, 'public', 'img', 'assets_manifest.json');
    }

    if (!opts.bgDir && !opts.charsDir) {
        throw new Error('Specify --st-root (or ST_ROOT env) or at least one of --bg-dir / --chars-dir.');
    }
    if (!opts.outFile) {
        throw new Error('Specify --out (or --st-root) for the output manifest path.');
    }

    return opts;
}

function stableCompare(a, b) {
    return a < b ? -1 : (a > b ? 1 : 0);
}

function readSlice(fd, offset, length, fileSize) {
    if (offset < 0 || offset >= fileSize || length <= 0) return Buffer.alloc(0);
    const toRead = Math.min(length, fileSize - offset);
    const buf = Buffer.allocUnsafe(toRead);
    const bytesRead = fs.readSync(fd, buf, 0, toRead, offset);
    return bytesRead < toRead ? buf.subarray(0, bytesRead) : buf;
}

function parseTiffOrientation(tiff) {
    if (tiff.length < 8) return 1;
    const isLE = tiff[0] === 0x49 && tiff[1] === 0x49;
    const isBE = tiff[0] === 0x4d && tiff[1] === 0x4d;
    if (!isLE && !isBE) return 1;

    const readU16 = (off) => (isLE ? tiff.readUInt16LE(off) : tiff.readUInt16BE(off));
    const readU32 = (off) => (isLE ? tiff.readUInt32LE(off) : tiff.readUInt32BE(off));

    if (readU16(2) !== 0x002a) return 1;
    const ifdOff = readU32(4);
    if (ifdOff < 8 || ifdOff + 2 > tiff.length) return 1;

    const count = readU16(ifdOff);
    for (let i = 0; i < count; i++) {
        const entryOff = ifdOff + 2 + i * 12;
        if (entryOff + 12 > tiff.length) break;
        if (readU16(entryOff) !== 0x0112) continue;
        const type = readU16(entryOff + 2);
        const numValues = readU32(entryOff + 4);
        if (type !== 3 || numValues < 1) return 1;
        return readU16(entryOff + 8);
    }
    return 1;
}

function applyExifOrientation(size, orientation) {
    if (!size) return null;
    if (orientation >= 5 && orientation <= 8) {
        return { w: size.h, h: size.w };
    }
    return size;
}

function readPngSize(fd, fileSize) {
    const head = readSlice(fd, 0, 24, fileSize);
    if (head.length < 24) return null;
    if (
        head[0] !== 0x89 || head[1] !== 0x50 || head[2] !== 0x4e || head[3] !== 0x47 ||
        head[4] !== 0x0d || head[5] !== 0x0a || head[6] !== 0x1a || head[7] !== 0x0a
    ) {
        return null;
    }
    const ihdrLen = head.readUInt32BE(8);
    const chunkType = head.toString('ascii', 12, 16);
    if (ihdrLen !== 13 || chunkType !== 'IHDR') return null;
    const w = head.readUInt32BE(16);
    const h = head.readUInt32BE(20);
    if (w <= 0 || h <= 0 || w > 0x7fffffff || h > 0x7fffffff) return null;
    return { w, h };
}

function isJpegSofMarker(marker) {
    return (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 && // DHT
        marker !== 0xc8 && // JPG
        marker !== 0xcc    // DAC
    );
}

function readJpegSize(fd, fileSize) {
    const soi = readSlice(fd, 0, 2, fileSize);
    if (soi.length < 2 || soi[0] !== 0xff || soi[1] !== 0xd8) return null;

    let offset = 2;
    let orientation = 1;
    let steps = 0;
    const maxSteps = 4096;

    while (offset < fileSize && steps++ < maxSteps) {
        const bBuf = readSlice(fd, offset, 1, fileSize);
        if (bBuf.length < 1) break;
        if (bBuf[0] !== 0xff) {
            // Skip stray non-marker byte safely
            offset += 1;
            continue;
        }

        // Consume any repeated 0xFF fill bytes
        let marker = 0xff;
        while (marker === 0xff && offset + 1 < fileSize) {
            offset += 1;
            const mBuf = readSlice(fd, offset, 1, fileSize);
            if (mBuf.length < 1) return null;
            marker = mBuf[0];
        }
        offset += 1;

        if (marker === 0xff) break;
        // Byte stuffing or standalone markers with no length field
        if (
            marker === 0x00 ||
            marker === 0x01 || // TEM
            marker === 0xd8 || // SOI
            (marker >= 0xd0 && marker <= 0xd7) // RST0..RST7
        ) {
            continue;
        }
        // EOI or SOS (image scan data follows)
        if (marker === 0xd9 || marker === 0xda) {
            break;
        }

        const lenBuf = readSlice(fd, offset, 2, fileSize);
        if (lenBuf.length < 2) break;
        const len = lenBuf.readUInt16BE(0);
        if (len < 2) break;

        const segEnd = offset + len;
        if (segEnd > fileSize) break;

        if (marker === 0xe1 && len >= 14) {
            const app1 = readSlice(fd, offset + 2, Math.min(len - 2, 65536), fileSize);
            if (app1.length >= 14 && app1.toString('ascii', 0, 6) === 'Exif\0\0') {
                orientation = parseTiffOrientation(app1.subarray(6));
            }
        } else if (isJpegSofMarker(marker)) {
            if (len < 7) break;
            const sof = readSlice(fd, offset + 2, 5, fileSize);
            if (sof.length < 5) break;
            const h = sof.readUInt16BE(1);
            const w = sof.readUInt16BE(3);
            if (w <= 0 || h <= 0) return null;
            return applyExifOrientation({ w, h }, orientation);
        }

        offset = segEnd;
    }

    return null;
}

function readWebpSize(fd, fileSize) {
    const head = readSlice(fd, 0, 12, fileSize);
    if (head.length < 12) return null;
    if (head.toString('ascii', 0, 4) !== 'RIFF' || head.toString('ascii', 8, 12) !== 'WEBP') {
        return null;
    }

    let offset = 12;
    let size = null;
    let orientation = 1;
    let chunks = 0;

    while (offset + 8 <= fileSize && chunks++ < 256) {
        const ch = readSlice(fd, offset, 8, fileSize);
        if (ch.length < 8) break;
        const fourCC = ch.toString('ascii', 0, 4);
        const chunkSize = ch.readUInt32LE(4);
        const payloadOff = offset + 8;
        const paddedSize = chunkSize + (chunkSize & 1);
        const nextOff = payloadOff + paddedSize;

        if (payloadOff + chunkSize > fileSize) break;

        if (!size && fourCC === 'VP8X' && chunkSize >= 10) {
            const p = readSlice(fd, payloadOff, 10, fileSize);
            if (p.length >= 10) {
                const w = 1 + p.readUIntLE(4, 3);
                const h = 1 + p.readUIntLE(7, 3);
                if (w > 0 && h > 0) size = { w, h };
            }
        } else if (!size && fourCC === 'VP8 ' && chunkSize >= 10) {
            const p = readSlice(fd, payloadOff, 10, fileSize);
            // Keyframe bit must be 0 and start code must be 9D 01 2A
            if (
                p.length >= 10 &&
                (p[0] & 1) === 0 &&
                p[3] === 0x9d && p[4] === 0x01 && p[5] === 0x2a
            ) {
                const w = p.readUInt16LE(6) & 0x3fff;
                const h = p.readUInt16LE(8) & 0x3fff;
                if (w > 0 && h > 0) size = { w, h };
            }
        } else if (!size && fourCC === 'VP8L' && chunkSize >= 5) {
            const p = readSlice(fd, payloadOff, 5, fileSize);
            if (p.length >= 5 && p[0] === 0x2f) {
                const bits = p.readUInt32LE(1);
                const w = (bits & 0x3fff) + 1;
                const h = ((bits >>> 14) & 0x3fff) + 1;
                if (w > 0 && h > 0) size = { w, h };
            }
        } else if (fourCC === 'EXIF' && chunkSize >= 8) {
            const p = readSlice(fd, payloadOff, Math.min(chunkSize, 65536), fileSize);
            const tiff = (p.length >= 6 && p.toString('ascii', 0, 6) === 'Exif\0\0')
                ? p.subarray(6)
                : p;
            orientation = parseTiffOrientation(tiff);
        }

        if (nextOff <= offset) break;
        offset = nextOff;
    }

    return applyExifOrientation(size, orientation);
}

function readSvgSize(fd, fileSize) {
    const head = readSlice(fd, 0, Math.min(fileSize, 4096), fileSize);
    if (head.length === 0) return null;
    const text = head.toString('utf8');
    const tagMatch = text.match(/<svg\b[^>]*>/i);
    if (!tagMatch) return null;
    const tag = tagMatch[0];

    const wMatch = tag.match(/\bwidth\s*=\s*["']\s*(\d+(?:\.\d+)?)(?:px)?\s*["']/i);
    const hMatch = tag.match(/\bheight\s*=\s*["']\s*(\d+(?:\.\d+)?)(?:px)?\s*["']/i);
    if (wMatch && hMatch) {
        const w = Math.round(Number(wMatch[1]));
        const h = Math.round(Number(hMatch[1]));
        if (w > 0 && h > 0) return { w, h };
    }

    const vbMatch = tag.match(/\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*["']/i);
    if (vbMatch) {
        const w = Math.round(Number(vbMatch[1]));
        const h = Math.round(Number(vbMatch[2]));
        if (w > 0 && h > 0) return { w, h };
    }
    return null;
}

function detectAndReadSize(filePath, fileSize) {
    let fd = null;
    try {
        fd = fs.openSync(filePath, 'r');
        const magic = readSlice(fd, 0, 12, fileSize);
        if (magic.length >= 8 && magic[0] === 0x89 && magic[1] === 0x50 && magic[2] === 0x4e && magic[3] === 0x47) {
            return readPngSize(fd, fileSize);
        }
        if (magic.length >= 2 && magic[0] === 0xff && magic[1] === 0xd8) {
            return readJpegSize(fd, fileSize);
        }
        if (
            magic.length >= 12 &&
            magic.toString('ascii', 0, 4) === 'RIFF' &&
            magic.toString('ascii', 8, 12) === 'WEBP'
        ) {
            return readWebpSize(fd, fileSize);
        }
        if (/\.svg$/i.test(filePath)) {
            return readSvgSize(fd, fileSize);
        }
        return null;
    } finally {
        if (fd !== null) {
            try { fs.closeSync(fd); } catch (_) { /* ignore close error */ }
        }
    }
}

function getImageMeta(filePath) {
    let stat;
    try {
        stat = fs.statSync(filePath);
    } catch (err) {
        console.warn(`[manifest] WARN: skip unreadable file "${filePath}": ${err.message}`);
        return null;
    }
    if (!stat.isFile()) return null;

    let size = null;
    try {
        size = detectAndReadSize(filePath, stat.size);
    } catch (err) {
        console.warn(`[manifest] WARN: failed to parse image header "${filePath}": ${err.message}`);
        size = null;
    }

    const meta = { mtime: Math.floor(stat.mtimeMs / 1000) };
    if (size && size.w > 0 && size.h > 0) {
        meta.w = size.w;
        meta.h = size.h;
    }
    return meta;
}

function tryReadDirEntries(dirPath, quietIfNotDir) {
    let stat;
    try {
        stat = fs.statSync(dirPath);
    } catch (_) {
        return null;
    }
    if (!stat.isDirectory()) {
        if (!quietIfNotDir) {
            console.warn(`[manifest] WARN: path is not a directory: "${dirPath}"`);
        }
        return null;
    }
    try {
        return fs.readdirSync(dirPath).sort(stableCompare);
    } catch (err) {
        console.warn(`[manifest] WARN: cannot read directory "${dirPath}": ${err.message}`);
        return null;
    }
}

function writeFileAtomic(targetPath, content) {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    try {
        fs.writeFileSync(tmpPath, content, 'utf8');
        let lastErr = null;
        for (let attempt = 0; attempt < 5; attempt++) {
            try {
                fs.renameSync(tmpPath, targetPath);
                lastErr = null;
                break;
            } catch (err) {
                lastErr = err;
                if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') && attempt < 4) {
                    Atomics.wait(SLEEP_BUF, 0, 0, 25 * (attempt + 1));
                    continue;
                }
                throw err;
            }
        }
        if (lastErr) throw lastErr;
    } catch (err) {
        try { fs.unlinkSync(tmpPath); } catch (_) { /* ignore cleanup error */ }
        throw err;
    }
}

function main() {
    let opts;
    try {
        opts = parseArgs(process.argv.slice(2));
    } catch (err) {
        console.error(`[manifest] ERROR: ${err.message}`);
        printHelp(process.stderr);
        process.exit(1);
    }

    if (opts.help) {
        printHelp(process.stdout);
        process.exit(0);
    }

    const bgEntries = opts.bgDir ? tryReadDirEntries(opts.bgDir) : null;
    const charDirs = opts.charsDir ? tryReadDirEntries(opts.charsDir) : null;

    if (bgEntries === null && charDirs === null && !opts.allowEmpty) {
        console.error('[manifest] ERROR: neither backgrounds nor characters directory exists or is readable.');
        if (opts.bgDir) console.error(`  bg-dir:    ${opts.bgDir}`);
        if (opts.charsDir) console.error(`  chars-dir: ${opts.charsDir}`);
        console.error('  Use --st-root / --bg-dir / --chars-dir (or --allow-empty to write an empty manifest).');
        process.exit(1);
    }

    const backgrounds = Object.create(null);
    const characters = Object.create(null);

    let bgCount = 0;
    if (bgEntries !== null) {
        for (const file of bgEntries) {
            if (file.startsWith('.') || !IMG_EXT.test(file)) continue;
            const meta = getImageMeta(path.join(opts.bgDir, file));
            if (!meta) continue;
            backgrounds[file] = meta;
            bgCount++;
        }
    }

    let charDirCount = 0;
    let sprCount = 0;
    if (charDirs !== null) {
        for (const dir of charDirs) {
            if (dir.startsWith('.')) continue;
            const fullDir = path.join(opts.charsDir, dir);
            const entries = tryReadDirEntries(fullDir, true);
            if (entries === null) continue;

            const files = Object.create(null);
            let countInDir = 0;
            for (const file of entries) {
                if (file.startsWith('.') || !IMG_EXT.test(file)) continue;
                const meta = getImageMeta(path.join(fullDir, file));
                if (!meta) continue;
                files[file] = meta;
                countInDir++;
                sprCount++;
            }
            if (countInDir > 0) {
                characters[dir] = files;
                charDirCount++;
            }
        }
    }

    const manifest = {
        generated_at: new Date().toISOString(),
        backgrounds,
        characters
    };

    const json = JSON.stringify(manifest, null, 2) + '\n';
    writeFileAtomic(opts.outFile, json);

    console.log(`MANIFEST OK -> ${opts.outFile}`);
    console.log(`  backgrounds/фонов: ${bgCount} | char_dirs/папок персонажей: ${charDirCount} | sprites/спрайтов: ${sprCount}`);
}

main();
