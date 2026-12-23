/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/Core/databaseManager.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

// databaseManager.js
const SQLiteDatabase = require('../../start/lib/database');
const path = require('path');

class DatabaseManager {
    constructor(dbPath = './start/data/bot.db') {
        this.db = new SQLiteDatabase(dbPath);
        this.cache = new Map();
        this.cacheTimeout = 30000; // 30 seconds
    }

    // ==================== GENERAL SETTINGS ====================

    async get(botNumber, key, defaultValue = null) {
        const cacheKey = `${botNumber}:${key}`;
        const cached = this.cache.get(cacheKey);

        if (cached && (Date.now() - cached.timestamp) < this.cacheTimeout) {
            return cached.value;
        }

        try {
            const value = await this.db.getSetting(botNumber, key);
            const result = value !== null ? value : defaultValue;

            this.cache.set(cacheKey, {
                value: result,
                timestamp: Date.now()
            });

            return result;
        } catch (error) {
            console.error('❌ Database get error:', error);
            return defaultValue;
        }
    }

    async set(botNumber, key, value) {
        try {
            await this.db.setSetting(botNumber, key, value);

            const cacheKey = `${botNumber}:${key}`;
            this.cache.set(cacheKey, {
                value: value,
                timestamp: Date.now()
            });

            return true;
        } catch (error) {
            console.error('❌ Database set error:', error);
            return false;
        }
    }

    async deleteBotData(botNumber) {
        try {
            await this.db.deleteBotData(botNumber);
            for (const k of [...this.cache.keys()]) if (k.startsWith(botNumber + ':')) this.cache.delete(k);
            return true;
        } catch (e) { console.error('❌ deleteBotData', e); return false; }
    }

    // ==================== SUDO USERS ====================

    async getSudo(botNumber) {
        try {
            return await this.db.getSudo(botNumber);
        } catch (error) {
            console.error('Get sudo error:', error);
            return [];
        }
    }

    async addSudo(botNumber, userJid) {
        await this.db.addSudo(botNumber, userJid);
        this.cache.delete(`${botNumber}:sudo`);
        return true;
    }

    async removeSudo(botNumber, userJid) {
        await this.db.removeSudo(botNumber, userJid);
        this.cache.delete(`${botNumber}:sudo`);
        return true;
    }

    // ==================== GROUP SETTINGS ====================

    async getGroupSetting(botNumber, groupId, key, defaultValue = null) {
        const cacheKey = `${botNumber}:group:${groupId}:${key}`;
        const cached = this.cache.get(cacheKey);

        if (cached && (Date.now() - cached.timestamp) < this.cacheTimeout) {
            return cached.value;
        }

        const value = await this.db.getGroupSetting(botNumber, groupId, key);
        const result = value !== null ? value : defaultValue;

        this.cache.set(cacheKey, {
            value: result,
            timestamp: Date.now()
        });

        return result;
    }

    async setGroupSetting(botNumber, groupId, key, value) {
        await this.db.setGroupSetting(botNumber, groupId, key, value);

        const cacheKey = `${botNumber}:group:${groupId}:${key}`;
        this.cache.set(cacheKey, {
            value: value,
            timestamp: Date.now()
        });

        return true;
    }

    // ==================== WELCOME SYSTEM ====================

    async isWelcomeEnabled(botNumber, groupId) {
        try {
            const groupWelcome = await this.getGroupSetting(botNumber, groupId, 'welcome', null);
            if (groupWelcome !== null) return groupWelcome;
            return await this.get(botNumber, 'welcome', false);
        } catch (error) {
            console.error('❌ Error checking welcome enabled:', error);
            return false;
        }
    }

    // ==================== ANTIDEMOTE ====================

    async setAntidemote(botNumber, groupId, enabled) {
        return this.setGroupSetting(botNumber, groupId, 'antidemote', enabled);
    }

    async getAntidemote(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'antidemote', false);
    }

    async removeAntidemote(botNumber, groupId) {
        return this.setGroupSetting(botNumber, groupId, 'antidemote', false);
    }

    // ==================== ANTIPROMOTE ====================

    async setAntipromote(botNumber, groupId, enabled) {
        return this.setGroupSetting(botNumber, groupId, 'antipromote', enabled);
    }

    async getAntipromote(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'antipromote', false);
    }

    async removeAntipromote(botNumber, groupId) {
        return this.setGroupSetting(botNumber, groupId, 'antipromote', false);
    }

    // ==================== MENU STYLE ====================

    async getMenuStyle(botNumber, defaultValue = '2') {
        return await this.get(botNumber, 'menu_style', defaultValue);
    }

    async setMenuStyle(botNumber, style) {
        return await this.set(botNumber, 'menu_style', style);
    }

    // ==================== FONT SETTINGS ====================

    async getFont(botNumber, defaultValue = 'normal') {
        return await this.get(botNumber, 'bot_font', defaultValue);
    }

    async setFont(botNumber, fontStyle) {
        return await this.set(botNumber, 'bot_font', fontStyle);
    }

    // ==================== ANTIBADWORD SETTINGS ====================

    async setBadword(botNumber, groupId, word) {
        let badwords = await this.getGroupSetting(botNumber, groupId, 'badwords', []);
        if (!Array.isArray(badwords)) badwords = [];
        if (!badwords.includes(word)) {
            badwords.push(word);
            await this.setGroupSetting(botNumber, groupId, 'badwords', badwords);
            return true;
        }
        return false;
    }

    async removeBadword(botNumber, groupId, word) {
        let badwords = await this.getGroupSetting(botNumber, groupId, 'badwords', []);
        if (!Array.isArray(badwords)) badwords = [];
        const index = badwords.indexOf(word);
        if (index > -1) {
            badwords.splice(index, 1);
            await this.setGroupSetting(botNumber, groupId, 'badwords', badwords);
            return true;
        }
        return false;
    }

    async getBadwords(botNumber, groupId) {
        const badwords = await this.getGroupSetting(botNumber, groupId, 'badwords', []);
        return Array.isArray(badwords) ? badwords : [];
    }

    async setBadwordAction(botNumber, groupId, action) {
        return this.setGroupSetting(botNumber, groupId, 'badwordaction', action);
    }

    async getBadwordAction(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'badwordaction', 'delete');
    }

    async setBadwordStatus(botNumber, groupId, enabled) {
        return this.setGroupSetting(botNumber, groupId, 'antibadword', enabled);
    }

    async getBadwordStatus(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'antibadword', false);
    }

    // ==================== ANTISTICKER SETTINGS ====================

    async setAntistickerStatus(botNumber, groupId, enabled) {
        return this.setGroupSetting(botNumber, groupId, 'antisticker', enabled);
    }

    async getAntistickerStatus(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'antisticker', false);
    }

    async setAntistickerAction(botNumber, groupId, action) {
        return this.setGroupSetting(botNumber, groupId, 'antistickeraction', action);
    }

    async getAntistickerAction(botNumber, groupId) {
        return await this.getGroupSetting(botNumber, groupId, 'antistickeraction', 'delete');
    }

    // ==================== CACHE MANAGEMENT ====================

    clearCache(botNumber = null) {
        if (botNumber) {
            for (const key of this.cache.keys()) {
                if (key.startsWith(`${botNumber}:`)) {
                    this.cache.delete(key);
                }
            }
        } else {
            this.cache.clear();
        }
    }
}

// ✅ CREATE AND EXPORT THE INSTANCE
const dbManager = new DatabaseManager();
module.exports = dbManager;