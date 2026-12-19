'use strict';
const configManager = require('./configManager');
const tenant = require('./tenant');
const tkey = (chatId) => (tenant.current()?.id || 'master') + ':' + chatId;
const FLEX_MS = 7000;
const timers = new Map();

function normalizeConfig(raw) {
    if (!raw || typeof raw !== 'object') return { mode: 'off', scope: 'off', custom: [] };
    const mode = ['typing', 'recording', 'random'].includes(raw.mode) ? raw.mode : 'off';
    const scope = mode === 'off' ? 'off'
        : ['all', 'group', 'dms'].includes(raw.scope) ? raw.scope : 'all';
    const custom = Array.isArray(raw.custom) ? raw.custom
        .filter(c => c && (c.chatId || c.jid))
        .map(c => {
            const chatId = c.chatId || c.jid;
            return {
                chatId,
                digits: c.digits || String(chatId).split('@')[0].replace(/\D/g, ''),
                label: c.label || chatId,
                mode: ['typing', 'recording', 'random'].includes(c.mode) ? c.mode : 'typing',
                lid: c.lid || undefined,
                realJid: c.realJid || undefined
            };
        }) : [];
    return { mode, scope, custom };
}
function getConfig() {
    return normalizeConfig(configManager.getJson('data/presence.json', { mode: 'off', scope: 'off', custom: [] }));
}
function saveConfig(cfg) {
    configManager.setJson('data/presence.json', normalizeConfig(cfg));
}
function digitsOf(jid) { return String(jid || '').split('@')[0].replace(/\D/g, ''); }
function normaliseChat(input) {
    const raw = String(input || '').trim().replace(/\s+/g, '').replace(/^\+/, '');
    if (raw.includes('@')) {
        const [id, domain] = raw.split('@');
        const digits = id.replace(/\D/g, '');
        return { chatId: `${digits}@${domain}`, digits, label: raw, lid: domain === 'lid' ? `${digits}@lid` : undefined };
    }
    const digits = raw.replace(/\D/g, '');
    return { chatId: `${digits}@s.whatsapp.net`, digits, label: raw };
}
function findCustom(chatId, cfg) {
    const d = digitsOf(chatId);
    return (cfg.custom || []).find(c =>
        c.chatId === chatId || c.lid === chatId || c.realJid === chatId ||
        ((c.chatId.endsWith('@s.whatsapp.net') || c.chatId.endsWith('@lid')) && c.digits === d)
    );
}
function stopPresence(sock, chatId) {
    for (const k of [tkey(chatId), tkey(chatId) + ':mid']) {
        if (timers.has(k)) { clearTimeout(timers.get(k)); timers.delete(k); }
    }
    try { sock.sendPresenceUpdate('paused', chatId); } catch {}
}
async function startPresence(sock, chatId, mode) {
    stopPresence(sock, chatId);
    if (mode === 'random') {
        const first = Math.random() < 0.5 ? 'composing' : 'recording';
        const second = first === 'composing' ? 'recording' : 'composing';
        try { await sock.sendPresenceUpdate(first, chatId); } catch {}
        timers.set(tkey(chatId) + ':mid', setTimeout(() => {
            sock.sendPresenceUpdate(second, chatId).catch(() => {});
        }, FLEX_MS / 2));
    } else {
        try { await sock.sendPresenceUpdate(mode === 'recording' ? 'recording' : 'composing', chatId); } catch {}
    }
    timers.set(tkey(chatId), setTimeout(() => {
        timers.delete(tkey(chatId)); timers.delete(tkey(chatId) + ':mid');
        try { sock.sendPresenceUpdate('paused', chatId); } catch {}
    }, FLEX_MS));
}
async function handlePresence(sock, chatId) {
    if (!chatId) return false;
    const cfg = getConfig();
    const custom = findCustom(chatId, cfg);
    let mode = custom ? custom.mode : null;
    if (!mode && cfg.mode !== 'off') {
        const isGroup = chatId.endsWith('@g.us');
        if (cfg.scope === 'all' || (cfg.scope === 'group' && isGroup) || (cfg.scope === 'dms' && !isGroup)) mode = cfg.mode;
    }
    if (!mode) return false;
    await startPresence(sock, chatId, mode);
    return true;
}
function makePresenceCommand(name, forcedMode, description) {
    async function command(sock, chatId, senderId, message, args, mentionedJids, meta) {
        const cfg = getConfig();
        const scope = args.listScope, op = args.listOp;
        const target = args.user || args.target || chatId;
        const txt = (code, data) => ({ type: 'TXT', code, data: { command: name, ...data }, quoted: true });

        if ((op === 'add' || op === 'rem') && scope) return { type: 'USAGE' };

        if (op === 'add') {
            const norm = normaliseChat(target);
            const existing = findCustom(norm.chatId, cfg);
            if (existing && existing.mode === forcedMode) return txt('ALREADY_ADDED', { target: norm.label });
            if (existing) { existing.mode = forcedMode; existing.label = norm.label; }
            else cfg.custom.push({ ...norm, mode: forcedMode });
            saveConfig(cfg);
            return txt('ADDED', { target: norm.label });
        }
        if (op === 'rem') {
            const norm = normaliseChat(target);
            const existing = findCustom(norm.chatId, cfg);
            if (!existing || existing.mode !== forcedMode) return txt('NOT_IN_LIST', { target: norm.label });
            cfg.custom = cfg.custom.filter(c => c !== existing);
            saveConfig(cfg);
            return txt('REMOVED', { target: norm.label });
        }
        if (op === 'list') {
            if (!cfg.custom.length) return txt('LIST_EMPTY', {});
            const list = cfg.custom.map((c, i) => `${i + 1}. ${c.label} → ${c.mode}`).join('\n');
            return txt('LIST', { count: cfg.custom.length, state: cfg.mode === 'off' ? 'off' : `${cfg.mode}/${cfg.scope}`, list });
        }
        if (op === 'clear') {
            const before = cfg.custom.length;
            cfg.custom = cfg.custom.filter(c => c.mode !== forcedMode);
            if (before === cfg.custom.length) return txt('LIST_EMPTY', {});
            saveConfig(cfg);
            return txt('CLEARED', {});
        }
        if (scope === 'off') {
            if (cfg.mode === 'off') return txt('STATE_ALREADY', { state: 'off' });
            cfg.mode = 'off'; cfg.scope = 'off'; saveConfig(cfg);
            return txt('STATE_CHANGED', { state: 'off' });
        }
        if (scope) {
            if (cfg.mode === forcedMode && cfg.scope === scope) return txt('STATE_ALREADY', { state: scope });
            cfg.mode = forcedMode; cfg.scope = scope; saveConfig(cfg);
            return txt('STATE_CHANGED', { state: scope });
        }
        return { type: 'USAGE' };
    }
    command.manifest = { name, category:'owner', aliases: [], inputs: 'L? @?|Ij?|Il?|Ic(here)?', description };
    return command;
}
module.exports = { handlePresence, stopPresence, getConfig, makePresenceCommand };
