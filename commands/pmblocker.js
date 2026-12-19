const fs = require('fs');

const configManager = require('../lib/configManager');


function readState() {
    try {
        const data = configManager.getJson('data/pmblocker.json', {});
        return {
            enabled: !!data.enabled,
            message: typeof data.message === 'string' && data.message.trim() ? data.message : '⚠️ Direct messages are blocked!\nYou cannot DM this bot. Please contact the owner in group chats only.'
        };
    } catch {
        return { enabled: false, message: '⚠️ Direct messages are blocked!\nYou cannot DM this bot. Please contact the owner in group chats only.' };
    }
}

function writeState(enabled, message) {
    try {
        const current = readState();
        const payload = {
            enabled: !!enabled,
            message: typeof message === 'string' && message.trim() ? message : current.message
        };
        configManager.setJson('data/pmblocker.json', payload);
    } catch {}
}

async function pmblockerCommand(sock, chatId, senderId, message, args) {
    const state = readState();
    if (args.choice === 'status') {
        return { type:'TXT', code:'STATUS', quoted:true, data: {
            state: state.enabled ? 'ON' : 'OFF',
            extra:'PMBLOCKER_MESSAGE', message: state.message } };
    }
    if (args.choice === 'setmsg') {
        if (!args.open) return { type:'ERR', code:'ERROR_IN_COMMAND', quoted:true,
            data: { error:'SETMSG_NEEDS_MESSAGE' } };
        writeState(state.enabled, args.open);
        return { type:'TXT', code:'MISSION_COMPLETE', quoted:true };
    }
    if (state.enabled === args.toggle) return { type:'TXT', code:'STATE_ALREADY', quoted:true,
        data: { state: args.toggle ? 'ON' : 'OFF' } };
    writeState(args.toggle);
    return { type:'TXT', code:'STATE_CHANGED', quoted:true,
        data: { state: args.toggle ? 'ON' : 'OFF' } };
}
pmblockerCommand.manifest = { name:'pmblocker', category:'owner', aliases:[], inputs:'T|C(status,setmsg) O?', description:'PM auto-block', captions:{ USAGE:'{usage}' } };
module.exports = pmblockerCommand;
module.exports.pmblockerCommand = pmblockerCommand;
module.exports.default = pmblockerCommand;
module.exports.readState = readState;
