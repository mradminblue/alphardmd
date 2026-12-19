const path = require('path');
const fs = require('fs');
let BufferJSON = null;
try { ({ BufferJSON } = require('@whiskeysockets/baileys')); } catch (e) {}
const stringify = (o) => JSON.stringify(o, BufferJSON ? BufferJSON.replacer : undefined);
const parse = (s) => JSON.parse(s, BufferJSON ? BufferJSON.reviver : undefined);
const STORE_FILE = './baileys_store.json';
let MAX_MESSAGES = 20;
const MAX_CHATS = 120;
const MAX_CONTACTS = 2000;
try {
    const settings = require('../settings.js');
    if (settings.maxStoreMessages && typeof settings.maxStoreMessages === 'number') MAX_MESSAGES = settings.maxStoreMessages;
} catch (e) {}

function createSQLiteStore(storeFile = STORE_FILE) {
    const dir = path.dirname(storeFile);
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    const dbPath = storeFile.replace(/\.json$/, '') + '.db';
    let DatabaseSync;
    try { ({ DatabaseSync } = require('node:sqlite')); } catch (e) { DatabaseSync = null; }
    if (!DatabaseSync) return null;
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;PRAGMA busy_timeout=5000;PRAGMA journal_size_limit=1048576;PRAGMA cache_size=-256;PRAGMA mmap_size=0;PRAGMA temp_store=FILE;');
    db.exec(`CREATE TABLE IF NOT EXISTS messages(jid TEXT NOT NULL,id TEXT NOT NULL,json TEXT NOT NULL,ts INTEGER NOT NULL,PRIMARY KEY(jid,id));
    CREATE INDEX IF NOT EXISTS idx_msg_jid_ts ON messages(jid,ts);
    CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS activity(jid TEXT PRIMARY KEY,seen INTEGER NOT NULL);`);
    const q = {
        insMsg: db.prepare('INSERT INTO messages(jid,id,json,ts) VALUES(?,?,?,?) ON CONFLICT(jid,id) DO UPDATE SET json=excluded.json,ts=excluded.ts'),
        pruneMsg: db.prepare('DELETE FROM messages WHERE jid=? AND id NOT IN (SELECT id FROM messages WHERE jid=? ORDER BY ts DESC,rowid DESC LIMIT ?)'),
        getMsg: db.prepare('SELECT json FROM messages WHERE jid=? AND id=?'),
        listMsg: db.prepare('SELECT json FROM messages WHERE jid=? ORDER BY ts ASC,rowid ASC'),
        jids: db.prepare('SELECT DISTINCT jid FROM messages'),
        insContact: db.prepare('INSERT INTO contacts(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json'),
        getContact: db.prepare('SELECT json FROM contacts WHERE id=?'),
        contactIds: db.prepare('SELECT id FROM contacts'),
        pruneContacts: db.prepare('DELETE FROM contacts WHERE id IN (SELECT id FROM contacts ORDER BY rowid ASC LIMIT ?)'),
        countContacts: db.prepare('SELECT COUNT(*) c FROM contacts'),
        insChat: db.prepare('INSERT INTO chats(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json'),
        getChat: db.prepare('SELECT json FROM chats WHERE id=?'),
        chatIds: db.prepare('SELECT id FROM chats'),
        clearChats: db.prepare('DELETE FROM chats'),
        touch: db.prepare('INSERT INTO activity(jid,seen) VALUES(?,?) ON CONFLICT(jid) DO UPDATE SET seen=excluded.seen'),
        countActivity: db.prepare('SELECT COUNT(*) c FROM activity'),
        oldestActivity: db.prepare('SELECT jid FROM activity ORDER BY seen ASC LIMIT ?'),
        delActivity: db.prepare('DELETE FROM activity WHERE jid=?'),
        delJidMsgs: db.prepare('DELETE FROM messages WHERE jid=?'),
        countMsgs: db.prepare('SELECT COUNT(*) c FROM messages'),
        countChats: db.prepare('SELECT COUNT(*) c FROM chats'),
    };
    let seq = Date.now();
    function insertMessage(jid, entry) {
        if (!jid || !entry || !entry.key || !entry.key.id) return;
        const tsRaw = entry.messageTimestamp;
        const ts = Number(tsRaw && typeof tsRaw === 'object' ? tsRaw.low : tsRaw) || Math.floor(Date.now() / 1000);
        const isNew = !db.prepare('SELECT 1 FROM activity WHERE jid=?').get(jid);
        q.insMsg.run(jid, entry.key.id, stringify(entry), ts);
        q.pruneMsg.run(jid, jid, MAX_MESSAGES);
        q.touch.run(jid, ++seq);
        if (isNew) {
            const excess = q.countActivity.get().c - MAX_CHATS;
            if (excess > 0) for (const r of q.oldestActivity.all(excess)) { q.delJidMsgs.run(r.jid); q.delActivity.run(r.jid); }
        }
    }
    function insertContact(id, obj) {
        q.insContact.run(id, stringify(obj));
        const excess = q.countContacts.get().c - MAX_CONTACTS;
        if (excess > 0) q.pruneContacts.run(excess);
    }
    const messagesProxy = new Proxy({}, {
        get(_, prop) {
            if (typeof prop !== 'string') return undefined;
            return q.listMsg.all(prop).map(r => { try { return parse(r.json); } catch (e) { return null; } }).filter(Boolean);
        },
        ownKeys() { return q.jids.all().map(r => r.jid); },
        getOwnPropertyDescriptor() { return { enumerable: true, configurable: true }; },
    });
    const contactsProxy = new Proxy({}, {
        get(_, prop) {
            if (typeof prop !== 'string') return undefined;
            const r = q.getContact.get(prop);
            if (!r) return undefined;
            try { return parse(r.json); } catch (e) { return undefined; }
        },
        set(_, prop, value) { if (typeof prop === 'string' && value) insertContact(prop, value); return true; },
        ownKeys() { return q.contactIds.all().map(r => r.id); },
        getOwnPropertyDescriptor() { return { enumerable: true, configurable: true }; },
    });
    const chatsProxy = new Proxy({}, {
        get(_, prop) {
            if (typeof prop !== 'string') return undefined;
            const r = q.getChat.get(prop);
            if (!r) return undefined;
            try { return parse(r.json); } catch (e) { return undefined; }
        },
        set(_, prop, value) { if (typeof prop === 'string' && value) q.insChat.run(prop, stringify(value)); return true; },
        ownKeys() { return q.chatIds.all().map(r => r.id); },
        getOwnPropertyDescriptor() { return { enumerable: true, configurable: true }; },
    });
    const store = {
        messages: messagesProxy,
        contacts: contactsProxy,
        chats: chatsProxy,
        _dirty: false,
        readFromFile(filePath = storeFile) {
            try {
                if (q.countMsgs.get().c > 0 || !fs.existsSync(filePath)) return;
                const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                db.exec('BEGIN');
                try {
                    for (const jid in (data.messages || {})) {
                        const arr = Array.isArray(data.messages[jid]) ? data.messages[jid] : Object.values(data.messages[jid] || {});
                        for (const entry of arr.slice(-MAX_MESSAGES)) insertMessage(jid, entry);
                    }
                    for (const id in (data.contacts || {})) insertContact(id, data.contacts[id]);
                    for (const id in (data.chats || {})) q.insChat.run(id, stringify(data.chats[id]));
                    db.exec('COMMIT');
                } catch (e) { db.exec('ROLLBACK'); throw e; }
                fs.renameSync(filePath, filePath + '.migrated');
                console.log('[store] migrated ' + filePath + ' to ' + dbPath);
            } catch (e) { console.warn('Failed to migrate store file:', e.message); }
        },
        async writeToFile() { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (e) {} },
        cleanupData() {},
        bind(ev) {
            ev.on('messages.upsert', ({ messages }) => {
                for (const msg of messages) {
                    if (!msg.key || !msg.key.remoteJid || (msg.message && msg.message.protocolMessage)) continue;
                    insertMessage(msg.key.remoteJid, { key: msg.key, message: msg.message, pushName: msg.pushName, messageTimestamp: msg.messageTimestamp });
                }
            });
            ev.on('contacts.update', (contacts) => {
                for (const contact of contacts) {
                    if (contact.id) insertContact(contact.id, { id: contact.id, name: contact.notify || contact.name || '' });
                }
            });
            ev.on('chats.set', (chats) => {
                db.exec('BEGIN');
                try {
                    q.clearChats.run();
                    for (const chat of chats) q.insChat.run(chat.id, stringify({ id: chat.id, subject: chat.subject || '' }));
                    db.exec('COMMIT');
                } catch (e) { db.exec('ROLLBACK'); throw e; }
            });
        },
        async loadMessage(jid, id) {
            const r = q.getMsg.get(jid, id);
            if (!r) return null;
            try { return parse(r.json); } catch (e) { return null; }
        },
        getStats() {
            return { messages: q.countMsgs.get().c, contacts: q.countContacts.get().c, chats: q.countChats.get().c, maxMessagesPerChat: MAX_MESSAGES };
        },
    };
    return store;
}

