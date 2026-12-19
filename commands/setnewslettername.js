'use strict';

const { buildUsage } = require('../lib/dispatcher');

// ── Command ──────────────────────────────────────────────
//
// .setnewslettername <new name>
//
// Dispatcher owns validation via F.
// Command owns nothing except set.
//

async function setNewsletterNameCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    const name = args.free;

    // ── SET ──
    if (typeof global.setNewsletterConfig !== 'function') {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: 'NEWSLETTER_NOT_INITIALIZED' },
            quoted: true
        };
    }

    global.setNewsletterConfig({ name });

    return {
        type: 'TXT',
        caption: 'MISSION_COMPLETE',
        quoted: true
    };
}

setNewsletterNameCommand.manifest = {
    name: 'setnewslettername', category:'owner',
    aliases: [],
    inputs: 'F',
    description: 'Set newsletter display name',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = setNewsletterNameCommand;
module.exports.setNewsletterNameCommand = setNewsletterNameCommand;
module.exports.default = setNewsletterNameCommand;