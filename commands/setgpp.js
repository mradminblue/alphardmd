'use strict';

const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// .setgpp (reply to image/sticker) — GSAP label, QP|QS input
async function setgppCommand(sock, chatId, senderId, message, args) {
    try {
        const media = args.quoted.imageMessage || args.quoted.stickerMessage;
        const stream = await downloadContentFromMessage(media, 'image');
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
        const tmpDir = path.join(process.cwd(), 'tmp');
        fs.mkdirSync(tmpDir, { recursive: true });
        const imgPath = path.join(tmpDir, `gpp_${Date.now()}.jpg`);
        try {
            fs.writeFileSync(imgPath, buffer);
            await sock.updateProfilePicture(chatId, { url: imgPath });
        } finally {
            try { fs.unlinkSync(imgPath); } catch (_) {}
        }
        return { type: 'TXT', code: 'MISSION_COMPLETE', quoted: true };
    } catch (e) {
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', quoted: true,
            data: { error: e.message || String(e) } };
    }
}
setgppCommand.manifest = { name: 'setgpp', category:'admin', aliases: [], inputs: 'QP|QS',
    description: 'Set group photo', captions: { USAGE: '{usage}' } };
module.exports = setgppCommand;
module.exports.setgppCommand = setgppCommand;
module.exports.default = setgppCommand;
