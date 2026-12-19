require('dotenv').config();

const fs = require('fs');
const path = require('path');

// ── Runtime config manager (ONE generic store for all runtime settings) ──
global.configManager = require('./lib/configManager');

global.aliases = require('./lib/aliases');

// ── Dual Engine (input + output + glue) ─────────────────────
const engine = require('./lib/engine');

// ── Global API config (preserved) ────────────────────────────
global.APIs = {
    xteam: 'https://api.xteam.xyz',
    dzx: 'https://api.dhamzxploit.my.id',
    lol: 'https://api.lolhuman.xyz',
    violetics: 'https://violetics.pw',
    neoxr: 'https://api.neoxr.my.id',
    zenzapis: 'https://zenzapis.xyz',
    akuari: 'https://api.akuari.my.id',
    akuari2: 'https://apimu.my.id',
    nrtm: 'https://fg-nrtm.ddns.net',
    bg: 'http://bochil.ddns.net',
    fgmods: 'https://api-fgmods.ddns.net',
    wolvarex:'https://apix.wolvarex.com',
    faa:'https://api-faa.my.id',
};

global.APIKeys = {
    'https://api.xteam.xyz': 'd90a9e986e18778b',
    'https://api.lolhuman.xyz': '85faf717d0545d14074659ad',
    'https://api.neoxr.my.id': 'yourkey',
    'https://violetics.pw': 'beta',
    'https://zenzapis.xyz': 'yourkey',
    'https://api-fgmods.ddns.net': 'fg-dylux',
    'https://apix.wolvarex.com': 'wxa_f_2a17b79830'
};

// ── Paths ────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const MODE_PATH = path.join(DATA_DIR, 'mode.json');
const COMMANDS_DIR = path.join(__dirname, 'commands');

try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
} catch (e) {
    console.error('[config] Failed to create data dir:', e.message);
}

// ── Prefix state (per-tenant via configManager) ──
function getPrefix() {
    const data = global.configManager.getJson('data/config.json', {});
    if (typeof data.prefix === 'string') return data.prefix;
    try { const st = require('./settings'); if (typeof st.prefix === 'string') return st.prefix; } catch (_) {}
    return '.';
}
function setPrefix(newPrefix) {
    if (newPrefix === undefined || newPrefix === null) newPrefix = '.';
    newPrefix = String(newPrefix);
    if (newPrefix.length > 10) throw new Error('Prefix too long (max 10 chars)');
    const data = global.configManager.getJson('data/config.json', {});
    global.configManager.setJson('data/config.json', { ...data, prefix: newPrefix });
    return newPrefix;
}
global.getPrefix = getPrefix;
global.setPrefix = setPrefix;
Object.defineProperty(global, 'prefix', { configurable: true, get: getPrefix });

// ── Mode system (per-tenant via configManager) ──
global.getMode = () => global.configManager.getJson('data/mode.json', { mode: 'public' }).mode || 'public';
global.setMode = (mode) => { global.configManager.setJson('data/mode.json', { mode }); };

// ── Newsletter config (persisted to data/newsletter.json) ──────
const NEWSLETTER_PATH = path.join(DATA_DIR, 'newsletter.json');
const NEWSLETTER_DEFAULTS = {
    enabled: true,
    jid: '120363401831624774@newsletter',
    name: (() => {
        try { return require('./settings').botName || 'DACH XMD LITE'; }
        catch { return 'DACH XMD LITE'; }
    })()
};
let _nlCache = null;
let _nlMtime = 0;

function _loadNewsletter() {
    const raw = global.configManager.getJson('data/newsletter.json', { ...NEWSLETTER_DEFAULTS });
    return {
        enabled: typeof raw.enabled === 'boolean' ? raw.enabled : NEWSLETTER_DEFAULTS.enabled,
        jid: typeof raw.jid === 'string' && raw.jid ? raw.jid : NEWSLETTER_DEFAULTS.jid,
        name: typeof raw.name === 'string' && raw.name ? raw.name : NEWSLETTER_DEFAULTS.name
    };
}
function _saveNewsletter(nl) {
    const merged = {
        enabled: !!nl.enabled,
        jid: nl.jid || NEWSLETTER_DEFAULTS.jid,
        name: nl.name || NEWSLETTER_DEFAULTS.name
    };
    global.configManager.setJson('data/newsletter.json', merged);
    return merged;
}

