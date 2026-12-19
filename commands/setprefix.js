'use strict';

// commands/setprefix.js - S label, PX input, relative strings via code
// Dispatcher validates + normalizes none to ''. No validation here.

async function setprefixCommand(sock, chatId, senderId, message, args) {
    if (args.prefix === global.getPrefix()) {
        return {
            type: 'RPL',
            code: 'STATE_ALREADY',
            data: { state: args.prefix || '(none)' }
        };
    }

    global.setPrefix(args.prefix);

    return { type: 'RPL', code: 'MISSION_COMPLETE' };
}

setprefixCommand.manifest = {
    name: 'setprefix', category:'owner',
    inputs: 'PX'
};

module.exports = setprefixCommand;
module.exports.manifest = setprefixCommand.manifest;
