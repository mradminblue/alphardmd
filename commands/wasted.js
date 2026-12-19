'use strict';
const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { uploadImage } = require('../lib/uploadImage');

async function wastedCommand(sock, chatId, senderId, message, args) {
    const jid = args.user || senderId;
    try {
        let avatar;
        const image = args.quoted?.imageMessage || message.message?.imageMessage;
        if (image) {
            const stream = await downloadContentFromMessage(image, 'image');
            const chunks = [];
            for await (const c of stream) chunks.push(c);
            avatar = await uploadImage(Buffer.concat(chunks));
        } else {
            avatar = await sock.profilePictureUrl(jid, 'image')
                .catch(() => 'https://i.imgur.com/2wzGhpF.jpeg');
        }
        let buf;
        try {
            const r = await axios.get(`https://some-random-api.com/canvas/overlay/wasted?avatar=${encodeURIComponent(avatar)}`,
                { responseType: 'arraybuffer', timeout: 15000, headers: { 'User-Agent': 'Mozilla/5.0' } });
            buf = Buffer.from(r.data);
            if (buf.length < 500) throw new Error('empty');
        } catch {
            const r2 = await axios.get(`https://api.popcat.xyz/wasted?image=${encodeURIComponent(avatar)}`,
                { responseType: 'arraybuffer', timeout: 15000 });
            buf = Buffer.from(r2.data);
        }
        return { type: 'IMG', buffer: buf, quoted: true, code: 'WASTED_CAPTION',
            data: { user: String(jid).split('@')[0] }, mentions: [jid] };
    } catch (e) {
        console.error('[wasted] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_WASTED_IMAGE' }, quoted: true };
    }
}
wastedCommand.manifest = { name: 'wasted', category:'sticker', aliases: [], inputs: '@? QP?', description: 'Wasted overlay on avatar/image' };
module.exports = wastedCommand;
module.exports.wastedCommand = wastedCommand;
module.exports.default = wastedCommand;
