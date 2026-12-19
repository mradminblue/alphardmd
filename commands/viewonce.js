'use strict';

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// ── Command ──────────────────────────────────────────────
//
// .viewonce (reply to view-once image / video / audio / text)
// .vv       (alias)
//
// Dispatcher owns validation via Q: quoted message required,
// args.quoted is the raw quotedMessage, wrappers intact.
// Engine owns permission via S label.
// Command owns unwrap + download only.
//

function unwrapViewOnce(quoted) {
    if (!quoted) return null;
    if (quoted.imageMessage) return { type: 'image', msg: quoted.imageMessage };
    if (quoted.videoMessage) return { type: 'video', msg: quoted.videoMessage };
    if (quoted.audioMessage) return { type: 'audio', msg: quoted.audioMessage };
    if (quoted.conversation) return { type: 'text', text: quoted.conversation };
    if (quoted.extendedTextMessage?.text) return { type: 'text', text: quoted.extendedTextMessage.text };

    const wrappers = [
        quoted.viewOnceMessage?.message,
        quoted.viewOnceMessageV2?.message,
        quoted.viewOnceMessageV2Extension?.message,
    ];
    for (const w of wrappers) {
        if (!w) continue;
        if (w.imageMessage) return { type: 'image', msg: w.imageMessage };
        if (w.videoMessage) return { type: 'video', msg: w.videoMessage };
        if (w.audioMessage) return { type: 'audio', msg: w.audioMessage };
        if (w.conversation) return { type: 'text', text: w.conversation };
        if (w.extendedTextMessage?.text) return { type: 'text', text: w.extendedTextMessage.text };
        if (typeof w === 'string') return { type: 'text', text: w };
    }
    return null;
}

async function viewonceCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const found = unwrapViewOnce(args.quoted);
    if (!found) {
        return { type: 'ERR', code: 'NOT_VO', quoted: true };
    }

    if (found.type === 'text') {
        return { type: 'TXT', code: 'VO_TEXT', data: { text: found.text }, quoted: true };
    }

    try {
        const stream = await downloadContentFromMessage(found.msg, found.type);
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const buffer = Buffer.concat(chunks);

        if (found.type === 'image') {
            return { type: 'IMG', buffer, caption: found.msg.caption || '', quoted: true };
        }
        if (found.type === 'video') {
            return { type: 'VID', buffer, caption: found.msg.caption || '', quoted: true };
        }
        return {
            type: 'AUD',
            buffer,
            mimetype: found.msg.mimetype || 'audio/mpeg',
            ptt: found.msg.ptt || false,
            quoted: true
        };
    } catch (e) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: e.message || String(e) },
            quoted: true
        };
    }
}

viewonceCommand.manifest = {
    name: 'viewonce', category:'general',
    aliases: ['vv'],
    inputs: 'Q',
    description: 'Open view-once image, video, audio or text'
};

module.exports = viewonceCommand;
module.exports.viewonceCommand = viewonceCommand;
module.exports.default = viewonceCommand;
