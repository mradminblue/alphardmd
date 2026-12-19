'use strict';
// Landlord: spawns one tenant bot per sessions/<number>/ with creds.json
// Layout: sessions/<number>/creds.json (+ baileys files), sessions/<number>/data/
const fs = require('fs');
const path = require('path');

const PERSIST = process.env.PERSIST_DIR || path.join(__dirname, '..');
const SESSIONS_DIR = path.join(PERSIST, 'sessions');
const TENANTS_DATA_DIR = path.join(PERSIST, 'data', 'tenants');
const registry = new Map(); // number -> { ctx, sock, startedAt }
const attempts = new Map(); // number -> { count, nextAt } spawn backoff
let started = false;

function ctxFor(number) {
    if (!/^\d{7,15}$/.test(String(number))) throw new Error('invalid tenant number: ' + number);
    const sessionDir = path.join(SESSIONS_DIR, number);
    return {
        id: number,
        isMaster: false,
        sessionDir,
        dataDir: path.join(TENANTS_DATA_DIR, number),
        onSocket: (sock) => { const e = registry.get(number); if (e) e.sock = sock; },
        onLoggedOut: (ctx) => {
            console.log(`[landlord] ${ctx.id} logged out, evicted`);
            registry.delete(ctx.id);
        },
    };
}

function ensureDataDir(ctx) {
    const oldDir = path.join(ctx.sessionDir, 'data');
    try {
        if (fs.existsSync(oldDir) && !fs.existsSync(ctx.dataDir)) {
            fs.mkdirSync(TENANTS_DATA_DIR, { recursive: true });
            fs.renameSync(oldDir, ctx.dataDir);
            console.log('[landlord] migrated data for ' + ctx.id + ' to data/tenants/');
            return;
        }
    } catch (e) { console.error('[landlord] data migrate failed:', e.message); }
    fs.mkdirSync(ctx.dataDir, { recursive: true });
}

async function spawn(number) {
    if (registry.has(number)) return false;
    const ctx = ctxFor(number);
    const att = attempts.get(number);
    if (att && Date.now() < att.nextAt) return false;
    try {
        const creds = JSON.parse(fs.readFileSync(path.join(ctx.sessionDir, 'creds.json'), 'utf8'));
        if (!creds?.me?.id) return false;
    } catch { return false; }
    ensureDataDir(ctx);
    registry.set(number, { ctx, sock: null, startedAt: Date.now() });
    console.log(`[landlord] spawning tenant ${number}`);
    try {
        const { startBlueTechInfo } = require('../index');
        const sock = await startBlueTechInfo(number, ctx);
        const entry = registry.get(number);
        if (entry) entry.sock = sock;
        attempts.delete(number);
        return true;
    } catch (e) {
        console.error(`[landlord] spawn ${number} failed:`, e.message);
        registry.delete(number);
        const c = (attempts.get(number)?.count || 0) + 1;
        attempts.set(number, { count: c, nextAt: Date.now() + Math.min(30, 2 ** c) * 60_000 });
        return false;
    }
}

function scan() {
    let names = [];
    try { names = fs.readdirSync(SESSIONS_DIR); } catch { return; }
    for (const name of names) {
        if (!/^\d{7,15}$/.test(name)) continue;
        spawn(name).catch(() => {});
    }
}


async function pair(number) {
    if (registry.has(number)) throw new Error(number + ' already running');
    const ctx = ctxFor(number);
    ensureDataDir(ctx);
    let resolveCode, rejectCode;
    const codePromise = new Promise((res, rej) => { resolveCode = res; rejectCode = rej; });
    ctx.onPairingCode = (code) => resolveCode(code);
    registry.set(number, { ctx, sock: null, startedAt: Date.now() });
    const { startBlueTechInfo } = require('../index');
    startBlueTechInfo(number, ctx).then(sock => {
        const e = registry.get(number); if (e) e.sock = sock;
    }).catch(e => { registry.delete(number); rejectCode(e); });
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('pairing code timed out')), 45000));
    try {
        const code = await Promise.race([codePromise, timeout]);
        setTimeout(() => { const e = registry.get(number); if (e && !e.sock?.user) { console.log('[landlord] pairing expired, evicting ' + number); stop(number); } }, 180_000).unref?.();
        return code;
    }
    catch (e) { stop(number); throw e; }
}

