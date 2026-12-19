'use strict';

const { loadUserGroupData, saveUserGroupData } = require('./index');
const isAdmin = require('./isAdmin');
const { getStrings, chatLocale } = require('./strings');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;
const { renderCaption } = require('./output');

// ── Modes ──────────────────────────────────────────────────
const VALID_MODES = ['delete', 'kick', 'remove', 'warn'];

function getWarnLimit() {
    try {
        if (global.configManager && typeof global.configManager.get === 'function') {
            const v = global.configManager.get('WARN_COUNT');
            if (typeof v === 'number' && v > 0) return Math.floor(v);
        }
        if (global.config && typeof global.config.WARN_COUNT === 'number' && global.config.WARN_COUNT > 0) {
            return Math.floor(global.config.WARN_COUNT);
        }
        const cfg = require('../config.js');
        if (cfg && typeof cfg.WARN_COUNT === 'number' && cfg.WARN_COUNT > 0) return Math.floor(cfg.WARN_COUNT);
        if (cfg && cfg.config && typeof cfg.config.WARN_COUNT === 'number' && cfg.config.WARN_COUNT > 0) return Math.floor(cfg.config.WARN_COUNT);
    } catch (_) {}
    return 3;
}

// ── Config helpers ──────────────────────────────────────────
function getEnforcerConfig(groupId, enforcerName) {
    try {
        const data = loadUserGroupData();
        const cfg = data?.[enforcerName]?.[groupId];
        if (!cfg) return null;
        return { enabled: !!cfg.enabled, mode: VALID_MODES.includes(cfg.mode) ? cfg.mode : 'delete' };
    } catch (_) { return null; }
}

function setEnforcerConfig(groupId, enforcerName, enabled, mode) {
    try {
        const data = loadUserGroupData();
        if (!data[enforcerName]) data[enforcerName] = {};
        data[enforcerName][groupId] = {
            enabled: !!enabled,
            mode: VALID_MODES.includes(mode) ? mode : 'delete'
        };
        saveUserGroupData(data);
        return true;
    } catch (_) { return false; }
}

function removeEnforcerConfig(groupId, enforcerName) {
    try {
        const data = loadUserGroupData();
        if (data[enforcerName]?.[groupId]) delete data[enforcerName][groupId];
        saveUserGroupData(data);
        return true;
    } catch (_) { return false; }
}

function hasAnyEnforcerEnabled(groupId, enforcerNames) {
    try {
        const data = loadUserGroupData();
        const names = Array.isArray(enforcerNames) && enforcerNames.length ? enforcerNames : Array.from(registry.keys());
        for (const name of names) {
            if (data?.[name]?.[groupId]?.enabled) return true;
        }
        return false;
    } catch (_) { return false; }
}

function hasEnforcerConfig(groupId) {
    return hasAnyEnforcerEnabled(groupId);
}

// ── Warnings ────────────────────────────────────────────────
function getEnforcerWarning(groupId, userId, violation) {
    try {
        const data = loadUserGroupData();
        const v = data?.warnings?.[groupId]?.[userId]?.[violation];
        return typeof v === 'number' ? v : 0;
    } catch (_) { return 0; }
}

function incrementEnforcerWarning(groupId, userId, violation) {
    try {
        const data = loadUserGroupData();
        if (!data.warnings) data.warnings = {};
        if (!data.warnings[groupId]) data.warnings[groupId] = {};
        if (!data.warnings[groupId][userId]) data.warnings[groupId][userId] = {};
        if (typeof data.warnings[groupId][userId] === 'number') {
            const old = data.warnings[groupId][userId];
            data.warnings[groupId][userId] = { legacy: old };
        }
        if (typeof data.warnings[groupId][userId][violation] !== 'number') {
            data.warnings[groupId][userId][violation] = 0;
        }
        data.warnings[groupId][userId][violation]++;
        saveUserGroupData(data);
        return data.warnings[groupId][userId][violation];
    } catch (_) { return 0; }
}

