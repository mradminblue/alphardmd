'use strict';

const META_AI_JID = '867051314767696@bot';

async function addmetaiCommand(sock, chatId, senderId, message, args) {
    const typed = (args.free || '').trim();
    const group = typed || chatId;
    if (!group.endsWith('@g.us'))
        return { type: 'ERR', code: 'NOT_FOUND', data: { query: typed } };
    try {
        const res = await sock.groupParticipantsUpdate(group, [META_AI_JID], 'add');
        const status = res?.[0]?.status;
        if (status && status !== '200')
            return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: 'HTTP_STATUS', status } };
        return { type: 'TXT', code: 'MISSION_COMPLETE', quoted: true };
    } catch (e) {
        console.error('[addmetai] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message } };
    }
}
addmetaiCommand.manifest = { name: 'addmetai', category:'owner', aliases: [], inputs: 'F?', scope: 'group', description: 'Add Meta AI to a group (current or typed JID)' };
module.exports = addmetaiCommand;
module.exports.addmetaiCommand = addmetaiCommand;
module.exports.default = addmetaiCommand;
