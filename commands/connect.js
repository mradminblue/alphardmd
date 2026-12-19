'use strict';
const fs = require('fs');
const path = require('path');
const landlord = require('../lib/landlord');
const tenant = require('../lib/tenant');
const { getOwnerNumber } = require('../lib/isOwner');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

const { getAliases } = require('../lib/aliases');
const txt = (code, data) => ({ type: 'TXT', code, data: data || {}, quoted: true });
function cmdName(locale, canonical) {
    const aliases = getAliases(locale || 'en');
    const hit = Object.keys(aliases).find(k => aliases[k] === canonical && k.length > 2);
    return hit || canonical;
}
const digits = (s) => String(s || '').replace(/[^0-9]/g, '');

function guard(senderId, message) {
    if (!tenant.isMaster()) return 'BOT_MASTER_ONLY';
    if (!message?.key?.fromMe && digits(senderId) !== getOwnerNumber()) return 'BOT_OWNER_ONLY';
    return null;
}

function parseCreds(raw) {
    if (!raw) return null;
    let s = String(raw).trim();
    if (s.includes(';;;')) s = s.split(';;;').pop().trim(); // VANGUARD-MD;;;base64 etc
    const tryJson = (x) => { try { const j = JSON.parse(x); return j?.me?.id ? j : null; } catch { return null; } };
    return tryJson(s) || tryJson(Buffer.from(s.replace(/\s+/g, ''), 'base64').toString('utf8'));
}

function unwrap(m) {
    return m?.ephemeralMessage?.message || m?.viewOnceMessage?.message || m?.viewOnceMessageV2?.message || m;
}

async function candidates(message, args) {
    const out = [];
    if (args.free) out.push(args.free);
    const self = unwrap(message.message);
    const ctx = self?.extendedTextMessage?.contextInfo || self?.documentMessage?.contextInfo || {};
    const quoted = unwrap(ctx.quotedMessage);
    const qText = quoted?.conversation || quoted?.extendedTextMessage?.text || quoted?.documentMessage?.caption || '';
    if (qText) out.push(qText);
    const vcard = quoted?.contactMessage?.vcard || '';
    const waid = vcard.match(/waid=(\d+)/);
    if (waid) out.push(waid[1]);
    for (const doc of [self?.documentMessage, quoted?.documentMessage]) {
        if (!doc) continue;
        try {
            const stream = await downloadContentFromMessage(doc, 'document');
            let buf = Buffer.alloc(0);
            for await (const chunk of stream) buf = Buffer.concat([buf, chunk]);
            out.push(buf.toString('utf8'));
        } catch (e) { console.error('[connect] doc download failed:', e.message); }
    }
    return out;
}

async function connectCommand(sock, chatId, senderId, message, args, mentioned, meta) {
    const denied = guard(senderId, message);
    if (denied) return txt(denied);
    const disconnectCmd = cmdName(meta?.locale, 'disconnect');
    const cands = await candidates(message, args);
    if (!cands.length) return txt('BOT_CONNECT_USAGE');

    for (const c of cands) {
        const creds = parseCreds(c);
        if (!creds) continue;
        const num = digits(String(creds.me.id).split(':')[0].split('@')[0]);
        if (landlord.registry.has(num)) return txt('BOT_ALREADY_RUNNING', { number: num, disconnectCmd });
        const dir = path.join(landlord.SESSIONS_DIR, num);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'creds.json'), JSON.stringify(creds, null, 2));
        return (await landlord.spawn(num))
            ? txt('BOT_CONNECTED_CREDS', { number: num })
            : txt('BOT_SPAWN_REFUSED', { number: num });
    }

    const num = digits(cands.join(' ')).match(/\d{7,15}/)?.[0];
    if (!num) return txt('BOT_NOTHING_FOUND');
    if (landlord.registry.has(num)) return txt('BOT_ALREADY_RUNNING', { number: num, disconnectCmd });
    try {
        const code = await landlord.pair(num);
        return txt('BOT_PAIRING_CODE', { number: num, code });
    } catch (e) {
        return txt('BOT_PAIRING_FAILED', { number: num, error: e.message });
    }
}
connectCommand.manifest = { name: 'connect', category: 'owner', aliases: [], inputs: 'F?', description: 'Connect a sub-bot (number, creds, session id, quoted file/contact)' };
module.exports = connectCommand;
module.exports.connectCommand = connectCommand;
module.exports.guard = guard;
module.exports.cmdName = cmdName;
module.exports.txt = txt;
