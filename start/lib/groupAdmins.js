/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/lib/groupAdmins.js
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
const FILE = path.join(__dirname, '..', '..', 'data', 'group_admins.json');
const RESEED_MS = 24 * 60 * 60 * 1000;
let store = {};
try { store = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
let saveTimer = null;
function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try {
            fs.mkdirSync(path.dirname(FILE), { recursive: true });
            fs.writeFileSync(FILE + '.tmp', JSON.stringify(store));
            fs.renameSync(FILE + '.tmp', FILE);
        } catch (e) { console.error('[GROUP-ADMINS] save', e.message); }
    }, 2000);
}
const norm = (j) => j ? String(j).replace(/:\d+@/, '@') : null;
const idsOf = (p) => {
    if (!p) return [];
    if (typeof p === 'string') return [norm(p)];
    return [p.id, p.jid, p.lid, p.phoneNumber].map(norm).filter(Boolean);
};
const slim = (p) => ({ id: norm(p.id), lid: norm(p.lid) || (String(p.id).endsWith('@lid') ? norm(p.id) : null), jid: norm(p.jid) || norm(p.phoneNumber), phoneNumber: norm(p.phoneNumber), admin: p.admin || null });
function setGroup(g) {
    const participants = (g.participants || []).map(slim);
    store[g.id] = {
        subject: g.subject || '',
        owner: norm(g.owner) || norm(g.ownerPn) || null,
        desc: g.desc || '',
        creation: g.creation || null,
        announce: !!g.announce,
        restrict: !!g.restrict,
        participants,
        admins: [...new Set(participants.filter(p => p.admin).flatMap(idsOf))],
        updatedAt: Date.now()
    };
}
async function seedAll(sock) {
    const groups = await sock.groupFetchAllParticipating();
    Object.values(groups).forEach(setGroup);
    save();
    console.log(`[GROUP-ADMINS] seeded ${Object.keys(groups).length} groups`);
}
async function ensure(sock, groupId) {
    const e = store[groupId];
    if (e && Date.now() - e.updatedAt < RESEED_MS) return e.admins;
    try { setGroup(await sock.groupMetadata(groupId)); save(); return store[groupId].admins; }
    catch { return e ? e.admins : []; }
}
const getAdmins = (groupId) => store[groupId]?.admins || [];
const getGroup = (groupId) => store[groupId] ? { id: groupId, subject: store[groupId].subject, owner: store[groupId].owner, desc: store[groupId].desc, creation: store[groupId].creation, announce: store[groupId].announce, restrict: store[groupId].restrict, size: store[groupId].participants.length, participants: store[groupId].participants } : null;
function isAdmin(groupId, jids) {
    const admins = getAdmins(groupId);
    return (Array.isArray(jids) ? jids : [jids]).map(norm).some(j => j && admins.includes(j));
}
function handleEvent(anu, botNumber) {
    const groupId = anu.id;
    const parts = anu.participants || [];
    const ids = parts.flatMap(idsOf);
    console.log('[GROUP-ADMINS] event', anu.action, groupId, '->', ids);
    if ((anu.action === 'remove' || anu.action === 'add') && ids.includes(norm(botNumber))) { delete store[groupId]; save(); return; }
    const e = store[groupId];
    if (!e) return;
    e.participants = e.participants || [];
    const match = (p) => idsOf(p).some(x => ids.includes(x));
    if (anu.action === 'add') {
        for (const p of parts) if (typeof p === 'object' && !e.participants.some(x => idsOf(x).some(y => idsOf(p).includes(y)))) e.participants.push(slim(p));
    } else if (anu.action === 'remove') {
        e.participants = e.participants.filter(p => !match(p));
    } else if (anu.action === 'promote' || anu.action === 'demote') {
        for (const p of e.participants) if (match(p)) p.admin = anu.action === 'promote' ? 'admin' : null;
        for (const p of parts) if (typeof p === 'object' && !e.participants.some(x => idsOf(x).some(y => idsOf(p).includes(y)))) e.participants.push({ ...slim(p), admin: anu.action === 'promote' ? 'admin' : null });
    } else return;
    e.admins = [...new Set(e.participants.filter(p => p.admin).flatMap(idsOf))];
    e.updatedAt = Date.now();
    save();
}
module.exports = { ensure, isAdmin, handleEvent, seedAll, getAdmins, getGroup };
