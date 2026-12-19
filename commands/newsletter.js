'use strict';

const { buildUsage } = require('../lib/dispatcher');

// ── Command ──────────────────────────────────────────────
//
// .newsletter on
// .newsletter off
//
// Dispatcher owns validation via T.
// Command owns nothing except compare + set.
//

async function newsletterCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    const want = args.toggle;
    const state = want ? 'on' : 'off';

    const current = (typeof global.getNewsletterConfig === 'function')
        ? global.getNewsletterConfig()
        : null;

    const currentEnabled = !!current?.enabled;

    // ── ALREADY ──
    if (want === currentEnabled) {
        return {
            type: 'TXT',
            code: 'STATE_ALREADY',
            data: { state },
            quoted: true
        };
    }

    // ── CHANGE ──
    if (typeof global.setNewsletterConfig !== 'function') {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: 'NEWSLETTER_NOT_INITIALIZED' },
            quoted: true
        };
    }

    global.setNewsletterConfig({ enabled: want });

    return {
        type: 'TXT',
        code: 'STATE_CHANGED',
        data: { state },
        quoted: true
    };
}

newsletterCommand.manifest = {
    name: 'newsletter', category:'owner',
    aliases: [],
    inputs: 'T',
    description: 'Toggle newsletter branding on/off',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = newsletterCommand;
module.exports.newsletterCommand = newsletterCommand;
module.exports.default = newsletterCommand;