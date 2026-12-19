'use strict';
const exif = require('../lib/exif');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function simageCommand(sock, chatId, senderId, message, args) {
    try {
        const stream = await downloadContentFromMessage(args.quoted.stickerMessage, 'sticker');
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        const src = Buffer.concat(chunks);
        if (src.indexOf('ANIM') !== -1)
            return { type: 'VID', buffer: await exif.animatedWebpToMp4(src), quoted: true };
        return { type: 'IMG', buffer: await exif.webpToPng(src), quoted: true };
    } catch (e) {
        console.error('[simage] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
simageCommand.manifest = { name: 'simage', category:'sticker', aliases: [], inputs: 'QS', description: 'Convert sticker to image' };
module.exports = simageCommand;
module.exports.simageCommand = simageCommand;
module.exports.default = simageCommand;
