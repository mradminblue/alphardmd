'use strict';

const { buildUsage } = require('../lib/dispatcher');

// ── Command ──────────────────────────────────────────────
//
// .mode public       -> everyone can use bot in groups and DMs
// .mode private      -> only owner/sudo can use bot everywhere
// .mode group        -> everyone in groups, only owner/sudo in DMs
// .mode dm           -> everyone in DMs, only owner/sudo in groups
//
// No arg -> dispatcher returns USAGE.
// No STATUS here - current toggles live in .settings.
//

async function modeCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    const want = args.choice;

    const currentMode = (typeof global.getMode === 'function')
        ? global.getMode()
        : 'public';

    // ── ALREADY ──
    if (want === currentMode) {
        return {
            type: 'TXT',
            code: 'STATE_ALREADY',
            data: { state: want },
            quoted: true
        };
    }

    // ── CHANGE ──
    if (typeof global.setMode !== 'function') {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: 'MODE_NOT_INITIALIZED' },
            quoted: true
        };
    }

    global.setMode(want);

    return {
        type: 'TXT',
        code: 'STATE_CHANGED',
        data: { state: want },
        quoted: true
    };
}

modeCommand.manifest = {
    name: 'mode', category:'owner',
    aliases: [],
    inputs: 'C(public,private,group,dm)',
    description: 'Switch bot between public / private / group / dm',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = modeCommand;
module.exports.modeCommand = modeCommand;
module.exports.default = modeCommand;