function stop(number, { wipe = false } = {}) {
    const entry = registry.get(number);
    if (entry) { entry.ctx.stopped = true; clearInterval(entry.ctx._storeTimer); }
    if (entry?.sock) {
        try { entry.sock.ev.removeAllListeners(); } catch {}
        try { entry.sock.end(undefined); } catch {}
        try { entry.sock.ws?.close(); } catch {}
    }
    registry.delete(number);
    if (wipe) { fs.rmSync(path.join(SESSIONS_DIR, number), { recursive: true, force: true }); fs.rmSync(path.join(TENANTS_DATA_DIR, number), { recursive: true, force: true }); }
    return !!entry;
}

function list() {
    return [...registry.values()].map(e => ({
        number: e.ctx.id,
        startedAt: e.startedAt,
        connected: !!e.sock?.user,
        user: e.sock?.user?.id || null,
    }));
}

function start() {
    if (started) return;
    started = true;
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
    scan();
    try {
        const chokidar = require('chokidar');
        chokidar.watch(SESSIONS_DIR, { ignoreInitial: true, depth: 2, awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 200 } })
            .on('add', (file) => {
                if (path.basename(file) !== 'creds.json') return;
                const number = path.basename(path.dirname(file));
                if (!/^\d{7,15}$/.test(number)) return;
                if (registry.has(number)) return;
                console.log('[landlord] new session detected: ' + number);
                spawn(number).catch(() => {});
            })
            .on('unlinkDir', (dir) => {
                const number = path.basename(dir);
                if (registry.has(number)) { console.log('[landlord] session removed: ' + number); stop(number); }
            });
    } catch (e) { console.error('[landlord] chokidar failed, interval scan only:', e.message); }
    setInterval(scan, 60_000); // fallback: missed watch events, half-written creds
    console.log('[landlord] watching sessions/');
}


let masterEntry = null;
async function pairMaster(number) {
    if (masterEntry?.sock?.user) throw new Error('master already connected');
    if (masterEntry) throw new Error('master pairing already in progress');
    const ctx = {
        id: number, isMaster: true,
        sessionDir: path.join(PERSIST, 'session'),
        dataDir: path.join(PERSIST, 'data'),
        onSocket: (sock) => { if (masterEntry) masterEntry.sock = sock; },
        onLoggedOut: () => { masterEntry = null; },
    };
    fs.mkdirSync(ctx.sessionDir, { recursive: true });
    fs.mkdirSync(ctx.dataDir, { recursive: true });
    let resolveCode, rejectCode;
    const codePromise = new Promise((res, rej) => { resolveCode = res; rejectCode = rej; });
    ctx.onPairingCode = (code) => resolveCode(code);
    masterEntry = { ctx, sock: null, startedAt: Date.now() };
    const { startBlueTechInfo } = require('../index');
    startBlueTechInfo(number, ctx).then(sock => { if (masterEntry) masterEntry.sock = sock; })
        .catch(e => { masterEntry = null; rejectCode(e); });
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('pairing code timed out')), 45000));
    try { return await Promise.race([codePromise, timeout]); }
    catch (e) { const m = masterEntry; masterEntry = null; try { m?.sock?.end(undefined); } catch {} throw e; }
}
function masterStatus() { return { running: !!masterEntry, connected: !!masterEntry?.sock?.user }; }

module.exports = { start, spawn, pair, pairMaster, masterStatus, stop, list, scan, registry, SESSIONS_DIR };
