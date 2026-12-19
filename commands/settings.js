'use strict';
const { describeAll } = require('../lib/configManager');

async function settingsCommand(sock, chatId) {
    try {
        const lines = describeAll(chatId).map(e => `• ${e.name}: ${e.value}`);
        return { type:'TXT', code:'SETTINGS', quoted:true,
                 data: { lines: lines.join(String.fromCharCode(10)) } };
    } catch (e) {
        console.error('[settings] failed:', e?.message || e);
        return { type:'ERR', code:'ERROR_IN_COMMAND', data: { error:e.message }, quoted:true };
    }
}
settingsCommand.manifest = { name:'settings', category:'owner', aliases:[], inputs:'.', description:'Show all bot settings' };
module.exports = settingsCommand;
module.exports.settingsCommand = settingsCommand;
module.exports.default = settingsCommand;