function resetEnforcerWarning(groupId, userId, violation) {
    try {
        const data = loadUserGroupData();
        if (data?.warnings?.[groupId]?.[userId]?.[violation] !== undefined) {
            delete data.warnings[groupId][userId][violation];
            saveUserGroupData(data);
        }
        return true;
    } catch (_) { return false; }
}

// ── Punishment execution ────────────────────────────────────
// Uses MESSAGES templates + renderCaption for @{user} → @digits + mentions.
async function executePunishment(sock, chatId, message, senderId, violation, mode) {
    try {
        if (message?.key) {
            await sock.sendMessage(chatId, { delete: message.key });
        }
    } catch (e) {
        console.error(`[enforcer:${violation}] delete failed:`, e?.message || e);
        return false;
    }

    const send = async (template, data) => {
        const r = renderCaption(template, data, { messages: msgs(chatId) });
        return await sock.sendMessage(chatId, {
            text: r.text,
            mentions: r.mentions.length ? r.mentions : [senderId]
        });
    };

    const limit = getWarnLimit();

    if (mode === 'delete') return true;

    if (mode === 'kick') {
        try { await sock.groupParticipantsUpdate(chatId, [senderId], 'remove'); }
        catch (e) { console.error(`[enforcer:${violation}] kick failed:`, e?.message || e); }
        return true;
    }

    if (mode === 'remove') {
        try { await sock.groupParticipantsUpdate(chatId, [senderId], 'remove'); }
        catch (e) { console.error(`[enforcer:${violation}] remove kick failed:`, e?.message || e); }
        try { await send(msgs(chatId).REMOVED_FOR_VIOLATION, { user: senderId, violation }); } catch (_) {}
        resetEnforcerWarning(chatId, senderId, violation);
        return true;
    }

    if (mode === 'warn') {
        const count = incrementEnforcerWarning(chatId, senderId, violation);
        if (count >= limit) {
            try { await sock.groupParticipantsUpdate(chatId, [senderId], 'remove'); }
            catch (e) { console.error(`[enforcer:${violation}] warn kick failed:`, e?.message || e); }
            try { await send(msgs(chatId).KICKED_AFTER_WARNINGS, { user: senderId, limit, violation }); } catch (_) {}
            resetEnforcerWarning(chatId, senderId, violation);
        } else {
            try { await send(msgs(chatId).WARN, { user: senderId, count, limit, violation }); } catch (_) {}
        }
        return true;
    }

    return true;
}

// ── Registry ────────────────────────────────────────────────
const registry = new Map();

function registerEnforcer(def) {
    if (!def || !def.name || typeof def.detect !== 'function') {
        throw new Error('[enforcer] register needs { name, detect() }');
    }
    if (!def.manifest) {
        def.manifest = {
            name: def.name,
            aliases: [],
            inputs: 'C(delete,warn,kick,remove,off)?',
            description: `Enforce ${def.label || def.name}`, category: def.category || 'admin',
            captions: {}
        };
    }
    registry.set(def.name, def);
}

function listEnforcers() {
    return Array.from(registry.keys());
}

function getEnforcer(name) {
    return registry.get(name) || null;
}

function extractText(message) {
    return (
        message?.message?.conversation ||
        message?.message?.extendedTextMessage?.text ||
        message?.message?.imageMessage?.caption ||
        message?.message?.videoMessage?.caption ||
        ''
    );
}

