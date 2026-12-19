// lib/isAdmin.js - admins-only cache, persisted to data/groupMetaData.json
// Most commands use this. No per-message groupMetadata.
// Cache: { groupId: { admins: [normalizedIds], ts } } - admins only, not full members.

const fs = require('fs');
const path = require('path');

const configManager = require('./configManager');
const TTL = 10 * 60 * 1000;
const _caches = new Map(); // dataDir -> cache object
function currentCache() {
    const tenant = require('./tenant');
    const key = tenant.dataDir();
    if (!_caches.has(key)) _caches.set(key, configManager.getJson('data/groupMetaData.json', {}));
    return _caches.get(key);
}
const cache = new Proxy({}, {
    get: (_, k) => currentCache()[k],
    set: (_, k, v) => { currentCache()[k] = v; return true; },
    deleteProperty: (_, k) => { delete currentCache()[k]; return true; },
    has: (_, k) => k in currentCache(),
    ownKeys: () => Reflect.ownKeys(currentCache()),
    getOwnPropertyDescriptor: (_, k) => Reflect.getOwnPropertyDescriptor(currentCache(), k),
});
function loadCache() { return currentCache(); }
function saveCache() { try { configManager.setJson('data/groupMetaData.json', currentCache()); } catch (_) {} }

function normalizeId(jid) {
    if (!jid) return '';
    return String(jid).split('@')[0].split(':')[0];
}

function adminsFromParticipants(participants) {
    const set = new Set();
    for (const p of participants || []) {
        if (!(p.admin === 'admin' || p.admin === 'superadmin' || p.admin === true || p.admin === 1)) continue;
        const lid = normalizeId(p.lid);
        const id = normalizeId(p.id);
        const phone = p.phoneNumber ? normalizeId(p.phoneNumber) : '';
        if (lid) set.add(lid);
        if (id) set.add(id);
        if (phone) set.add(phone);
    }
    return [...set];
}

function setGroupAdmins(groupId, participants) {
    loadCache();
    cache[groupId] = { admins: adminsFromParticipants(participants), ts: Date.now() };
    saveCache();
}

// Startup bulk: 1 call for ALL groups, admins only
async function buildAdminCache(sock) {
    try {
        const all = await sock.groupFetchAllParticipating();
        loadCache();
        for (const [gid, g] of Object.entries(all || {})) {
            cache[gid] = { admins: adminsFromParticipants(g.participants || []), ts: Date.now() };
        }
        saveCache();
        console.log(`[isAdmin] Built admin cache for ${Object.keys(cache).length} groups`);
        return true;
    } catch (e) {
        console.error('[isAdmin] buildAdminCache failed:', e?.message || e);
        return false;
    }
}

// Fallback: cache miss / expired -> 1 groupMetadata for THIS group only
async function ensureGroupAdmins(sock, groupId) {
    loadCache();
    const entry = cache[groupId];
    if (entry && (Date.now() - entry.ts) < TTL) return entry.admins;
    try {
        const meta = await sock.groupMetadata(groupId);
        setGroupAdmins(groupId, meta?.participants || []);
        return cache[groupId].admins;
    } catch (_) {
        if (entry) return entry.admins; // stale > nothing
        return [];
    }
}

// Keep fresh via events - main.js calls this on participant update
function updateAdminCacheOnEvent(groupId, participants, action, botId) {
    loadCache();
    const botNorm = botId ? normalizeId(botId) : '';

    // Bot just joined -> not admin, no fetch needed
    if (action === 'add') {
        for (const p of participants || []) {
            const id = normalizeId(typeof p === 'string' ? p : (p.id || p.lid));
            if (botNorm && id === botNorm) {
                cache[groupId] = { admins: [], ts: Date.now(), botNotAdmin: true };
                saveCache();
                return;
            }
        }
        return; // other member joined, not admin, ignore
    }

    // Bot itself promoted -> we now NEED full admin list, invalidate to force 1 fetch
    if (action === 'promote') {
        for (const p of participants || []) {
            const id = normalizeId(typeof p === 'string' ? p : (p.id || p.lid));
            if (botNorm && id === botNorm) {
                delete cache[groupId];
                saveCache();
                return;
            }
        }
    }

    // Bot itself demoted -> back to not admin, no fetch needed
    if (action === 'demote') {
        for (const p of participants || []) {
            const id = normalizeId(typeof p === 'string' ? p : (p.id || p.lid));
            if (botNorm && id === botNorm) {
                cache[groupId] = { admins: [], ts: Date.now(), botNotAdmin: true };
                saveCache();
                return;
            }
        }
    }

    // If cache has botNotAdmin: true, don't update - we don't know other admins yet, and bot can't enforce anyway
    if (cache[groupId]?.botNotAdmin) return;
    if (!cache[groupId]) return;

    const set = new Set(cache[groupId].admins);
    for (const p of participants || []) {
        const id = typeof p === 'string' ? normalizeId(p) : normalizeId(p.id || p.lid);
        const lid = typeof p === 'object' ? normalizeId(p.lid) : '';
        if (action === 'promote') {
            if (id) set.add(id);
            if (lid) set.add(lid);
        } else if (action === 'demote' || action === 'remove') {
            if (id) set.delete(id);
            if (lid) set.delete(lid);
        }
    }
    cache[groupId] = { admins: [...set], ts: Date.now() };
    saveCache();
}

function invalidateGroupAdmins(groupId) {
    loadCache();
    delete cache[groupId];
    saveCache();
}

// Main API - same signature as before, used by all commands
// isAdmin(sock, chatId, senderId) -> { isSenderAdmin, isBotAdmin }
async function isAdmin(sock, chatId, senderId) {
    try {
        const admins = await ensureGroupAdmins(sock, chatId);
        const adminSet = new Set(admins);
        const senderNorm = normalizeId(senderId);
        const botNorm = normalizeId(sock.user?.lid || sock.user?.id || '');
        const botIdNorm = normalizeId(sock.user?.id || '');
        const isSenderAdmin = adminSet.has(senderNorm);
        const isBotAdmin = adminSet.has(botNorm) || adminSet.has(botIdNorm);
        return { isSenderAdmin, isBotAdmin };
    } catch (err) {
        console.error('❌ Error in isAdmin:', err);
        return { isSenderAdmin: false, isBotAdmin: false };
    }
}

module.exports = isAdmin;
module.exports.buildAdminCache = buildAdminCache;
module.exports.ensureGroupAdmins = ensureGroupAdmins;
module.exports.updateAdminCacheOnEvent = updateAdminCacheOnEvent;
module.exports.invalidateGroupAdmins = invalidateGroupAdmins;
module.exports.setGroupAdmins = setGroupAdmins;
