'use strict';

// .setgname <new name> — GSAP label, F input, no validation here
async function setgnameCommand(sock, chatId, senderId, message, args) {
    try {
        await sock.groupUpdateSubject(chatId, args.free);
        return { type: 'TXT', code: 'MISSION_COMPLETE', quoted: true };
    } catch (e) {
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', quoted: true,
            data: { error: e.message || String(e) } };
    }
}
setgnameCommand.manifest = { name: 'setgname', category:'admin', aliases: [], inputs: 'F',
    description: 'Set group name', captions: { USAGE: '{usage}' } };
module.exports = setgnameCommand;
module.exports.setgnameCommand = setgnameCommand;
module.exports.default = setgnameCommand;
