'use strict';
const axios = require('axios');
const BASE = 'https://api.some-random-api.com/animu';
const ALIAS = { facepalm: 'face-palm', face_palm: 'face-palm', 'animu-quote': 'quote', animuquote: 'quote' };

async function animeCommand(sock, chatId, senderId, message, args) {
    const sub = ALIAS[args.choice] || args.choice;
    try {
        const { data } = await axios.get(BASE + '/' + sub, { timeout: 15000 });
        if (data?.quote) return { type: 'TXT', text: data.quote, quoted: true };
        if (data?.link) return { type: 'STK', url: data.link, packname: 'Anime Stickers', quoted: true };
        throw new Error('no link/quote');
    } catch (e) {
        console.error('[anime] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_ANIMU' }, quoted: true };
    }
}
animeCommand.manifest = { name: 'anime', category:'general', aliases: [], inputs: 'C(nom,poke,cry,kiss,pat,hug,wink,face-palm,facepalm,face_palm,quote,animu-quote,animuquote)', description: 'Anime reaction sticker' };
module.exports = animeCommand;
module.exports.animeCommand = animeCommand;
module.exports.default = animeCommand;
