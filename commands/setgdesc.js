'use strict';

// .setgdesc <description> — GSAP label, F input, no validation here
async function setgdescCommand(sock, chatId, senderId, message, args) {
    try {
        await sock.groupUpdateDescription(chatId, args.free);
        return { type: 'TXT', code: 'MISSION_COMPLETE', quoted: true };
    } catch (e) {
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', quoted: true,
            data: { error: e.message || String(e) } };
    }
}
setgdescCommand.manifest = { name: 'setgdesc', category:'admin', aliases: [], inputs: 'F',
    description: 'Set group description', captions: { USAGE: '{usage}' } };
module.exports = setgdescCommand;
module.exports.setgdescCommand = setgdescCommand;
module.exports.default = setgdescCommand;
