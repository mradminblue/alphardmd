/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/lib/database.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

// database.js - try sqlite, fall back to raw JSON (ghost mode)
const path = require('path');
const fs = require('fs');

/* ---------------- JSON backend ---------------- */
class JsonBackend {
    constructor(dbPath) {
        this.file = dbPath.replace(/\.db$/i, '.json');
        this.data = { settings: {}, sudo_users: {}, group_settings: {} };
        this._queue = Promise.resolve();
    }
    async init() {
        try {
            if (fs.existsSync(this.file)) {
                this.data = { ...this.data, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
            }
        } catch (e) {
            console.error('❌ Ghost DB corrupt, starting fresh:', e.message);
            try { fs.renameSync(this.file, this.file + '.corrupt-' + Date.now()); } catch {}
        }
        await this._save();
    }
    _save() {
        const run = async () => {
            const tmp = this.file + '.tmp';
            await fs.promises.writeFile(tmp, JSON.stringify(this.data, null, 2));
            await fs.promises.rename(tmp, this.file);
        };
        this._queue = this._queue.then(run, run);
        return this._queue;
    }
    async getSetting(b, k) { return this.data.settings[b]?.[k] ?? null; }
    async setSetting(b, k, v) { (this.data.settings[b] ??= {})[k] = v; await this._save(); return true; }
    async deleteSetting(b, k) { if (this.data.settings[b]) delete this.data.settings[b][k]; await this._save(); return true; }
    async deleteBotData(b) { delete this.data.settings[b]; delete this.data.sudo_users[b]; delete this.data.group_settings[b]; await this._save(); return true; }
    async getSudo(b) { return [...(this.data.sudo_users[b] || [])]; }
    async addSudo(b, j) { const l = (this.data.sudo_users[b] ??= []); if (!l.includes(j)) l.push(j); await this._save(); return true; }
    async removeSudo(b, j) { this.data.sudo_users[b] = (this.data.sudo_users[b] || []).filter(x => x !== j); await this._save(); return true; }
    async getGroupSetting(b, g, k) { return this.data.group_settings[b]?.[g]?.[k] ?? null; }
    async setGroupSetting(b, g, k, v) { ((this.data.group_settings[b] ??= {})[g] ??= {})[k] = v; await this._save(); return true; }
    async deleteGroupSetting(b, g, k) { if (this.data.group_settings[b]?.[g]) delete this.data.group_settings[b][g][k]; await this._save(); return true; }
    async transaction(fn, facade) {
        const snapshot = structuredClone(this.data);
        try { const r = await fn(facade); await this._save(); return r; }
        catch (e) { this.data = snapshot; await this._save(); throw e; }
    }
    async close() { await this._queue; }
}

/* ---------------- SQLite backend ---------------- */
class SqliteBackend {
    constructor(dbPath) { this.dbPath = dbPath; }
    async init() {
        const sqlite3 = require('sqlite3').verbose(); // throws if binding missing -> fallback
        this.db = await new Promise((resolve, reject) => {
            const db = new sqlite3.Database(this.dbPath, (err) => err ? reject(err) : resolve(db));
        });
        await this._run(`CREATE TABLE IF NOT EXISTS settings (bot_number TEXT, key TEXT, value TEXT, PRIMARY KEY (bot_number, key))`);
        await this._run(`CREATE TABLE IF NOT EXISTS sudo_users (bot_number TEXT, user_jid TEXT, PRIMARY KEY (bot_number, user_jid))`);
        await this._run(`CREATE TABLE IF NOT EXISTS group_settings (bot_number TEXT, group_id TEXT, key TEXT, value TEXT, PRIMARY KEY (bot_number, group_id, key))`);
    }
    _run(sql, params = []) {
        return new Promise((resolve, reject) =>
            this.db.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));
    }
    _get(sql, params = []) {
        return new Promise((resolve, reject) =>
            this.db.get(sql, params, (err, row) => err ? reject(err) : resolve(row || null)));
    }
    _all(sql, params = []) {
        return new Promise((resolve, reject) =>
            this.db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows)));
    }
    async getSetting(b, k) { const r = await this._get('SELECT value FROM settings WHERE bot_number=? AND key=?', [b, k]); return r ? r.value : null; }
    async setSetting(b, k, v) { await this._run('INSERT OR REPLACE INTO settings VALUES (?,?,?)', [b, k, v]); return true; }
    async deleteSetting(b, k) { await this._run('DELETE FROM settings WHERE bot_number=? AND key=?', [b, k]); return true; }
    async deleteBotData(b) { await this._run('DELETE FROM settings WHERE bot_number=?', [b]); await this._run('DELETE FROM sudo_users WHERE bot_number=?', [b]); await this._run('DELETE FROM group_settings WHERE bot_number=?', [b]); return true; }
    async getSudo(b) { return (await this._all('SELECT user_jid FROM sudo_users WHERE bot_number=?', [b])).map(r => r.user_jid); }
    async addSudo(b, j) { await this._run('INSERT OR IGNORE INTO sudo_users VALUES (?,?)', [b, j]); return true; }
    async removeSudo(b, j) { await this._run('DELETE FROM sudo_users WHERE bot_number=? AND user_jid=?', [b, j]); return true; }
    async getGroupSetting(b, g, k) { const r = await this._get('SELECT value FROM group_settings WHERE bot_number=? AND group_id=? AND key=?', [b, g, k]); return r ? r.value : null; }
    async setGroupSetting(b, g, k, v) { await this._run('INSERT OR REPLACE INTO group_settings VALUES (?,?,?,?)', [b, g, k, v]); return true; }
    async deleteGroupSetting(b, g, k) { await this._run('DELETE FROM group_settings WHERE bot_number=? AND group_id=? AND key=?', [b, g, k]); return true; }
    async transaction(fn, facade) {
        await this._run('BEGIN IMMEDIATE');
        try { const r = await fn(facade); await this._run('COMMIT'); return r; }
        catch (e) { await this._run('ROLLBACK').catch(() => {}); throw e; }
    }
    async close() { return new Promise(res => this.db.close(() => res())); }
}

