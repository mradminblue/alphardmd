//commands/autoreact.js

'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_EMOJIS = require('../lib/emojis.json');
const { buildUsage } = require('../lib/dispatcher');

const configManager = require('../lib/configManager');


// ── Config ─────────────────────────────────────────────

function normalizeConfig(raw) {

    if (!raw || typeof raw !== 'object') {
        return { mode: 'off', custom: [] };
    }

    const mode = ['off', 'dms', 'groups', 'all'].includes(raw.mode) ? raw.mode : 'off';

    const custom = Array.isArray(raw.custom) ? raw.custom
        .filter(c => c && (c.chatId || c.jid))
        .map(c => {

            // Old entries used `jid`.
            // New entries use `chatId`.
            // Both mean the SAME thing: a CHAT, not a person.
            const chatId = c.chatId || c.jid;

            return {
                chatId: chatId,
                digits: c.digits || String(chatId).split('@')[0].replace(/\D/g, ''),
                label: c.label || chatId,
                lid: c.lid || undefined,
                realJid: c.realJid || undefined
            };
        }) : [];

    return { mode, custom };
}

function getConfig() {
    return normalizeConfig(configManager.getJson('data/autoreact.json', { mode: 'off', custom: [] }));
}
function saveConfig(cfg) {
    configManager.setJson('data/autoreact.json', normalizeConfig(cfg));
}

// ── Helpers ──────────────────────────────────────────────

function digitsOf(jid) {
    return String(jid || '').split('@')[0].replace(/\D/g, '');
}

// Turn user input into a CHAT id.
// - "966..."         -> "966...@s.whatsapp.net" (a 1v1 DM chat)
// - "120363...@g.us" -> that group chat
// - "+966..."        -> same as 966, plus stripped
// No "gc", no "dms", no "group" here. Those are modes, not chats.
function normaliseChat(input) {

    if (!input) return null;

    let raw = String(input).trim().replace(/\s+/g, '').replace(/^\+/, '');

    if (raw.includes('@')) {
        const [id, domain] = raw.split('@');
        const digits = id.replace(/\D/g, '');
        return {
            chatId: `${digits}@${domain}`,
            digits,
            label: raw,
            lid: domain === 'lid' ? `${digits}@lid` : undefined
        };
    }

    let digits = raw.replace(/\D/g, '');

    if (digits.length === 10 && digits.startsWith('0')) {
        digits = '254' + digits.slice(1);
    }

    return {
        chatId: `${digits}@s.whatsapp.net`,
        digits,
        label: raw
    };
}

// Match ONLY chatId. Never match sender.
// That was the bug that made a person follow you everywhere.
function findCustom(chatId, cfg) {

    const d = digitsOf(chatId);

    return (cfg.custom || []).find(c =>
        c.chatId === chatId ||
        c.digits === d
    );
}

function pick(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
}

async function getLidForPN(sock, phoneOrJid) {

    try {

        const phone = String(phoneOrJid || '').replace(/[^0-9]/g, '');

        if (!phone || phone.length < 7) return null;

        if (typeof sock?.getLIDForPhoneNumber === 'function') {
            const lid = await sock.getLIDForPhoneNumber(phone);
            if (lid) return lid.replace(/:[0-9]+@/, '@');
        }

        if (sock?.signalRepository?.lidMapping?.getLIDForPN) {
            const lid = await sock.signalRepository.lidMapping.getLIDForPN(phone + '@s.whatsapp.net');
            if (lid) return String(lid).replace(/:[0-9]+@/, '@');
        }

    } catch {}

    return null;
}

async function getRealJidFromLid(sock, lidJid, groupJid) {

    try {

        const stripped = String(lidJid || '').replace(/:[0-9]+@/, '@');

        if (!stripped.endsWith('@lid')) return stripped;

        if (typeof sock?.getJidFromLid === 'function') {
            const real = await sock.getJidFromLid(stripped);
            if (real && real !== stripped) return String(real).replace(/:[0-9]+@/, '@');
        }

        if (groupJid?.endsWith('@g.us')) {
            const meta = await sock.groupMetadata(groupJid).catch(() => null);
            const lidNum = stripped.split('@')[0];
            const match = (meta?.participants || []).find(p => p.lid && String(p.lid).split('@')[0] === lidNum);
            if (match?.id) return String(match.id).replace(/:[0-9]+@/, '@');
        }

    } catch {}

    return null;
}

// ── Command ──────────────────────────────────────────────
//
// MODE (alone, no add):
//   .autoreact all     -> react in every chat
//   .autoreact groups  -> react in every group
//   .autoreact dms     -> react in every DM
//   .autoreact off     -> react nowhere (except custom)
//
// CUSTOM (alone, no mode word):
//   .autoreact add            -> add THIS chat
//   .autoreact add 966...    -> add 1v1 DM with 966, from anywhere
//   .autoreact add 120...@g.us -> add that group, from anywhere
//   .autoreact rem [chat]    -> same, but remove
//   .autoreact list / clear  -> list / clear custom chats
//
// INVALID (no mercy, show usage):
//   .autoreact add gc
//   .autoreact add group
//   .autoreact add dms
//   .autoreact add all
//

