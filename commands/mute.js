// commands/mute.js
// Pure worker. No strings. No permission checks. No sendMessage.
// Returns report; engine handles caption, error, reply.

async function muteCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        await sock.groupSettingUpdate(chatId, 'announcement');
    } catch (err) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: err.message || String(err) }
        };
    }

    const minutes = args?.number;

    if (minutes && minutes > 0) {
        meta.later(minutes * 60 * 1000, async () => {
            try {
                await sock.groupSettingUpdate(chatId, 'not_announcement');
                return { type: 'NON' }; 
            } catch (err) {
                return {
                    type: 'ERR',
                    code: 'ERROR_IN_COMMAND',
                    data: { error: err.message || String(err) }
                };
            }
        });
    }

    return { type: 'TXT', code: 'MISSION_COMPLETE' };
}

muteCommand.manifest = {
    name: 'mute', category:'admin',
    aliases: [],
    inputs: 'N?',
    description: 'Mute the group (optionally for X minutes, auto-unmute after)'
};

module.exports = muteCommand;