global.getNewsletterConfig = () => _loadNewsletter();
global.setNewsletterConfig = (partial) => {
    const current = _loadNewsletter();
    return _saveNewsletter({ ...current, ...partial });
};
global.NEWSLETTER_DEFAULTS = NEWSLETTER_DEFAULTS;

const config = {
    WARN_COUNT: 3,
    APIs: global.APIs,
    APIKeys: global.APIKeys,
    getPrefix,
    setPrefix,
    resolveCommandFn,
    wrapCommand
};

Object.defineProperty(config, 'newsletter', {
    enumerable: true,
    configurable: true,
    get() { return _loadNewsletter(); }
});

global.getNewsletterContext = () => {
    const n = _loadNewsletter();
    if (!n || !n.enabled) return undefined;
    return {
        forwardingScore: 1,
        isForwarded: true,
        forwardedNewsletterMessageInfo: {
            newsletterJid: n.jid,
            newsletterName: n.name,
            serverMessageId: -1
        }
    };
};

// ── Command file discovery (once, at startup) ───────────────
global.commandFiles = new Set();
try {
    if (fs.existsSync(COMMANDS_DIR)) {
        const entries = fs.readdirSync(COMMANDS_DIR);
        for (const f of entries) {
            if (f.endsWith('.js')) global.commandFiles.add(f.slice(0, -3));
        }
    }
    global.canonicalCommands = new Set(global.commandFiles);
    try { global.packs = require('./lib/packs').loadPacks(global.canonicalCommands); }
    catch (e) { console.error('[packs] load failed:', e.message); global.packs = new Map(); }
    for (const name of Object.keys(global.aliases)) global.commandFiles.add(name);
    console.log(`[config] Prefix="${getPrefix() || '(none)'}" | Loaded ${global.commandFiles.size} command files`);
} catch (e) {
    console.error('[config] Failed to scan commands dir:', e.message);
}

// ── Resolve a command module into a callable function ───────
function resolveCommandFn(mod, cmdName) {
    if (!mod) return null;

    let fn = null;
    if (typeof mod === 'function') {
        fn = mod;
    } else if (typeof mod.default === 'function') {
        fn = mod.default;
    } else {
        const safe = cmdName || '';
        const cap = safe ? safe.charAt(0).toUpperCase() + safe.slice(1) : '';
        const candidates = [
            safe ? safe + 'Command' : '',
            cap ? 'handle' + cap + 'Command' : '',
            cap ? 'handle' + cap : '',
            safe,
            'run',
            'execute'
        ].filter(Boolean);
        for (const key of candidates) {
            if (typeof mod[key] === 'function') { fn = mod[key]; break; }
        }
    }

    // Attach manifest if not already on fn
    if (typeof fn === 'function' && !fn.manifest) {
        const m = mod.manifest || (mod.default && mod.default.manifest);
        if (m) fn.manifest = m;
    }

    return fn;
}

// ── Unified call adapter ─────────────────────────────────────
// Signature: wrapCommand(name, fn) → async (sock, chatId, senderId, message, args, mentionedJids, meta)
// If fn.manifest.inputs → engine path (dual engine: parse + permissions + worker + render)
// Else → legacy path (identical to before)
function wrapCommand(name, fn) {
    return async function (sock, chatId, senderId, message, args, mentionedJids, meta) {
        args = args || [];
        mentionedJids = mentionedJids || [];
        meta = meta || {};

        // Dual engine path — manifest declares inputs
        if (fn && fn.manifest && fn.manifest.inputs) {
            return await engine.run(fn, name, sock, chatId, senderId, message, args, mentionedJids, meta);
        }

        // Legacy path — unchanged
        return fn(sock, chatId, senderId, message, args, mentionedJids);
    };
}

global.resolveCommandFn = resolveCommandFn;
global.wrapCommand = wrapCommand;

module.exports = config;