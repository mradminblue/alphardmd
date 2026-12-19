'use strict';

const { buildUsage, channelCodeFromUrl } = require('../lib/dispatcher');

// ── Command ──────────────────────────────────────────────
//
// .setnewsletter <newsletter jid>
// .setnewsletter <channel link>
//
// Dispatcher owns validation via In|UCh.
// Dispatcher owns channel-code extraction via channelCodeFromUrl.
//

async function setNewsletterCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    let jid = args.target || null;

    // ── CHANNEL LINK ──
    if (!jid && args.url) {
        if (typeof sock.newsletterMetadata !== 'function') {
            return {
                type: 'ERR',
                code: 'ERROR_IN_COMMAND',
                data: { error: 'NEWSLETTER_METADATA_UNAVAILABLE' },
                quoted: true
            };
        }

        try {
            const code = channelCodeFromUrl(args.url);
            if (!code) throw new Error('Could not resolve link to newsletter jid');
            const newsletterMeta = await sock.newsletterMetadata('invite', code);
            jid = newsletterMeta?.id || null;
            if (!jid) throw new Error('Could not resolve link to newsletter jid');
        } catch (err) {
            return {
                type: 'ERR',
                code: 'ERROR_IN_COMMAND',
                data: { error: err.message || String(err) },
                quoted: true
            };
        }
    }

    // ── SET ──
    if (typeof global.setNewsletterConfig !== 'function') {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: 'NEWSLETTER_NOT_INITIALIZED' },
            quoted: true
        };
    }

    global.setNewsletterConfig({ jid, enabled: true });

    return {
        type: 'TXT',
        caption: 'MISSION_COMPLETE',
        quoted: true
    };
}

setNewsletterCommand.manifest = {
    name: 'setnewsletter', category:'owner',
    aliases: [],
    inputs: 'In|UCh',
    description: 'Set newsletter JID from JID or channel link',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = setNewsletterCommand;
module.exports.setNewsletterCommand = setNewsletterCommand;
module.exports.default = setNewsletterCommand;