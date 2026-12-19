/**
 * DACH XMD LITE - Runtime Config Manager
 * Adaptive per-feature config.
 * made with love by Admin Blue 
 * + cached + generic JSON support, same get/set API
 */
const fs = require('fs');
const path = require('path');
const DATA_DIR = path.join(__dirname, '..', 'data');
const tenant = require('./tenant');
const dataDir = () => tenant.dataDir();
const FALLBACKS = { botName: 'DACH XMD LITE' };

// ── Cache: filePath -> { data, mtime } ──
const cache = new Map();
function fileFor(key) {
    const name = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
    return path.join(dataDir(), `${name}.json`);
}
function ensureDir() {
    try { if (!fs.existsSync(dataDir())) fs.mkdirSync(dataDir(), { recursive: true }); } catch (e) { console.error('[configManager] ensureDir failed:', e.message); }
}
function readCached(file) {
    try {
        if (!fs.existsSync(file)) return undefined;
        const mtime = fs.statSync(file).mtimeMs;
        const hit = cache.get(file);
        if (hit && hit.mtime === mtime) return hit.data;
        const txt = fs.readFileSync(file, 'utf8').trim();
        if (!txt) return undefined;
        const parsed = JSON.parse(txt);
        cache.set(file, { data: parsed, mtime });
        return parsed;
    } catch (e) { console.error('[configManager] read failed for', file, ':', e.message); return cache.get(file)?.data; }
}
function writeCached(file, data) {
    ensureDir();
    try {
        const tmp = file + '.tmp.' + process.pid;
        fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
        fs.renameSync(tmp, file);
        cache.set(file, { data, mtime: fs.statSync(file).mtimeMs });
    } catch (e) { console.error('[configManager] write failed:', e.message); }
}
function readOne(key) {
    ensureDir();
    const parsed = readCached(fileFor(key));
    if (parsed === undefined) return undefined;
    if (typeof parsed === 'string') return parsed;
    if (parsed && typeof parsed === 'object') {
        if (typeof parsed.value === 'string') return parsed.value;
        if (Object.prototype.hasOwnProperty.call(parsed, key)) return parsed[key];
        // If file is { mode: 'public' } and key is 'mode', return it
        // If file is { mode:'all', custom:[] } and key is 'autoread', return whole object
        // readOne is for simple keys, so return parsed if it has the key, else undefined
    }
    return undefined;
}
function writeOne(key, value) {
    // Write BOTH formats so old + new code both work: { value, [key]: value }
    // For complex objects, value is the object itself - handled by setJson, not here
    const file = fileFor(key);
    const existing = readCached(file);
    let data = {};
    if (existing && typeof existing === 'object') data = { ...existing };
    data.value = value;
    data[key] = value;
    writeCached(file, data);
}
function loadSettings() {
    try { const s = require('../settings.js'); if (s && typeof s === 'object') return s; } catch (_) {}
    return {};
}
function getDefault(key) {
    const settings = loadSettings();
    if (Object.prototype.hasOwnProperty.call(settings, key)) return settings[key];
    if (Object.prototype.hasOwnProperty.call(FALLBACKS, key)) return FALLBACKS[key];
    return undefined;
}
function get(key) {
    const override = readOne(key);
    if (override !== undefined && override !== null && String(override).trim() !== '') return override;
    return getDefault(key);
}
function set(key, value) { writeOne(key, value); return value; }
function reset(key) {
    try { const file = fileFor(key); if (fs.existsSync(file)) fs.unlinkSync(file); cache.delete(file); } catch (e) { console.error('[configManager] reset failed:', e.message); }
    return get(key);
}
function list() {
    ensureDir();
    const out = {};
    try {
        const files = fs.readdirSync(dataDir()).filter(f => f.endsWith('.json'));
        for (const f of files) {
            try {
                const parsed = readCached(path.join(dataDir(), f));
                if (parsed && typeof parsed === 'object' && Object.prototype.hasOwnProperty.call(parsed, 'value')) {
                    out[f.replace(/\.json$/, '')] = parsed.value;
                }
            } catch (_) {}
        }
    } catch (_) {}
    return out;
}
function all() {
    const merged = { ...FALLBACKS };
    const settings = loadSettings();
    for (const k of Object.keys(settings)) merged[k] = settings[k];
    const overrides = list();
    for (const k of Object.keys(overrides)) merged[k] = overrides[k];
    return merged;
}

