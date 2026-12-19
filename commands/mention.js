'use strict';

const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { extractMentionedJids, extractRawText } = require('../lib/dispatcher');
const { tChat } = require('../lib/strings');

const configManager = require('../lib/configManager');
const ASSETS_DIR = path.join(__dirname, '..', 'assets');

function loadState() {
    const state = configManager.getJson('data/mention.json', { enabled: false, assetPath: '', type: 'text' });
    if (typeof state.assetPath === 'string' && state.assetPath.endsWith('mention_default.webp')) {
        return { enabled: !!state.enabled, assetPath: '', type: 'text' };
    }
    return state;
}
function saveState(state) {
    configManager.setJson('data/mention.json', state);
}

// ── Detection (non-command path, called from main.js) ───────
async function handleMentionDetection(sock, chatId, message) {
    try {
        if (message.key?.fromMe) return;
        const state = loadState();
        if (!state.enabled) return;

        // Same bot matching as chatbot: numeric part only, id + lid
        const botNums = new Set();
        for (const raw of [sock.user?.id || sock.user?.jid, sock.user?.lid]) {
            if (!raw) continue;
            const n = String(raw).split(':')[0].split('@')[0];
            if (n) botNums.add(n);
        }
        if (!botNums.size) return;
        const matchesBot = jid =>
            !!jid && botNums.has(String(jid).split('@')[0].split(':')[0]);

        const mentioned = extractMentionedJids(message);
        if (mentioned.length) {
            if (!mentioned.some(matchesBot)) return;
        } else {
            // Heuristic: bot number typed as plain text
            const rawText = extractRawText(message);
            if (!rawText) return;
            const compact = rawText.replace(/\s+/g, '');
            if (![...botNums].some(n => new RegExp(`@?${n}\\b`).test(compact))) return;
        }

        const assetPath = state.assetPath && path.join(__dirname, '..', state.assetPath);
        if (!assetPath || !fs.existsSync(assetPath)) {
            await sock.sendMessage(chatId, { text: tChat(chatId, 'MENTION_HI') }, { quoted: message });
            return;
        }

        try {
            const buf = fs.readFileSync(assetPath);
            let payload;
            if (state.type === 'sticker') payload = { sticker: buf };
            else if (state.type === 'image') payload = { image: buf };
            else if (state.type === 'video') {
                payload = { video: buf };
                if (state.gifPlayback) payload.gifPlayback = true;
            } else if (state.type === 'audio') {
                payload = { audio: buf, mimetype: state.mimetype || 'audio/mpeg' };
                if (typeof state.ptt === 'boolean') payload.ptt = state.ptt;
            } else if (state.type === 'file') {
                payload = {
                    document: buf,
                    mimetype: state.mimetype || 'application/octet-stream',
                    fileName: state.fileName || path.basename(assetPath)
                };
            } else if (state.type === 'text') payload = { text: buf.toString('utf8') };
            else payload = { text: tChat(chatId, 'MENTION_HI') };
            await sock.sendMessage(chatId, payload, { quoted: message });
        } catch (e) {
            console.error('mention send error:', e);
            await sock.sendMessage(chatId, { text: tChat(chatId, 'MENTION_HI') }, { quoted: message });
        }
    } catch (err) {
        console.error('handleMentionDetection error:', err);
    }
}

// ── Save quoted media (MS guarantees a settable quoted msg) ─
const MS_MAP = {
    S: ['stickerMessage', 'sticker'],
    P: ['imageMessage', 'image'],
    V: ['videoMessage', 'video'],
    A: ['audioMessage', 'audio'],
    D: ['documentMessage', 'file'],
    T: [null, 'text']
};

