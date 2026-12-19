'use strict';

const axios = require('axios');

const { buildUsage } = require('../lib/dispatcher');

const API_URL = 'https://api-faa.my.id/faa/pinterest';

// ── Command ──────────────────────────────────────────────
//
// .pies <place>  -> 10 girl pics from that place
//
// .pies Japan
// .pies New York
//

async function piesCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    // Dispatcher already validated. args.free is guaranteed by F.
    // No if (!place), no USAGE check here - dispatcher did it.
    const place = args.free;

    // ── FETCH LIST ──
    // Only fetch the LIST. Don't download images.
    // output.js resolveMedia does download + Referer + retry + sniff.
    let urls = [];

    try {

        const res = await axios.get(API_URL, {
            params: { q: `Beautiful Girl from ${place}` },
            timeout: 30000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });

        const result = res.data?.result || [];

        // Dedupe + cap, not validation - output.js validates the media itself
        urls = [...new Set(result.filter(u => typeof u === 'string'))].slice(0, 10);

        if (!urls.length) {
            return {
                type: 'TXT',
                code: 'NOT_FOUND',
                data: { query: place },
                quoted: true
            };
        }

    } catch (err) {

        console.error('Error in pies fetch:', err.message);

        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: err.message || String(err) },
            quoted: true
        };
    }

    // ── SEQ ──
    // Engine returns ONE report. SEQ sends MANY.
    // IMG with url -> output.js downloads, Referer, retry, sniff, mimetype.
    // stopOnError: false = one broken pic doesn't kill the other 9.

    return {
        type: 'SEQ',
        items: urls.map(url => ({
            type: 'IMG',
            url,
            quoted: false
        })),
        delay: 500,
        stopOnError: false
    };
}

piesCommand.manifest = {
    name: 'pies', category:'pies',
    aliases: [],
    inputs: 'F',
    description: 'Girl pics from any place',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = piesCommand;
module.exports.piesCommand = piesCommand;
module.exports.default = piesCommand;