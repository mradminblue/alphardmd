/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/lib/ytProviders.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const axios = require('axios');
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36' };
const T = 30000;
const get = (url, signal) => axios.get(url, { timeout: T, headers: HEADERS, signal }).then(r => r.data);

const AUDIO = [
  { name: 'nexray', async getInfo(u, s) {
      const d = await get(`https://api.nexray.eu.cc/downloader/ytmp3?url=${encodeURIComponent(u)}`, s);
      if (d?.status === true && d.result?.url) return { url: d.result.url, title: d.result.title, duration: d.result.duration };
      throw new Error('nexray'); } },
  { name: 'faa', async getInfo(u, s) {
      const d = await get(`https://api-faa.my.id/faa/ytmp3?url=${encodeURIComponent(u)}`, s);
      if (d?.status && d.result?.mp3) return { url: d.result.mp3, title: d.result.title };
      throw new Error('faa'); } },
  { name: 'princetech', async getInfo(u, s) {
      const d = await get(`https://api.princetechn.com/api/download/ytmp3?apikey=prince&url=${encodeURIComponent(u)}`, s);
      const link = d?.result?.download_url || d?.result?.downloadUrl;
      if (d?.success && link) return { url: link, title: d.result.title };
      throw new Error('princetech'); } },
  { name: 'wolvarex', async getInfo(u, s) {
      const d = await get(`https://apix.wolvarex.com/api/music/ytmp3-download?url=${encodeURIComponent(u)}&provider=ytmp3&key=wxa_f_2a17b79830`, s);
      const link = d?.directURL || d?.downloadURL;
      if (d?.success && link) return { url: link, title: d.title };
      throw new Error('wolvarex'); } },
];

const VIDEO = [
  { name: 'princetech', async getInfo(u, s) {
      const d = await get(`https://api.princetechn.com/api/download/ytv?apikey=prince&url=${encodeURIComponent(u)}`, s);
      const link = d?.result?.download_url || d?.result?.downloadUrl;
      if (d?.success && link) return { url: link, title: d.result.title, thumbnail: d.result.thumbnail };
      throw new Error('princetech'); } },
  { name: 'wolvarex', async getInfo(u, s) {
      const d = await get(`https://apix.wolvarex.com/download/mp4?url=${encodeURIComponent(u)}&provider=savetube&key=wxa_f_2a17b79830`, s);
      if (d?.success && d.downloadUrl) return { url: d.downloadUrl, title: d.title, thumbnail: d.thumbnail };
      throw new Error('wolvarex'); } },
  { name: 'faa', async getInfo(u, s) {
      const d = await get(`https://api-faa.my.id/faa/ytmp4?url=${encodeURIComponent(u)}`, s);
      if (d?.status && d.result?.download_url) return { url: d.result.download_url, title: d.result.title };
      throw new Error('faa'); } },
];

function race(providers, videoUrl) {
  const controllers = providers.map(() => new AbortController());
  return new Promise((resolve, reject) => {
    let failed = 0, done = false;
    providers.forEach((p, i) => {
      p.getInfo(videoUrl, controllers[i].signal)
        .then(info => { if (done) return; done = true;
          controllers.forEach((c, j) => { if (j !== i) c.abort(); });
          resolve({ ...info, provider: p.name }); })
        .catch(() => { if (++failed === providers.length && !done) reject(new Error('ALL_FAILED')); });
    });
  });
}

module.exports = {
  getAudio: (u) => race(AUDIO, u),
  getVideo: (u) => race(VIDEO, u),
};
