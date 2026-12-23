/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/lib/subbotManager.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const fs = require('fs');
const path = require('path');
const db = require('../Core/databaseManager');

const REG = path.join(process.cwd(), 'data', 'subbots.json');
const SESS = path.join(process.cwd(), 'sessions', 'subbots');
if (!global.__subbots) global.__subbots = new Map();
if (!global.__subbotStopped) global.__subbotStopped = new Set();
const active = global.__subbots;

function load() {
    try { return JSON.parse(fs.readFileSync(REG, 'utf8')); }
    catch { return { multisession: 'private', bots: {} }; }
}
function save(r) {
    fs.mkdirSync(path.dirname(REG), { recursive: true });
    fs.writeFileSync(REG, JSON.stringify(r, null, 2));
}
const clean = n => String(n || '').replace(/[^0-9]/g, '');
const dirOf = n => path.join(SESS, clean(n));

async function spawn(number, opts = {}) {
    number = clean(number);
    if (active.has(number)) throw new Error('already connected/connecting');
    const dir = dirOf(number);
    // Fresh pairing must start unregistered (Chrome identity);
    // stale registered creds skip code request and die as Android.
    if (opts.phone) fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    if (opts.credsBuffer) fs.writeFileSync(path.join(dir, 'creds.json'), opts.credsBuffer);
    global.__subbotStopped.delete(dir);

    const reg = load();
    if (!reg.bots[number]) {
        reg.bots[number] = { pairedBy: opts.pairedBy || null, createdAt: Date.now() };
        save(reg);
    }
    const entry = { number, sock: null, status: 'connecting', startedAt: Date.now() };
    active.set(number, entry);

    try {
        const sock = await global.clientstart({
            isMaster: false,
            sessionDir: dir,
            phone: opts.phone || null,
            onPairingCode: opts.onPairingCode,
            onPairingError: opts.onPairingError,
            onOpen: async (s) => {
                entry.sock = s; entry.status = 'open'; entry.openedAt = Date.now();
                if (entry._pairTimer) clearTimeout(entry._pairTimer);
                const jid = s.decodeJid(s.user.id);
                const mode = await db.get(jid, 'mode', null);
                if (!mode) { await db.set(jid, 'mode', 'private'); s.public = false; }
                if (opts.onOpen) opts.onOpen(s);
            },
            onLoggedOut: () => { entry.status = 'loggedOut'; active.delete(number); }
        });
        entry.sock = sock;
        if (opts.pairingTimeout && entry.status !== 'open') {
            entry._pairTimer = setTimeout(async () => {
                if (active.get(number) === entry && entry.status !== 'open') {
                    console.log('[SUBBOT] pairing timeout, wiping', number);
                    await stop(number, { logout: false });
                    if (opts.onTimeout) opts.onTimeout();
                }
            }, 3 * 60 * 1000);
        }
        return entry;
    } catch (e) { active.delete(number); throw e; }
}

async function stop(number, { logout = false, wipe = true } = {}) {
    number = clean(number);
    const entry = active.get(number);
    global.__subbotStopped.add(dirOf(number));
    if (entry?.sock) {
        try { if (logout) await entry.sock.logout(); } catch (e) {}
        try { entry.sock.end(undefined); } catch (e) {}
    }
    active.delete(number);
    await new Promise(r => setTimeout(r, 800));
    if (wipe) {
        fs.rmSync(dirOf(number), { recursive: true, force: true });
        await db.deleteBotData(number);
        await db.deleteBotData(number + '@s.whatsapp.net');
        const reg = load(); delete reg.bots[number]; save(reg);
    }
}

async function restore() {
    const reg = load();
    for (const number of Object.keys(reg.bots)) {
        if (!fs.existsSync(path.join(dirOf(number), 'creds.json'))) continue;
        spawn(number).catch(e => console.error('[SUBBOT] restore', number, e.message));
        await new Promise(r => setTimeout(r, 2500));
    }
}

function findByPairedBy(sender) {
    const reg = load();
    return Object.keys(reg.bots).find(n => clean(reg.bots[n].pairedBy) === clean(sender)) || null;
}
module.exports = { load, save, clean, spawn, stop, restore, active, findByPairedBy,
    getMode: () => load().multisession || 'private',
    setMode: (m) => { const r = load(); r.multisession = m; save(r); } };
