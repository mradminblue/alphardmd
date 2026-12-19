'use strict';
const axios = require('axios');

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };

// Faa - Primary, fast, no key
async function getFaaInstagramByUrl(igUrl) {
    const base = (global.APIs && global.APIs.faa) || 'https://api-faa.my.id';
    const res = await axios.get(`${base}/faa/igdl?url=${encodeURIComponent(igUrl)}`,
        { timeout: 60000, headers: UA });
    const urls = res?.data?.result?.url;
    if (res?.data?.status && Array.isArray(urls) && urls.length)
        return urls.map(u => ({ url: u, type: null }));
    throw new Error('Faa igdl returned no url array');
}

// Wolvarex - Fallback, key from config.js
async function getWolvarexInstagramByUrl(igUrl) {
    const base = (global.APIs && global.APIs.wolvarex) || 'https://apix.wolvarex.com';
    const key = (global.APIKeys && (global.APIKeys[base] || global.APIKeys['https://apix.wolvarex.com'])) || '';
    const res = await axios.get(`${base}/api/download/instagram/saveinta?url=${encodeURIComponent(igUrl)}&key=${key}`,
        { timeout: 60000, headers: UA });
    const data = res?.data?.data;
    if ((res?.data?.success || res?.data?.status) && Array.isArray(data) && data.length)
        return data.map(d => ({ url: d.url, type: d.type || null }));
    throw new Error('Wolvarex saveinta returned no data');
}

async function instagramCommand(sock, chatId, senderId, message, args) {
    try {
        const url = args.url;
        if (!/^https?:\/\/(www\.)?(instagram\.com|instagr\.am)\//.test(url))
            return { type: 'ERR', code: 'NOT_FOUND', data: { query: url }, quoted: true };

        let mediaList = null;
        for (const [name, method] of [['Faa', getFaaInstagramByUrl], ['Wolvarex', getWolvarexInstagramByUrl]]) {
            try {
                mediaList = await method(url);
                if (mediaList?.length) break;
            } catch (e) {
                console.log(`${name} instagram failed:`, e.message);
            }
        }
        if (!mediaList?.length)
            return { type: 'ERR', code: 'NOT_FOUND', data: { query: url }, quoted: true };

        const items = mediaList.slice(0, 10).filter(m => m.url).map(media => {
            const isVideo = /mp4|video|mov/i.test(media.type || '') ||
                /\.(mp4|mov|mkv|webm)$/i.test(media.url.split('?')[0]) ||
                url.includes('/reel/') || url.includes('/tv/');
            return {
                type: isVideo ? 'VID' : 'IMG',
                url: media.url,
                ...(isVideo ? { mimetype: 'video/mp4' } : {}),
                caption: 'DOWNLOADED_BY',
                quoted: true
            };
        });
        return { type: 'SEQ', delay: 1000, items, stopOnError: false };
    } catch (e) {
        console.error('[instagram] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
instagramCommand.manifest = { name: 'instagram', category:'downloader', aliases: [], inputs: 'U', description: 'Download Instagram post/reel media' };
module.exports = instagramCommand;
module.exports.instagramCommand = instagramCommand;
module.exports.default = instagramCommand;
