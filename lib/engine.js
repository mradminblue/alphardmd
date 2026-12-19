'use strict';

// Slow CDNs (RTT >250ms) lose Node's happy-eyeballs race and ETIMEDOUT
try { require('net').setDefaultAutoSelectFamilyAttemptTimeout(5000); } catch (_) {}
try { require('dns').setDefaultResultOrder('ipv4first'); } catch (_) {}

const dispatcher = require('./dispatcher');
const output = require('./output');
const { getLabel, canRun, denyMessage } = require('./commandManifest');
const { getStrings } = require('./strings');
const isAdmin = require('./isAdmin');
const settings = require('../settings');

let isSudoFn = null;
try { isSudoFn = require('./index').isSudo; } catch (_) {}

let isOwnerOrSudoFn = null;
try { isOwnerOrSudoFn = require('./isOwner'); } catch (_) {}

// ── Phase → message code (phase text + reaction) ────────────
const PHASE_TEXT = {
    WAIT: 'PLEASE_WAIT',
    SEARCH: 'SEARCHING',
    DOWNLOAD: 'DOWNLOADING',
    UPLOAD: 'UPLOADING',
    PROCESS_MEDIA: 'PROCESSING_MEDIA'
};

async function buildCtx(sock, chatId, senderId, message, label) {
    const isGroup = chatId.endsWith('@g.us');
    const isOwner = !!message.key?.fromMe;
    const L = String(label || '').toUpperCase();
    let isSudo = false;
    if (L.includes('S') && isSudoFn) {
        isSudo = await isSudoFn(senderId).catch(() => false);
    }
    if (!isOwner && isOwnerOrSudoFn && L.includes('S')) {
        try {
            const r = isOwnerOrSudoFn(senderId, sock, chatId);
            const v = (r && typeof r.then === 'function') ? await r : !!r;
            if (v) isSudo = true;
        } catch (_) {}
    }
    let isSenderAdmin = false, isBotAdmin = false;
    if ((L.includes('A') || L.includes('B') || L.includes('P')) && isGroup) {
        const r = await isAdmin(sock, chatId, senderId).catch(() => ({}));
        isSenderAdmin = !!r.isSenderAdmin;
        isBotAdmin = !!r.isBotAdmin;
    }
    return { isGroup, isOwner, isSudo, isSenderAdmin, isBotAdmin };
}

async function run(fn, name, sock, chatId, senderId, message, args, mentionedJids, meta) {
    meta = meta || {};
    const rawManifest = fn.manifest || {};
    const manifest = rawManifest.name ? rawManifest : { ...rawManifest, name };
    const inputs = String(manifest.inputs || '').trim();
    const isNoInputs = !inputs || inputs === '.';

    const engineMeta = {
        ...meta,
        prefix: meta.prefixUsed || '',
        alias: meta.aliasUsed || name,
        locale: meta.locale || process.env.BOT_LOCALE || settings.locale || 'en',
        ctx: null
    };

    // ── 1. Permission guard FIRST (deny before showing usage) ─
    const label = getLabel(name);
    if (label !== 'F') {
        engineMeta.ctx = await buildCtx(sock, chatId, senderId, message, label);
        if (!canRun(name, engineMeta.ctx)) {
            await output.render(sock, chatId, message,
                { type: 'TXT', text: denyMessage(name, engineMeta.ctx, engineMeta.locale), quoted: true },
                manifest, engineMeta);
            return;
        }
    }

    // ── 2. Parse input ───────────────────────────────────────
    let parsedArgs = args;
    if (isNoInputs) {
        parsedArgs = {};
    } else if (meta.skipDispatcher) {
        // AI router passes an array of tokens — parse via bodyOverride instead of leaking raw array
        if (args && !Array.isArray(args) && typeof args === 'object') {
            parsedArgs = args;
        } else {
            const bodyOverride = Array.isArray(args) ? args.join(' ') : String(args || '');
            const result = dispatcher.dispatch(message, manifest, {
                prefixUsed: '',
                aliasUsed: name,
                locale: engineMeta.locale,
                bodyOverride
            });
            if (!result.ok) {
                await output.render(sock, chatId, message,
                    { type: 'TXT', text: result.usage, quoted: true },
                    manifest, engineMeta);
                return;
            }
            parsedArgs = result.args;
        }
    } else {
        const result = dispatcher.dispatch(message, manifest, {
            prefixUsed: meta.prefixUsed || '',
            aliasUsed: meta.aliasUsed || name,
            locale: engineMeta.locale
        });
        if (!result.ok) {
            await output.render(sock, chatId, message,
                { type: 'TXT', text: result.usage, quoted: true },
                manifest, engineMeta);
            return;
        }
        parsedArgs = result.args;
    }

    // ── 3. Attach helpers (post-permission & parse) ──────────
    engineMeta.send = async (report) =>
        output.render(sock, chatId, message, report, manifest, engineMeta);

    engineMeta.react = async (key) => {
        const emoji = getStrings(engineMeta.locale).REACTIONS[key];
        if (!emoji) return null;
        return await output.render(sock, chatId, message,
            { type: 'RCT', emoji, quoted: false },
            manifest, engineMeta);
    };

    // phase = reaction + status text; returns WAMessage so worker can EDT/DEL it later
    engineMeta.phase = async (phaseName, data) => {
        const emoji = getStrings(engineMeta.locale).REACTIONS[phaseName];
        if (emoji) {
            await output.render(sock, chatId, message,
                { type: 'RCT', emoji, quoted: false },
                manifest, engineMeta);
        }
        const code = PHASE_TEXT[phaseName];
        if (code) {
            return await output.render(sock, chatId, message,
                { type: 'TXT', code, data: data || {}, quoted: true },
                manifest, engineMeta);
        }
        return null;
    };

    engineMeta.later = (delayMs, cb) => {
        setTimeout(async () => {
            try {
                const report = await cb();
                if (report && (report.type || Array.isArray(report))) {
                    await output.render(sock, chatId, message, report, manifest, engineMeta);
                }
            } catch (err) {
                try {
                    await output.render(sock, chatId, message, {
                        type: 'ERR',
                        code: 'ERROR_IN_COMMAND',
                        data: { command: name, error: err.message || String(err) },
                        quoted: true
                    }, manifest, engineMeta);
                } catch (_) {}
            }
        }, delayMs);
    };

    // ── 4. Run worker ────────────────────────────────────────
    let report;
    try {
        report = await fn(sock, chatId, senderId, message, parsedArgs, mentionedJids, engineMeta);
    } catch (err) {
        console.error(`[engine.worker] ${name} threw:`, err);
        report = {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: name, error: err.message || String(err) },
            quoted: true
        };
    }

    // ── 5. Render ────────────────────────────────────────────
    if (report && (report.type || Array.isArray(report))) {
        try {
            const renderResult = await output.render(sock, chatId, message, report, manifest, engineMeta);
            // Auto-✅ only on genuine success (skip errors, internal sendError, USAGE, NON, RCT, PHS)
            if (renderResult && !renderResult._isError && !['ERR', 'RCT', 'NON', 'PHS', 'USAGE'].includes(report.type)) {
                try {
                    await output.render(sock, chatId, message,
                        { type: 'RCT', emoji: getStrings(engineMeta.locale).REACTIONS.SUCCESS, quoted: false },
                        manifest, engineMeta);
                } catch (_) {}
            }
        } catch (err) {
            console.error(`[engine.render] ${name} failed:`, err);
        }
    }
}

module.exports = { run };
