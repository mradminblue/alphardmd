// commands/ping.js — with edit, for your patched Output

async function pingCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        const botName = (global.configManager && global.configManager.get)
            ? (global.configManager.get('botName') || 'DACH XMD LITE')
            : 'DACH XMD LITE';

        const msgTime = (message?.messageTimestamp
            ? Number(message.messageTimestamp) * 1000
            : Date.now());
        const ping = Math.max(0, Date.now() - msgTime);

        return {
            type: 'SEQ',
            items: [
                { type: 'TXT', code: 'PINGING', data: {}, quoted: true },
                { type: 'EDT', code: 'PING', data: { ping, botName }, key: 'last' }
            ]
        };
    } catch (err) {
        console.error('[ping] error:', err);
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: err.message || String(err) },
            quoted: true
        };
    }
}

pingCommand.manifest = {
    name: 'ping', category:'general',
    aliases: ['p'],
    inputs: '.',
    description: 'Check bot speed',
    captions: {}
};

module.exports = pingCommand;
module.exports.pingCommand = pingCommand;
module.exports.default = pingCommand;