// ── Runner — called from main.js pre-command ────────────────
async function runEnforcers(sock, a, b, c, d) {
    let chatId, message, senderId, text;
    if (b && typeof b === 'object' && b.key) {
        chatId = a; message = b; senderId = c; text = d;
    } else {
        message = a;
        chatId = message?.key?.remoteJid;
        senderId = message?.key?.participant || message?.key?.remoteJid;
        text = extractText(message);
    }
    if (!chatId || !chatId.endsWith('@g.us')) return false;
    if (message?.key?.fromMe) return false;
    if (!message?.message) return false;
    if (!senderId) return false;

    let firstHit = null;
    for (const [name, def] of registry) {
        try {
            const cfg = getEnforcerConfig(chatId, name);
            if (!cfg?.enabled) continue;
            let result = null;
            try { result = await def.detect(message, text || '', senderId); }
            catch (e) { console.error(`[enforcer:${name}] detect failed:`, e?.message || e); continue; }
            const hit = result === true || result?.hit === true;
            if (!hit) continue;
            firstHit = { name, def, cfg, violation: result?.reason || def.label || name };
            break;
        } catch (e) {
            console.error(`[enforcer:${name}] detect failed:`, e?.message || e);
            continue;
        }
    }
    if (!firstHit) return false;

    try {
        const { isBotAdmin, isSenderAdmin } = await isAdmin(sock, chatId, senderId);
        if (!isBotAdmin) return false;
        if (isSenderAdmin) return false;
    } catch (e) {
        console.error('[enforcer] isAdmin failed:', e?.message || e);
        return false;
    }

    try {
        await executePunishment(sock, chatId, message, senderId, firstHit.violation, firstHit.cfg.mode);
        return true;
    } catch (e) {
        console.error(`[enforcer:${firstHit.name}] punish failed:`, e?.message || e);
        return false;
    }
}

// ── Command worker ──────────────────────────────────────────
// Called by main.js hook via enforcerWorkerFactory → engine → dispatcher.
// Engine handles permission (commandManifest GA) + dispatcher handles C() parsing.
async function handleEnforcerCommand(sock, chatId, message, enforcerName, args, meta) {
    const def = getEnforcer(enforcerName);
    if (!def) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: enforcerName, error: 'ENFORCER_NOT_REGISTERED' },
            quoted: true
        };
    }

    let choice = null;
    if (Array.isArray(args)) {
        choice = args[0] ? String(args[0]).toLowerCase().trim() : null;
    } else if (args && typeof args === 'object') {
        choice = args.choice ? String(args.choice).toLowerCase().trim() : null;
    }

    if (!choice) {
        return { type: 'USAGE', quoted: true };
    }

    if (choice === 'off') {
        const cfg = getEnforcerConfig(chatId, enforcerName);
        if (!cfg?.enabled) {
            return {
                type: 'TXT',
                code: 'STATE_ALREADY',
                data: { command: enforcerName, state: 'off' },
                quoted: true
            };
        }
        removeEnforcerConfig(chatId, enforcerName);
        return {
            type: 'TXT',
            code: 'STATE_CHANGED',
            data: { command: enforcerName, state: 'off' },
            quoted: true
        };
    }

    if (!VALID_MODES.includes(choice)) {
        return { type: 'USAGE', quoted: true };
    }

    const existing = getEnforcerConfig(chatId, enforcerName);
    if (existing?.enabled && existing.mode === choice) {
        return {
            type: 'TXT',
            code: 'STATE_ALREADY',
            data: { command: enforcerName, state: choice },
            quoted: true
        };
    }

    setEnforcerConfig(chatId, enforcerName, true, choice);
    return {
        type: 'TXT',
        code: 'STATE_CHANGED',
        data: { command: enforcerName, state: choice },
        quoted: true
    };
}

// ── Worker factory for main.js hook ─────────────────────────
function enforcerWorkerFactory(name) {
    return async function enforcerWorker(sock, chatId, senderId, message, args, mentionedJids, meta) {
        return handleEnforcerCommand(sock, chatId, message, name, args, meta);
    };
}

module.exports = {
    getWarnLimit,
    VALID_MODES,
    getEnforcerConfig,
    setEnforcerConfig,
    removeEnforcerConfig,
    hasAnyEnforcerEnabled,
    hasEnforcerConfig,
    getEnforcerWarning,
    incrementEnforcerWarning,
    resetEnforcerWarning,
    executePunishment,
    handleEnforcerCommand,
    enforcerWorkerFactory,
    registerEnforcer,
    listEnforcers,
    getEnforcer,
    runEnforcers,
};