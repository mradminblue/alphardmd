'use strict';
const Jimp = require('jimp');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function blurCommand(sock, chatId, senderId, message, args) {
    const image = args.quoted.imageMessage;
    try {
        const stream = await downloadContentFromMessage(image, 'image');
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        const img = await Jimp.read(Buffer.concat(chunks));
        img.resize(800, Jimp.AUTO).blur(10).quality(80);
        const buffer = await img.getBufferAsync(Jimp.MIME_JPEG);
        return { type: 'IMG', buffer, code: 'BLUR_CAPTION', quoted: true };
    } catch (e) {
        console.error('[blur] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_BLURRED_IMAGE' }, quoted: true };
    }
}
blurCommand.manifest = { name: 'blur', category:'sticker', aliases: ['img-blur'], inputs: 'QP', description: 'Blur an image' };
module.exports = blurCommand;
module.exports.blurCommand = blurCommand;
module.exports.imgBlurCommand = blurCommand;
module.exports.default = blurCommand;
