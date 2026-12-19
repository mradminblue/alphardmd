'use strict';

// ── Command ──────────────────────────────────────────────
//
// .dump (reply to a message)
//
// Dispatcher owns validation via Q: quoted message required,
// args.quoted is the raw quotedMessage.
// Engine owns permission via S label.
// Command owns deep extraction only.
//

function quotedContext(message) {
    const content = message.message || {};
    for (const key of Object.keys(content)) {
        const ctx = content[key]?.contextInfo;
        if (ctx?.quotedMessage) return ctx;
    }
    return null;
}

function extractDeep(msgObj, depth = 0) {
    if (!msgObj || depth > 5) return null;
    const clone = { ...msgObj };
    const ctxInfo =
        clone.extendedTextMessage?.contextInfo ||
        clone.imageMessage?.contextInfo ||
        clone.videoMessage?.contextInfo ||
        clone.audioMessage?.contextInfo ||
        clone.documentMessage?.contextInfo ||
        clone.stickerMessage?.contextInfo;
    if (ctxInfo?.quotedMessage) {
        clone.__quotedMessage = extractDeep(ctxInfo.quotedMessage, depth + 1);
    }
    return clone;
}

async function dumpCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        const ctx = quotedContext(message);
        const inspection = {
            _meta: {
                quotedSender: ctx?.participant || ctx?.remoteJid || null,
                quotedStanzaId: ctx?.stanzaId || null,
                chatJid: chatId,
                originalMessageKey: message.key
            },
            message: extractDeep(args.quoted)
        };

        const json = JSON.stringify(inspection, null, 2);
        if (Buffer.byteLength(json, 'utf8') > 3000) {
            return {
                type: 'DOC',
                buffer: Buffer.from(json, 'utf8'),
                fileName: 'message_dump.json',
                mimetype: 'application/json',
                quoted: true
            };
        }
        return { type: 'TXT', text: json, quoted: true };
    } catch (e) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: e.message || String(e) },
            quoted: true
        };
    }
}

dumpCommand.manifest = {
    name: 'dump', category:'owner',
    aliases: [],
    inputs: 'Q',
    description: 'Deep message inspector, reply to a message'
};

module.exports = dumpCommand;
module.exports.dumpCommand = dumpCommand;
module.exports.default = dumpCommand;
