/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/Metadata/group.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */



/*ALPHARD MD*/
// groupDb.js - try sqlite, fall back to raw JSON (ghost mode)
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, '../../start/src/group.db');
const jsonPath = dbPath.replace(/\.db$/i, '.json');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

let mode = null;        // 'sqlite' | 'json'
let groupDb = null;     // raw sqlite handle, sqlite mode only
let data = {};          // { group_jid: { user_jid: { count, lastActive } } }
let saveTimer = null;
let writeQueue = Promise.resolve();

/* ---------------- JSON helpers ---------------- */
function loadJson() {
    try {
        if (fs.existsSync(jsonPath)) data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    } catch (e) {
        console.error('❌ Group ghost DB corrupt, starting fresh:', e.message);
        try { fs.renameSync(jsonPath, jsonPath + '.corrupt-' + Date.now()); } catch {}
        data = {};
    }
}

// debounced + atomic: addMessage can fire constantly,
// disk write happens at most once every 2s
function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        const snapshot = JSON.stringify(data);
        const run = async () => {
            const tmp = jsonPath + '.tmp';
            await fs.promises.writeFile(tmp, snapshot);
            await fs.promises.rename(tmp, jsonPath);
        };
        writeQueue = writeQueue.then(run, run).catch(e =>
            console.error('❌ Group ghost DB save error:', e.message));
    }, 2000);
    if (saveTimer.unref) saveTimer.unref(); // don't keep process alive just to save
}

/* ---------------- init: try sqlite, fall back to Jason ---------------- */
const ready = (async () => {
    try {
        const sqlite3 = require('sqlite3').verbose(); // throws if binding missing
        groupDb = await new Promise((resolve, reject) => {
            const db = new sqlite3.Database(dbPath, (err) => err ? reject(err) : resolve(db));
        });
        await new Promise((resolve, reject) => {
            groupDb.run(
                `CREATE TABLE IF NOT EXISTS messages (
                    group_jid TEXT NOT NULL,
                    user_jid TEXT NOT NULL,
                    count INTEGER DEFAULT 1,
                    lastActive INTEGER DEFAULT 0,
                    PRIMARY KEY (group_jid, user_jid)
                )`,
                (err) => err ? reject(err) : resolve()
            );
        });
        mode = 'sqlite';
        console.log('[ALPHARD MD] Connected to group database');
        console.log('[GROUP-DB] Messages table is ready');
    } catch (e) {
        console.warn('⚠️ Group sqlite3 unavailable (' + e.message.split('\n')[0] + '), falling back to raw JSON 👻');
        groupDb = null;
        loadJson();
        mode = 'json';
        console.log('[GROUP-DB] Ghost JSON mode ->', jsonPath);
    }
})();

function run(sql, params = []) {
    return new Promise((resolve, reject) =>
        groupDb.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));
}
function all(sql, params = []) {
    return new Promise((resolve, reject) =>
        groupDb.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || [])));
}

/* ---------------- same interface as before ---------------- */
const GroupDB = {
    addMessage: async (groupJid, userJid) => {
        const now = Date.now();
        await ready;
        if (mode === 'sqlite') {
            try {
                await run(
                    `INSERT INTO messages (group_jid, user_jid, count, lastActive)
                     VALUES (?, ?, 1, ?)
                     ON CONFLICT(group_jid, user_jid)
                     DO UPDATE SET count = count + 1, lastActive = ?`,
                    [groupJid, userJid, now, now]
                );
            } catch (err) {
                console.error('Error inserting message:', err);
            }
        } else {
            const group = (data[groupJid] ??= {});
            const user = (group[userJid] ??= { count: 0, lastActive: 0 });
            user.count += 1;
            user.lastActive = now;
            scheduleSave();
        }
    },

    getActiveUsers: async (groupJid) => {
        await ready;
        if (mode === 'sqlite') {
            return all(
                `SELECT user_jid AS jid, count, lastActive
                 FROM messages
                 WHERE group_jid = ?
                 ORDER BY count DESC`,
                [groupJid]
            );
        }
        return Object.entries(data[groupJid] || {})
            .map(([jid, u]) => ({ jid, count: u.count, lastActive: u.lastActive }))
            .sort((a, b) => b.count - a.count);
    },

    getInactiveUsers: async (groupJid, allParticipants, threshold = 7 * 24 * 60 * 60 * 1000) => {
        await ready;
        const cutoff = Date.now() - threshold;
        let activeJids;
        if (mode === 'sqlite') {
            const rows = await all(
                `SELECT user_jid FROM messages WHERE group_jid = ? AND lastActive > ?`,
                [groupJid, cutoff]
            );
            activeJids = new Set(rows.map(r => r.user_jid));
        } else {
            activeJids = new Set(
                Object.entries(data[groupJid] || {})
                    .filter(([, u]) => u.lastActive > cutoff)
                    .map(([jid]) => jid)
            );
        }
        return allParticipants.filter(jid => !activeJids.has(jid));
    },

    cleanupOldData: async (days = 30) => {
        await ready;
        const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
        if (mode === 'sqlite') {
            try {
                await run(`DELETE FROM messages WHERE lastActive < ?`, [cutoff]);
                console.log(`[ALPHARD MD] Cleaned data older than ${days} days`);
            } catch (err) {
                console.error('Error cleaning old data:', err);
            }
        } else {
            for (const groupJid of Object.keys(data)) {
                for (const userJid of Object.keys(data[groupJid])) {
                    if (data[groupJid][userJid].lastActive < cutoff)
                        delete data[groupJid][userJid];
                }
                if (Object.keys(data[groupJid]).length === 0) delete data[groupJid];
            }
            scheduleSave();
            console.log(`[ALPHARD MD] Cleaned data older than ${days} days`);
        }
    },

    // extras, harmless if unused
    isReady: async () => { await ready; return true; },
    getMode: async () => { await ready; return mode; }
};

module.exports = GroupDB;