async function autoreactCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    const cfg = getConfig();

    const scope = args.listScope;
    const op = args.listOp;

    let target = args.user || args.target || null;

    // ── NO MIXING ──
    // add / rem + mode word = invalid. Show usage. No mercy.
    if ((op === 'add' || op === 'rem') && scope) {
        return {
            type: 'TXT',
            caption: 'USAGE',
            data: { usage: buildUsage(autoreactCommand.manifest, meta) },
            quoted: true
        };
    }

    // ── ADD ──
    if (op === 'add') {

        // No target? Use current chat.
        if (!target) target = chatId;

        const norm = normaliseChat(target);

        if (!norm.lid && norm.chatId?.endsWith('@s.whatsapp.net')) {
            const resolvedLid = await getLidForPN(sock, norm.digits);
            if (resolvedLid) norm.lid = resolvedLid;
        }

        if (norm.chatId?.endsWith('@lid')) {
            const real = await getRealJidFromLid(sock, norm.chatId, chatId);
            if (real) norm.realJid = real;
        }

        // FIXED: was STATE_ALREADY with state = label, printed
        // "autoreact is already in 966... state" - wrong.
        if (findCustom(norm.chatId, cfg)) {
            return { type: 'TXT', code: 'ALREADY_ADDED', data: { target: norm.label }, quoted: true };
        }

        cfg.custom.push(norm);
        saveConfig(cfg);

        return { type: 'TXT', code: 'ADDED', data: { target: norm.label }, quoted: true };
    }

    // ── REM ──
    if (op === 'rem') {

        if (!target) target = chatId;

        const norm = normaliseChat(target);
        const before = cfg.custom.length;

        cfg.custom = cfg.custom.filter(c =>
            c.chatId !== norm.chatId &&
            c.digits !== norm.digits &&
            c.lid !== norm.chatId &&
            (!norm.lid || c.lid !== norm.lid)
        );

        saveConfig(cfg);

        if (before === cfg.custom.length) {
            return { type: 'TXT', code: 'NOT_IN_LIST', data: { target: norm.label }, quoted: true };
        }

        return { type: 'TXT', code: 'REMOVED', data: { target: norm.label }, quoted: true };
    }

    // ── LIST ──
    if (op === 'list') {

        if (!cfg.custom.length) {
            return { type: 'TXT', code: 'LIST_EMPTY', quoted: true };
        }

        const list = cfg.custom.map((c, i) => `${i + 1}. ${c.label}`).join('\n');

        return { type: 'TXT', code: 'LIST', data: { count: cfg.custom.length, state: cfg.mode, list }, quoted: true };
    }

    // ── CLEAR ──
    if (op === 'clear') {

        if (!cfg.custom.length) {
            return { type: 'TXT', code: 'LIST_EMPTY', quoted: true };
        }

        cfg.custom = [];
        saveConfig(cfg);

        return { type: 'TXT', code: 'CLEARED', quoted: true };
    }

    // ── MODE ──
    // Only runs when there is NO op. So `.autoreact groups` works,
    // `.autoreact add groups` never reaches here, it died above.
    if (scope) {

        const newMode = { all: 'all', group: 'groups', groups: 'groups', dms: 'dms', off: 'off' }[scope];

        if (!newMode) {
            return {
                type: 'TXT',
                caption: 'USAGE',
                data: { usage: buildUsage(autoreactCommand.manifest, meta) },
                quoted: true
            };
        }

        if (cfg.mode === newMode) {
            return { type: 'TXT', code: 'STATE_ALREADY', data: { state: newMode }, quoted: true };
        }

        cfg.mode = newMode;
        saveConfig(cfg);

        return { type: 'TXT', code: 'STATE_CHANGED', data: { state: newMode }, quoted: true };
    }

    // ── USAGE ──
    return { type: 'TXT', caption: 'USAGE', data: { usage: buildUsage(autoreactCommand.manifest, meta) }, quoted: true };
}

autoreactCommand.manifest = {
    name: 'autoreact', category:'owner',
    aliases: [],
    inputs: 'L? @?|Ij?|Il?|Ic(here)?',
    description: 'Auto-react to messages',
    captions: {
        USAGE: '{usage}'
    }
};

// ── Worker ───────────────────────────────────────────────
// Reacts if THIS CHAT is in custom list, or mode allows it.
// Never checks who sent it.
// .autoreact add 966... = 1v1 DM chat only.
// 966 in a group = group chatId, not in custom -> NO react.

async function handleAutoreact(sock, message) {

    try {

        const cfg = getConfig();
        const chatId = message.key?.remoteJid;

        if (!chatId) return false;
        if (message.key?.fromMe) return false;

        const _raw = message.message?.conversation ||
            message.message?.extendedTextMessage?.text ||
            message.message?.imageMessage?.caption ||
            message.message?.videoMessage?.caption || '';

        const _prefix = typeof global.getPrefix === 'function' ? global.getPrefix() : '.';
        const _isCommand = _prefix ? _raw.trim().toLowerCase().startsWith(_prefix.toLowerCase()) : false;

        const isGroup = chatId.endsWith('@g.us');

        // Only chatId. No participant, no sender.
        const custom = findCustom(chatId, cfg);

        let shouldReact = false;

        if (custom) shouldReact = true;
        else if (cfg.mode === 'all') shouldReact = true;
        else if (cfg.mode === 'groups') shouldReact = isGroup;
        else if (cfg.mode === 'dms') shouldReact = !isGroup;

        if (shouldReact && _isCommand) shouldReact = false;
        if (!shouldReact) return false;

        const emoji = pick(DEFAULT_EMOJIS);

        await sock.sendMessage(chatId, { react: { text: emoji, key: message.key } });

        return true;

    } catch (e) {
        console.error('Error in handleAutoreact:', e);
        return false;
    }
}

module.exports = autoreactCommand;
module.exports.autoreactCommand = autoreactCommand;
module.exports.handleAutoreact = handleAutoreact;
module.exports.getConfig = getConfig