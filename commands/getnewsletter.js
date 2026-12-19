'use strict';
const { channelCodeFromUrl } = require('../lib/dispatcher');
const err = (code, data) => ({ type:'ERR', code, data, quoted:true });

async function getNewsletterCommand(sock, chatId, senderId, message, args, mentionedJids, ctxMeta) {
    if (typeof sock.newsletterMetadata !== 'function') return err('NEWSLETTER_UNAVAILABLE');
    let type = 'jid', key = args.target || null;
    if (!key && args.url) { type = 'invite'; key = channelCodeFromUrl(args.url); }
    if (!key) {
        key = global.getNewsletterConfig?.()?.jid || null;
        if (!key) return err('NEWSLETTER_NOT_CONFIGURED');
    }
    try {
        const meta = await sock.newsletterMetadata(type, key);
        if (!meta) throw new Error('No metadata returned');
        const tm = meta.thread_metadata || {};
        let created = 'UNKNOWN';
        if (tm.creation_time) { try { created = new Date(tm.creation_time * 1000).toLocaleString(ctxMeta && ctxMeta.locale); } catch {} }
        return { type:'TXT', code:'NEWSLETTER_INFO', quoted:true, data: {
            name: meta.name || tm.name?.text || 'UNKNOWN',
            jid: meta.id || key,
            subscribers: meta.subscribers || tm.subscribers_count || 'N/A',
            created,
            state: meta.state || tm.state || 'ACTIVE',
            description: tm.description?.text || meta.description || 'NO_DESCRIPTION'
        }};
    } catch (e) {
        console.error('[getnewsletter] failed:', e?.message || e);
        return err('NEWSLETTER_FETCH_FAILED', { error: e.message });
    }
}
getNewsletterCommand.manifest = { name:'getnewsletter', category:'owner', aliases:[], inputs:'In?|UCh?', description:'Newsletter info (default: configured)', captions:{ USAGE:'{usage}' } };
module.exports = getNewsletterCommand;
module.exports.getNewsletterCommand = getNewsletterCommand;
module.exports.default = getNewsletterCommand;