// ── NEW: Generic JSON for complex configs like autoread, warnings, etc ──
// getJson('data/autoread.json', {mode:'off',custom:[]}) -> whole object, cached
// setJson('data/autoread.json', {mode:'all',custom:[]}) -> writes whole object
function resolveFile(p) { const base = dataDir(); const rel = String(p).replace(/^data[\/]/,''); const full = path.resolve(base, rel); if (full !== base && !full.startsWith(base + path.sep)) throw new Error('config path escapes tenant dir: ' + p); return full; }
function getJson(file, fallback = {}) {
    const full = resolveFile(file);
    const data = readCached(full);
    if (data === null || data === undefined || typeof data !== 'object') {
        setJson(file, fallback);
        return fallback;
    }
    return data;
}
function setJson(file, data) {
    const full = resolveFile(file);
    writeCached(full, data);
    return true;
}
function getFromJson(file, key, fallback) {
    const data = getJson(file, {});
    return (data && key in data) ? data[key] : fallback;
}
function setInJson(file, key, value) {
    const data = getJson(file, {});
    data[key] = value;
    return setJson(file, data);
}

// ── Generic settings summary: scan data/*.json, classify by shape ──
const DESCRIBE_SKIP = new Set(['groupmetadata', 'messagecount', 'warnings']);
const onOff = v => v ? 'ON' : 'OFF';

function describeObject(obj, chatId) {
    const parts = []; let main = null;
    for (const [k, v] of Object.entries(obj)) {
        if (k === 'enabled') main = onOff(v);
        else if (k === 'mode') { if (main) parts.push(String(v)); else main = String(v); }
        else if (k === 'custom' && Array.isArray(v)) { if (v.length) parts.push(`+${v.length} custom`); }
        else if (typeof v === 'boolean') parts.push(`${k}: ${onOff(v)}`);
        else if (typeof v === 'string') { if (v && v.length <= 40 && k !== 'jid') parts.push(`${k}: ${v}`); else if (!v) parts.push(`${k}: (none)`); }
        else if (typeof v === 'number') parts.push(`${k}: ${v}`);
        else if (Array.isArray(v)) parts.push(`${k}: ${v.length}`);
        else if (v && typeof v === 'object') parts.push(`${k}: ${Object.keys(v).length}`);
    }
    if (main) parts.unshift(main);
    return parts.join(' | ') || '(empty)';
}

function describeSections(obj, chatId) {
    const isGroup = chatId && chatId.endsWith('@g.us');
    const parts = [];
    for (const [k, v] of Object.entries(obj)) {
        if (k === 'warnings') continue;
        if (Array.isArray(v)) { parts.push(`${k}: ${v.length}`); continue; }
        if (typeof v === 'boolean') { parts.push(`${k}: ${onOff(v)}`); continue; }
        if (!v || typeof v !== 'object') continue;
        if (isGroup) {
            const entry = v[chatId];
            if (entry === undefined) parts.push(`${k}: OFF`);
            else if (typeof entry === 'boolean') parts.push(`${k}: ${onOff(entry)}`);
            else parts.push(`${k}: ${describeObject(entry, chatId)}`);
        } else {
            const n = Object.values(v).filter(e => e === true || e?.enabled).length;
            parts.push(`${k}: ${n} group${n === 1 ? '' : 's'} on`);
        }
    }
    return parts.join(' | ');
}

function describeAll(chatId) {
    ensureDir();
    const out = [];
    let files = [];
    try { files = fs.readdirSync(dataDir()).filter(f => f.endsWith('.json')).sort(); } catch {}
    for (const f of files) {
        const name = f.replace(/\.json$/, '');
        if (DESCRIBE_SKIP.has(name.toLowerCase())) continue;
        const data = readCached(path.join(dataDir(), f));
        if (data === undefined || data === null) continue;
        let value;
        if (Array.isArray(data)) value = `${data.length} entries`;
        else if (name === 'userGroupData') value = describeSections(data, chatId);
        else if (typeof data === 'object') value = describeObject(data, chatId);
        else value = String(data);
        out.push({ name, value });
    }
    return out;
}

module.exports = { get, set, reset, all, list, getJson, setJson, getFromJson, setInJson, describeAll };
