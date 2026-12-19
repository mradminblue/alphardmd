'use strict';
const fs = require('fs');
const path = require('path');
const landlord = require('../lib/landlord');
const { guard, cmdName, txt } = require('./connect');

async function disconnectCommand(sock, chatId, senderId, message, args, mentioned, meta) {
    const denied = guard(senderId, message);
    if (denied) return txt(denied);
    const num = String(args.free || '').match(/\d{7,15}/)?.[0];
    if (!num) return txt('BOT_DISCONNECT_USAGE');
    const was = landlord.stop(num);
    let wiped = false;
    if (/\b(delete|wipe|remove)\b/i.test(args.free)) {
        fs.rmSync(path.join(landlord.SESSIONS_DIR, num), { recursive: true, force: true });
        wiped = true;
    }
    const { getStrings } = require('../lib/strings');
    const M = getStrings(meta?.locale).MESSAGES;
    const suffixTpl = wiped ? M.BOT_SESSION_DELETED : M.BOT_SESSION_KEPT;
    const suffix = suffixTpl.replace('{prefix}', meta?.prefix || '').replace('{connectCmd}', cmdName(meta?.locale, 'connect')).replace('{number}', num);
    return txt(was ? 'BOT_STOPPED' : 'BOT_NOT_RUNNING', { number: num + suffix });
}
disconnectCommand.manifest = { name: 'disconnect', category: 'owner', aliases: [], inputs: 'F?', description: 'Stop a sub-bot, add delete to wipe session' };
module.exports = disconnectCommand;
module.exports.disconnectCommand = disconnectCommand;
