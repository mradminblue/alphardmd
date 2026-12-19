'use strict';
const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { uploadImage } = require('./uploadImage');

const DEFS = {};
for (const n of ['heart','horny','circle','lgbt','lied','lolice','simpcard','tonikawa','lesbian','nonbinary','pansexual','transgender'])
    DEFS[n] = { base:'misc', inputs:'@? QP?' };
for (const n of ['comrade','gay','glass','jail','passed','triggered'])
    DEFS[n] = { base:'overlay', inputs:'@? QP?' };
DEFS['its-so-stupid'] = { base:'misc', inputs:'O @? QP?', params:['dog'] };
DEFS['nobitches'] = { base:'misc', inputs:'O @? QP?', params:['text'] };
DEFS['oogway'] = DEFS['oogway2'] = { base:'misc', inputs:'O @? QP?', params:['quote'] };
DEFS['namecard'] = { base:'misc', inputs:'O(2-3) @? QP?', params:['username','birthday','description'] };
DEFS['tweet'] = { base:'misc', inputs:'O(3-4) @? QP?', params:['displayname','username','comment','theme'] };
DEFS['youtube-comment'] = { base:'misc', inputs:'O(2) @? QP?', params:['username','comment'] };

async function avatarUrl(sock, message, args, senderId) {
    const image = args.quoted?.imageMessage || message.message?.imageMessage;
    if (image) {
        const stream = await downloadContentFromMessage(image, 'image');
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        return uploadImage(Buffer.concat(chunks));
    }
    try { return await sock.profilePictureUrl(args.user || senderId, 'image'); }
    catch { return 'https://i.imgur.com/2wzGhpF.png'; }
}

function makeMiscCommand(name) {
    const def = DEFS[name];
    if (!def) throw new Error('Unknown misc command: ' + name);
    async function command(sock, chatId, senderId, message, args, mentionedJids, meta) {
        try {
            const p = new URLSearchParams();
            if (def.params) {
                const values = args.parts || [args.open];
                def.params.forEach((key, i) => { if (values[i]) p.append(key, values[i]); });
            }
            p.append('avatar', await avatarUrl(sock, message, args, senderId));
            const url = `https://api.some-random-api.com/canvas/${def.base}/${name}?${p}`;
            const r = await axios.get(url, { responseType:'arraybuffer', timeout:15000 });
            return { type:'IMG', buffer:Buffer.from(r.data), quoted:true };
        } catch (err) {
            console.error(`[${name}] failed:`, err?.message || err);
            return { type:'ERR', code:'ERROR_IN_COMMAND',
                data:{ command:name, error:'IMAGE_GEN_FAILED' }, quoted:true };
        }
    }
    command.manifest = { name, category:'misc', aliases:[], inputs:def.inputs, description:'Misc image: ' + name };
    return command;
}

async function miscCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return { type:'TXT', quoted:true, code:'MISC_LIST',
        data:{ list:Object.keys(DEFS).map(name => ({ name, prefix:(meta && meta.prefixUsed) || '' })) } };
}
miscCommand.manifest = { name:'misc', category:'misc', aliases:[], inputs:'.', description:'Misc image commands' };

module.exports = { makeMiscCommand, miscCommand, DEFS };
