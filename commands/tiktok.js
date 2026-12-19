'use strict';
const axios = require('axios');

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };

// Faa - Only API for TikTok, open, no key
async function getFaaTiktokByUrl(tiktokUrl) {
    const base = (global.APIs && global.APIs.faa) || 'https://api-faa.my.id';
    const res = await axios.get(`${base}/faa/tiktok?url=${encodeURIComponent(tiktokUrl)}`,
        { timeout: 60000, headers: UA });
    // shape: { status: true, result: { title, data, cover, alternatives: { hd, sd } } }
    const r = res?.data?.result;
    if (res?.data?.status && r) {
        const videoUrl = r.data || r.alternatives?.hd || r.alternatives?.sd || r.alternatives?.selected;
        if (videoUrl) return { video: videoUrl, title: r.title || null, cover: r.cover || null };
    }
    throw new Error('Faa tiktok returned no video');
}

async function tiktokCommand(sock, chatId, senderId, message, args) {
    try {
        const url = args.url;
        const data = await getFaaTiktokByUrl(url);
        return {
            type: 'VID',
            url: data.video,
            mimetype: 'video/mp4',
            caption: 'DOWNLOADED_BY_TITLE',
            data: { title: data.title || '' },
            quoted: true
        };
    } catch (e) {
        console.error('[tiktok] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
tiktokCommand.manifest = {
    name: 'tiktok', category:'downloader', aliases: [], inputs: 'UTt',
    description: 'Download TikTok video',
    captions: {}
};
module.exports = tiktokCommand;
module.exports.tiktokCommand = tiktokCommand;
module.exports.default = tiktokCommand;
