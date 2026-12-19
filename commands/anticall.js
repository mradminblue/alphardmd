'use strict';
const fs = require('fs');
const configManager = require('../lib/configManager');

function readState() {
    try {
        return { enabled: !!configManager.getJson('data/anticall.json', {}).enabled };
    } catch { return { enabled: false }; }
}
function writeState(enabled) {
    try {
        configManager.setJson('data/anticall.json', { enabled: !!enabled });
    } catch {}
}

async function anticallCommand(sock, chatId, senderId, message, args) {
    if (args.choice === 'status') {
        return { type: 'TXT', code: 'STATUS', data: { state: readState().enabled ? 'ON' : 'OFF' }, quoted: true };
    }
    writeState(args.toggle);
    return { type: 'TXT', code: 'STATE_CHANGED', data: { state: args.toggle ? 'ON' : 'OFF' }, quoted: true };
}
anticallCommand.manifest = { name: 'anticall', category:'owner', aliases: [], inputs: 'T|C(status)', description: 'Auto-block incoming calls', captions: { USAGE: '{usage}' } };
module.exports = anticallCommand;
module.exports.anticallCommand = anticallCommand;
module.exports.default = anticallCommand;
module.exports.readState = readState;
