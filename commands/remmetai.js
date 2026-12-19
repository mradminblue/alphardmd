'use strict';

const META_AI_JID = '867051314767696@bot';

async function remmetaiCommand(sock, chatId, senderId, message, args) {
    const typed = (args.free || '').trim();
    const group = typed || chatId;
    if (!group.endsWith('@g.us'))
        return { type: 'ERR', code: 'NOT_FOUND', data: { query: typed } };
    try {
        const res = await sock.groupParticipantsUpdate(group, [META_AI_JID], 'remove');
        const status = res?.[0]?.status;
        if (status && status !== '200')
            return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: 'HTTP_STATUS', status } };
        return { type: 'TXT', code: 'MISSION_COMPLETE', quoted: true };
    } catch (e) {
        console.error('[remmetai] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message } };
    }
}
remmetaiCommand.manifest = { name: 'remmetai', category:'owner', aliases: [], inputs: 'F?', scope: 'group', description: 'Remove Meta AI from a group (current or typed JID)' };
module.exports = remmetaiCommand;
module.exports.remmetaiCommand = remmetaiCommand;
module.exports.default = remmetaiCommand;
