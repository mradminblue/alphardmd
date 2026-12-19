'use strict';
const fs = require('fs');
const landlord = require('../lib/landlord');
const { guard, cmdName, txt } = require('./connect');

async function listbotsCommand(sock, chatId, senderId, message, args, mentioned, meta) {
    const denied = guard(senderId, message);
    if (denied) return txt(denied);
    const running = landlord.list();
    let onDisk = [];
    try { onDisk = fs.readdirSync(landlord.SESSIONS_DIR).filter(d => /^\d+$/.test(d)); } catch {}
    const lines = onDisk.map(n => `${running.some(r => r.number === n) ? '🟢' : '⚪'} ${n}`);
    return lines.length
        ? txt('BOT_LIST', { running: running.length, total: onDisk.length, lines: lines.join('\n') })
        : txt('BOT_LIST_EMPTY', { connectCmd: cmdName(meta?.locale, 'connect') });
}
listbotsCommand.manifest = { name: 'listbots', category: 'owner', aliases: ['bots'], inputs: '.', description: 'List connected sub-bots' };
module.exports = listbotsCommand;
module.exports.listbotsCommand = listbotsCommand;
