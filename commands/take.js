'use strict';
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function takeCommand(sock, chatId, senderId, message, args) {
    try {
        const stream = await downloadContentFromMessage(args.quoted.stickerMessage, 'sticker');
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        return { type:'STK', buffer:Buffer.concat(chunks), packname:args.open || undefined, quoted:true };
    } catch (err) {
        console.error('[take] failed:', err && err.message || err);
        return { type:'ERR', code:'ERROR_IN_COMMAND', quoted:true,
            data:{ error:(err && err.message) || 'failed to take sticker' } };
    }
}
takeCommand.manifest = { name:'take', category:'sticker', aliases:[], inputs:'QS O?', description:'Take sticker with new pack name' };
module.exports = takeCommand;
module.exports.default = takeCommand;