function createJsonStore(storeFile = STORE_FILE) {
    try { fs.mkdirSync(path.dirname(storeFile), { recursive: true }); } catch (e) {}
    const trimObj = (obj, max) => { const k = Object.keys(obj); for (let i = 0; i < k.length - max; i++) delete obj[k[i]]; };
    const store = {
        messages: {}, contacts: {}, chats: {}, _dirty: false, _writing: false,
        readFromFile(filePath = storeFile) {
            try {
                if (fs.existsSync(filePath)) {
                    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                    this.contacts = data.contacts || {}; this.chats = data.chats || {}; this.messages = data.messages || {};
                    this.cleanupData();
                } else if (fs.existsSync(filePath + '.migrated')) {
                    const data = JSON.parse(fs.readFileSync(filePath + '.migrated', 'utf-8'));
                    this.contacts = data.contacts || {}; this.chats = data.chats || {}; this.messages = data.messages || {};
                    this.cleanupData();
                }
            } catch (e) { console.warn('Failed to read store file:', e.message); }
        },
        async writeToFile(filePath = storeFile) {
            if (!this._dirty || this._writing) return;
            this._writing = true; this._dirty = false;
            try { await fs.promises.writeFile(filePath, JSON.stringify({ contacts: this.contacts, chats: this.chats, messages: this.messages })); }
            catch (e) { this._dirty = true; console.warn('Failed to write store file:', e.message); }
            finally { this._writing = false; }
        },
        cleanupData() {
            Object.keys(this.messages).forEach(jid => {
                if (typeof this.messages[jid] === 'object' && !Array.isArray(this.messages[jid]))
                    this.messages[jid] = Object.values(this.messages[jid]).slice(-MAX_MESSAGES);
            });
            trimObj(this.messages, MAX_CHATS); trimObj(this.contacts, MAX_CONTACTS);
        },
        bind(ev) {
            ev.on('messages.upsert', ({ messages }) => {
                for (const msg of messages) {
                    if (!msg.key || !msg.key.remoteJid || (msg.message && msg.message.protocolMessage)) continue;
                    const jid = msg.key.remoteJid;
                    let arr = this.messages[jid];
                    if (arr) { delete this.messages[jid]; this.messages[jid] = arr; }
                    else { arr = this.messages[jid] = []; trimObj(this.messages, MAX_CHATS); }
                    arr.push({ key: msg.key, message: msg.message, pushName: msg.pushName, messageTimestamp: msg.messageTimestamp });
                    if (arr.length > MAX_MESSAGES) arr.splice(0, arr.length - MAX_MESSAGES);
                    this._dirty = true;
                }
            });
            ev.on('contacts.update', (contacts) => {
                for (const c of contacts) if (c.id) { this.contacts[c.id] = { id: c.id, name: c.notify || c.name || '' }; this._dirty = true; }
                trimObj(this.contacts, MAX_CONTACTS);
            });
            ev.on('chats.set', (chats) => {
                this.chats = {};
                chats.forEach(c => { this.chats[c.id] = { id: c.id, subject: c.subject || '' }; });
                this._dirty = true;
            });
        },
        async loadMessage(jid, id) { return (this.messages[jid] || []).find(m => m.key.id === id) || null; },
        getStats() {
            let t = 0; Object.values(this.messages).forEach(a => { if (Array.isArray(a)) t += a.length; });
            return { messages: t, contacts: Object.keys(this.contacts).length, chats: Object.keys(this.chats).length, maxMessagesPerChat: MAX_MESSAGES };
        },
    };
    return store;
}
function createStore(storeFile = STORE_FILE) {
    try {
        const s = createSQLiteStore(storeFile);
        if (s) return s;
    } catch (e) { console.warn('[store] sqlite failed, JSON fallback:', e.message); }
    console.warn('[store] node:sqlite unavailable, using JSON store');
    return createJsonStore(storeFile);
}
const store = createStore();
store.createStore = createStore;
module.exports = store;
