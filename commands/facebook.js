'use strict';
const { fbdl } = require('ruhend-scraper');

async function facebookCommand(sock, chatId, senderId, message, args) {
    try {
        const data = await fbdl(args.url);
        const videoUrl = data?.url || data?.video || data?.download_url || data?.videoUrl ||
            data?.result?.url || data?.result?.video || data?.data?.url ||
            (Array.isArray(data) && data[0]?.url);
        if (!videoUrl) {
            console.log('[facebook] fbdl raw:', JSON.stringify(data).slice(0, 500));
            return { type: 'ERR', code: 'NOT_FOUND', data: { query: args.url }, quoted: true };
        }
        return { type: 'VID', url: videoUrl, mimetype: 'video/mp4', caption: 'DOWNLOADED_BY', quoted: true };
    } catch (e) {
        console.error('[facebook] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
facebookCommand.manifest = { name: 'facebook', category:'downloader', aliases: ['fb'], inputs: 'UFb', description: 'Download Facebook video/reel' };
module.exports = facebookCommand;
module.exports.facebookCommand = facebookCommand;
module.exports.default = facebookCommand;
