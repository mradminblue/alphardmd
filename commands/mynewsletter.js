'use strict';
const { channelCodeFromUrl } = require('../lib/dispatcher');
const err = (code, data) => ({ type:'ERR', code, data, quoted:true });

async function myNewsletterCommand(sock, chatId, senderId, message, args) {
    if (typeof global.setNewsletterConfig !== 'function') return err('ERROR_IN_COMMAND', { error:'NEWSLETTER_CONFIG_UNAVAILABLE' });
    if (!args.target && !args.url) {
        const defaults = global.NEWSLETTER_DEFAULTS || { enabled:true, jid:'120363401831624774@newsletter', name:'DACH XMD LITE' };
        const u = global.setNewsletterConfig({ ...defaults });
        return { type:'TXT', code:'MISSION_COMPLETE', quoted:true };
    }
    let jid = args.target || null;
    if (!jid && args.url) {
        if (typeof sock.newsletterMetadata !== 'function') return err('NEWSLETTER_UNAVAILABLE');
        try {
            const meta = await sock.newsletterMetadata('invite', channelCodeFromUrl(args.url));
            jid = meta?.id;
            if (!jid) throw new Error('Could not resolve link');
        } catch (e) { return err('ERROR_IN_COMMAND', { error:e.message }); }
    }
    let name = null;
    try {
        const meta = await sock.newsletterMetadata('jid', jid);
        name = meta?.name || meta?.thread_metadata?.name?.text || null;
    } catch {}
    const u = global.setNewsletterConfig({ jid, name: name || undefined, enabled:true });
    return { type:'TXT', code:'MISSION_COMPLETE', quoted:true };
}
myNewsletterCommand.manifest = { name:'mynewsletter', category:'owner', aliases:[], inputs:'In?|UCh?', description:'Set newsletter, or reset with no args', captions:{ USAGE:'{usage}' } };
module.exports = myNewsletterCommand;
module.exports.myNewsletterCommand = myNewsletterCommand;
module.exports.default = myNewsletterCommand;
