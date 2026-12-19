'use strict';
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const settings = require('../settings');

async function stickerCommand(sock, chatId, senderId, message, args) {
    const q = args.quoted;
    const media = q.imageMessage || q.videoMessage || q.documentMessage;
    if (q.documentMessage && !/image|video|gif/.test(media.mimetype || ''))
        return { type: 'ERR', code: 'REPLY_TO_MEDIA', quoted: true };
    try {
        const kind = q.imageMessage ? 'image' : q.videoMessage ? 'video' : 'document';
        const stream = await downloadContentFromMessage(media, kind);
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        return { type: 'STK', buffer: Buffer.concat(chunks), packname: settings.packname || undefined, quoted: true };
    } catch (e) {
        console.error('[sticker] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
stickerCommand.manifest = { name: 'sticker', category:'sticker', aliases: ['s'], inputs: 'QP|QV|QD', description: 'Make sticker from image/video' };
module.exports = stickerCommand;
module.exports.stickerCommand = stickerCommand;
module.exports.default = stickerCommand;
