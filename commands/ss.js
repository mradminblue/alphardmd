'use strict';
const axios = require('axios');

async function ssCommand(sock, chatId, senderId, message, args) {
    const flags = args.choices || [];
    const viewport = flags.includes('desktop') ? 'desktop' : 'mobile';
    const full = flags.some(f => f.startsWith('full'));
    const url = args.url;
    try {
        const base = String((global.APIs && global.APIs.wolvarex) || 'https://apix.wolvarex.com').replace(/\/+$/, '');
        const keys = global.APIKeys || {};
        const key = keys[base] || keys[base + '/'] || keys.wolvarex || '';
        if (!key) throw new Error('WOLVAREX key missing');
        const apiUrl = base + '/api/tools/screenshot?url=' + encodeURIComponent(url) + '&viewport=' + viewport + '&full_page=' + full + '&key=' + key;
        const res = await axios.get(apiUrl, { timeout: 60000, headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!res.data?.success || !res.data.image_base64) throw new Error('API failed');
        return { type: 'IMG', buffer: Buffer.from(res.data.image_base64, 'base64'), quoted: true,
            code: 'SS_CAPTION', data: { url, viewport, full } };
    } catch (e) {
        console.error('[ss] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_SCREENSHOT' }, quoted: true };
    }
}
ssCommand.manifest = { name: 'ss', category:'sticker', aliases: [], inputs: 'C(desktop,mobile)? C(full,fullpage,full_page)? U', description: 'Screenshot a website' };
module.exports = ssCommand;
module.exports.ssCommand = ssCommand;
module.exports.default = ssCommand;