/* ---------------- Facade: same interface as before ---------------- */
class SQLiteDatabase {
    constructor(dbPath = './start/bot.db') {
        const dataDir = path.dirname(dbPath);
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        this.dbPath = dbPath;
        this.backend = null;
        this.mode = null; // 'sqlite' | 'json'
        this._txQueue = Promise.resolve();
        this.initialized = this.init();
    }

    async init() {
        try {
            const sqlite = new SqliteBackend(this.dbPath);
            await sqlite.init();
            this.backend = sqlite;
            this.db = sqlite.db; // keep old raw handle alive for any legacy code
            this.mode = 'sqlite';
            console.log('📦 Database: sqlite3 OK');
        } catch (e) {
            console.warn('⚠️ sqlite3 unavailable (' + e.message.split('\n')[0] + '), falling back to raw JSON 👻');
            const json = new JsonBackend(this.dbPath);
            await json.init();
            this.backend = json;
            this.mode = 'json';
            console.log('👻 Database: ghost JSON mode ->', json.file);
        }
    }

    _encode(v) { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); } }
    _decode(v) { if (v === null || v === undefined) return null; try { return JSON.parse(v); } catch { return v; } }

    async getSetting(b, k)        { await this.initialized; return this._decode(await this.backend.getSetting(b, k)); }
    async setSetting(b, k, v)     { await this.initialized; return this.backend.setSetting(b, k, this._encode(v)); }
    async deleteSetting(b, k)     { await this.initialized; return this.backend.deleteSetting(b, k); }
    async deleteBotData(b)        { await this.initialized; return this.backend.deleteBotData(b); }
    async getSudo(b)              { await this.initialized; return this.backend.getSudo(b); }
    async addSudo(b, j)           { await this.initialized; return this.backend.addSudo(b, j); }
    async removeSudo(b, j)        { await this.initialized; return this.backend.removeSudo(b, j); }
    async isSudo(b, j)            { return (await this.getSudo(b)).includes(j); }
    async getGroupSetting(b, g, k){ await this.initialized; return this._decode(await this.backend.getGroupSetting(b, g, k)); }
    async setGroupSetting(b, g, k, v){ await this.initialized; return this.backend.setGroupSetting(b, g, k, this._encode(v)); }
    async deleteGroupSetting(b, g, k){ await this.initialized; return this.backend.deleteGroupSetting(b, g, k); }
   
                                      
                                      async transaction(fn) {
        await this.initialized;
        const run = () => this.backend.transaction(fn, this);
        const result = this._txQueue.then(run, run);
        this._txQueue = result.catch(() => {});
        return result;
    }

    async isReady() { await this.initialized; return true; }
    async close()   { await this.initialized; return this.backend.close(); }
}

module.exports = SQLiteDatabase;