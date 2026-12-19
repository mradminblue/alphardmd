'use strict';
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function setppCommand(sock, chatId, senderId, message, args) {
    const image = args.quoted?.imageMessage || message.message?.imageMessage;
    if (!image) return { type:'ERR', code:'REPLY_TO_IMAGE', quoted:true };
    try {
        const stream = await downloadContentFromMessage(image, 'image');
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        await sock.updateProfilePicture(sock.user.id, Buffer.concat(chunks));
        return { type:'TXT', code:'MISSION_COMPLETE', quoted:true };
    } catch (e) {
        console.error('[setpp] failed:', e?.message || e);
        return { type:'ERR', code:'ERROR_IN_COMMAND', data: { error:e.message }, quoted:true };
    }
}
setppCommand.manifest = { name:'setpp', category:'owner', aliases:[], inputs:'QP', description:'Set bot profile picture from quoted image', captions:{ USAGE:'{usage}' } };
module.exports = setppCommand;
module.exports.setppCommand = setppCommand;
module.exports.setProfilePicture = setppCommand;
module.exports.default = setppCommand;