async function saveMentionMedia(qMsg, mediaType) {
    const [dataType, type] = MS_MAP[mediaType];

    let buf;
    if (type === 'text') {
        buf = Buffer.from(qMsg.conversation || qMsg.extendedTextMessage?.text || '', 'utf8');
        if (!buf.length) return { type: 'TXT', code: 'ERROR_IN_COMMAND', data: { error: 'EMPTY_TEXT' }, quoted: true };
    } else {
        try {
            const kind = type === 'file' ? 'document' : type;
            const stream = await downloadContentFromMessage(qMsg[dataType], kind);
            const chunks = [];
            for await (const chunk of stream) chunks.push(chunk);
            buf = Buffer.concat(chunks);
        } catch (e) {
            console.error('mention download error:', e);
            return { type: 'TXT', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_MEDIA' }, quoted: true };
        }
    }

    if (buf.length > 1024 * 1024) {
        return { type: 'TXT', code: 'FILE_TOO_LARGE', quoted: true };
    }

    let mimetype = qMsg[dataType]?.mimetype || '';
    const fileName = qMsg.documentMessage?.fileName || '';
    let ext = 'bin';
    if (type === 'sticker') ext = 'webp';
    else if (type === 'image') ext = mimetype.includes('png') ? 'png' : 'jpg';
    else if (type === 'video') ext = 'mp4';
    else if (type === 'text') ext = 'txt';
    else if (type === 'file') {
        ext = (path.extname(fileName).slice(1) || 'bin').toLowerCase();
        if (!mimetype) mimetype = 'application/octet-stream';
    } else if (type === 'audio') {
        if (mimetype.includes('ogg') || mimetype.includes('opus')) { ext = 'ogg'; mimetype = 'audio/ogg; codecs=opus'; }
        else if (mimetype.includes('aac')) { ext = 'aac'; mimetype = 'audio/aac'; }
        else if (mimetype.includes('wav')) { ext = 'wav'; mimetype = 'audio/wav'; }
        else if (mimetype.includes('m4a') || mimetype.includes('mp4')) { ext = 'm4a'; mimetype = 'audio/mp4'; }
        else { ext = 'mp3'; mimetype = 'audio/mpeg'; }
    }

    try {
        fs.mkdirSync(ASSETS_DIR, { recursive: true });
        for (const f of fs.readdirSync(ASSETS_DIR)) {
            if (f.startsWith('mention_custom.')) {
                try { fs.unlinkSync(path.join(ASSETS_DIR, f)); } catch {}
            }
        }
        fs.writeFileSync(path.join(ASSETS_DIR, `mention_custom.${ext}`), buf);
    } catch (e) {
        console.error('mention write error:', e);
        return { type: 'TXT', code: 'ERROR_IN_COMMAND', data: { error: 'SAVE_FILE_FAILED' }, quoted: true };
    }

    const state = loadState();
    state.assetPath = `assets/mention_custom.${ext}`;
    state.type = type;
    delete state.mimetype;
    delete state.ptt;
    delete state.gifPlayback;
    delete state.fileName;
    if (type === 'audio' || type === 'file') state.mimetype = mimetype;
    if (type === 'audio') state.ptt = !!qMsg.audioMessage?.ptt;
    if (type === 'video') state.gifPlayback = !!qMsg.videoMessage?.gifPlayback;
    if (type === 'file' && fileName) state.fileName = fileName;
    saveState(state);

    return { type: 'TXT', code: 'TASK_COMPLETE', quoted: true };
}

// ── Worker ───────────────────────────────────────────────────
async function mentionCommand(sock, chatId, senderId, message, args) {
    if (args.choice === 'status') {
        const s = loadState();
        return { type: 'TXT', code: 'STATUS', data: { state: s.enabled ? 'ON' : 'OFF' }, quoted: true };
    }
    if (args.mediaSet) {
        return saveMentionMedia(args.mediaSet.quoted, args.mediaSet.mediaType);
    }
    const state = loadState();
    state.enabled = args.toggle;
    saveState(state);
    return { type: 'TXT', code: 'STATE_CHANGED', data: { state: args.toggle ? 'ON' : 'OFF' }, quoted: true };
}
mentionCommand.manifest = { name: 'mention', category:'owner', aliases: [], inputs: 'T|C(status)|MS', description: 'Auto-reply when the bot is mentioned', captions: { USAGE: '{usage}' } };

module.exports = mentionCommand;
module.exports.mentionCommand = mentionCommand;
module.exports.default = mentionCommand;
module.exports.handleMentionDetection = handleMentionDetection;
