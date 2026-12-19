'use strict';
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const settings = require('../settings');
const exif = require('../lib/exif');

async function stickercropCommand(sock, chatId, senderId, message, args) {
    const q = args.quoted;
    const media = q.imageMessage || q.videoMessage || q.stickerMessage || q.documentMessage;
    if (q.documentMessage && !/image|video|gif/.test(media.mimetype || ''))
        return { type: 'ERR', code: 'REPLY_TO_MEDIA', quoted: true };
    try {
        const kind = q.imageMessage ? 'image' : q.videoMessage ? 'video' : q.stickerMessage ? 'sticker' : 'document';
        const stream = await downloadContentFromMessage(media, kind);
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        return { type: 'STK', buffer: Buffer.concat(chunks), crop: true, emojis: ['✂️'], packname: settings.packname || undefined, quoted: true };
    } catch (e) {
        console.error('[stickercrop] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}

async function stickercropFromBuffer(inputBuffer, isAnimated) {
    const webpBuf = isAnimated
        ? await exif.videoToWebp(inputBuffer, { crop: true })
        : await exif.imageToWebp(inputBuffer, { crop: true });
    return exif.writeExifWebp(webpBuf, { packname: settings.packname || 'DACH XMD LITE', emojis: ['✂️'] });
}

stickercropCommand.manifest = { name: 'stickercrop', category:'sticker', aliases: ['crop'], inputs: 'QP|QV|QS|QD', description: 'Cropped square sticker from image/video' };
module.exports = stickercropCommand;
module.exports.stickercropCommand = stickercropCommand;
module.exports.stickercropFromBuffer = stickercropFromBuffer;
module.exports.default = stickercropCommand;
