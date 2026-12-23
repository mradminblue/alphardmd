/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/download.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

/*ALPHARD MD*/

const axios = require('axios');
const fs = require('fs');
const fg = require('api-dylux')
const path = require('path');
const fetch = require('node-fetch');
const yts = require('yt-search');
const { getAudio, getVideo } = require('../start/lib/ytProviders');

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}


module.exports = [

{
    command: ['song', 'play', 'ytmp3', 'music'],
    operate: async ({ sock, m, reply, text, prefix, command }) => {
        if (!text) return reply(`❌ Provide a name or YouTube link!\nExample: *${prefix + command} Shape of You*`);
        try {
            await sock.sendMessage(m.chat, { react: { text: '🔎', key: m.key } });
            let videoUrl = text, title = 'media', thumb = null;
            if (!/youtube\.com|youtu\.be/.test(text)) {
                const { videos } = await yts(text);
                if (!videos?.length) return reply('⚠️ No results found!');
                videoUrl = videos[0].url; title = videos[0].title; thumb = videos[0].thumbnail;
            }
            if (thumb) await sock.sendMessage(m.chat, { image: { url: thumb }, caption: `🎵 *${title}*\n\n𝘿𝙤𝙬𝙣𝙡𝙤𝙖𝙙𝙞𝙣𝙜...\n\n> ${global.wm}` }, { quoted: m });
            const info = await getAudio(videoUrl);
            await sock.sendMessage(m.chat, { audio: { url: info.url }, mimetype: 'audio/mpeg', fileName: `${(info.title || title).replace(/[<>:"/\\|?*]/g, '_')}.mp3` }, { quoted: m });
            await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            console.error(command, 'error:', err.message);
            await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            reply('❌ Download failed. Try again later.');
        }
    }
},
{
    command: ['song2', 'play2', 'playdoc', 'songdoc', 'musicdoc', 'ytmp32'],
    operate: async ({ sock, m, reply, text, prefix, command }) => {
        if (!text) return reply(`❌ Provide a name or YouTube link!\nExample: *${prefix + command} Shape of You*`);
        try {
            await sock.sendMessage(m.chat, { react: { text: '🔎', key: m.key } });
            let videoUrl = text, title = 'media', thumb = null;
            if (!/youtube\.com|youtu\.be/.test(text)) {
                const { videos } = await yts(text);
                if (!videos?.length) return reply('⚠️ No results found!');
                videoUrl = videos[0].url; title = videos[0].title; thumb = videos[0].thumbnail;
            }
            if (thumb) await sock.sendMessage(m.chat, { image: { url: thumb }, caption: `🎵 *${title}*\n\n𝘿𝙤𝙬𝙣𝙡𝙤𝙖𝙙𝙞𝙣𝙜...\n\n> ${global.wm}` }, { quoted: m });
            const info = await getAudio(videoUrl);
            await sock.sendMessage(m.chat, { document: { url: info.url }, mimetype: 'audio/mpeg', fileName: `${(info.title || title).replace(/[<>:"/\\|?*]/g, '_')}.mp3` }, { quoted: m });
            await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            console.error(command, 'error:', err.message);
            await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            reply('❌ Download failed. Try again later.');
        }
    }
},
{
  command: ['instadl', 'igdl', 'instagramdl', 'reeldl'],
  operate: async ({ m, reply, args, sock }) => {
    const url = args[0];
    
    if (!url) return reply("*Please provide an Instagram URL. Example: `.instadl https://www.instagram.com/reel/DD6q97IuzxD/*`");
    
    try {
      const response = await fetch(`${global.api}/download/instadl?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      
      if (!data.status || !data.result) {
        return reply(`❌ Failed to download from Instagram. Check the URL.`);
      }
      
      const videoUrl = data.result;
      
      await sock.sendMessage(m.chat, {
        video: { url: videoUrl },
        caption: "✅ *Instagram Video Downloaded*",
      }, { quoted: m });
      
    } catch (error) {
      console.error('Instagram Download Error:', error);
      reply("❌ Error downloading from Instagram. Try again later.");
    }
  }
},
    
    {
    command: ['mediafire', 'mf', 'mfire'],
    operate: async ({ sock, m, reply, text }) => {
        if (!text) return reply('*Please provide a MediaFire url!*');

        try {
            await sock.sendMessage(m.chat, { 
                react: { text: "⏳", key: m.key } 
            });

            const apiUrl = `https://arslan-apis.vercel.app/download/mfire?url=${encodeURIComponent(text)}`;
            const response = await fetch(apiUrl);
            const data = await response.json();

            if (!data.status || !data.result?.dl_link) {
                throw new Error('Failed to fetch file');
            }

            const file = data.result;

            await sock.sendMessage(
                m.chat,
                {
                    document: { url: file.dl_link },
                    fileName: file.fileName,
                    mimetype: file.fileType || 'application/octet-stream',
                    caption: `> ${global.wm || ''}`
                },
                { quoted: m }
            );
            
            await sock.sendMessage(m.chat, { 
                react: { text: "✅", key: m.key } 
            });

        } catch (error) {
            console.error('MediaFire error:', error);
            await sock.sendMessage(m.chat, { 
                react: { text: "❌", key: m.key } 
            });
            reply(`❌ *Error:* ${error.message}`);
        }
    }
},
    {
        command: ['gitclone', 'githubclone', 'gitdl'],
        operate: async ({ sock, m, reply, args, text }) => {
            if (!text) return reply("*Please provide gitHub repository link*");
            
            let regex = /(?:https|git)(?::\/\/|@)github\.com[\/:]([^\/:]+)\/(.+)/i;
            if (!regex.test(text)) return reply("*Invalid link*");
            
            try {
                let [, user, repo] = args[0].match(regex) || [];
                repo = repo.replace(/.git$/, '');
                let url = `https://api.github.com/repos/${user}/${repo}/zipball`;
                
                let filename = (await fetch(url, {method: 'HEAD'})).headers.get('content-disposition').match(/attachment; filename=(.*)/)[1];
                
                sock.sendMessage(m.chat, { 
                    document: { url: url }, 
                    mimetype: 'application/zip', 
                    fileName: `${filename}`
                }, { quoted: m });
                
            } catch (e) {
                await reply(`*Error! Repository Not Found*`);
            }
        }
    },
    {
        command: ['download', 'dl', 'filedownload'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply('Enter download URL');
            
            try {
                let res = await fetch(text, { method: 'GET', redirect: 'follow' });
                let contentType = res.headers.get('content-type');
                let buffer = await res.arrayBuffer();
                let extension = contentType.split('/')[1]; 
                let filename = res.headers.get('content-disposition')?.match(/filename="(.*)"/)?.[1] || `download-${Math.random().toString(36).slice(2, 10)}.${extension}`;

                let mimeType;
                switch (contentType) {
                    case 'audio/mpeg':
                        mimeType = 'audio/mpeg';
                        break;
                    case 'image/png':
                        mimeType = 'image/png';
                        break;
                    case 'image/jpeg':
                        mimeType = 'image/jpeg';
                        break;
                    case 'application/pdf':
                        mimeType = 'application/pdf';
                        break;
                    case 'application/zip':
                        mimeType = 'application/zip';
                        break;
                    case 'video/mp4':
                        mimeType = 'video/mp4';
                        break;
                    case 'video/webm':
                        mimeType = 'video/webm';
                        break;
                    case 'application/vnd.android.package-archive':
                        mimeType = 'application/vnd.android.package-archive';
                        break;
                    default:
                        mimeType = 'application/octet-stream';
                }

                sock.sendMessage(m.chat, { 
                    document: Buffer.from(buffer), 
                    mimetype: mimeType, 
                    fileName: filename 
                }, { quoted: m });
                
            } catch (error) {
                reply(`Error downloading file: ${error.message}`);
            }
        }
    },
    {
        command: ['apk', 'androidapk', 'downloadapk'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply("*Which APK do you want to download?*\nExample: `.apk Instagram`");
            
            try {
                await sock.sendMessage(m.chat, { react: { text: "🔎", key: m.key } });
                await reply(`🔍 Searching APK for *${text}*...`);

                const botname = global.botname || 'ALPHARD MD';
                let appName = text;
                let appIcon = null;
                let dlLink = null;

                // Use apklis API - returns real APK download links
                try {
                    const searchRes = await fetch(`https://apklis.cu/api/v2/application/?search=${encodeURIComponent(text)}&limit=1`, {
                        headers: { 'User-Agent': 'Mozilla/5.0' }
                    });
                    const searchData = await searchRes.json();
                    if (searchData?.results?.length > 0) {
                        const app = searchData.results[0];
                        appName = app.title || text;
                        appIcon = app.icon || null;
                        dlLink = app.apk || null;
                    }
                } catch (_) {}

                // Fallback: use apkpure's direct download API v3
                if (!dlLink) {
                    try {
                        const res2 = await fetch(`https://apkpure.com/api/v2/list?package_name=${encodeURIComponent(text.toLowerCase().replace(/\s+/g, '.'))}&count=1`, {
                            headers: { 'User-Agent': 'Mozilla/5.0' }
                        });
                        const d2 = await res2.json();
                        if (d2?.data?.[0]?.file?.path) {
                            dlLink = d2.data[0].file.path;
                            appName = d2.data[0].title || appName;
                            appIcon = d2.data[0].icon || appIcon;
                        }
                    } catch (_) {}
                }

                // Fallback: Modulify/Androeed JSON API
                if (!dlLink) {
                    try {
                        const res3 = await fetch(`https://androeed.ru/api/apps.php?search=${encodeURIComponent(text)}&count=1`);
                        const d3 = await res3.json();
                        if (d3?.[0]?.apk_url) {
                            dlLink = d3[0].apk_url;
                            appName = d3[0].name || appName;
                            appIcon = d3[0].icon || appIcon;
                        }
                    } catch (_) {}
                }

                if (!dlLink) {
                    await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                    return reply(`❌ Could not find APK for *${text}*. Try the full app name like "com.instagram.android".`);
                }

                await reply(`📥 Downloading *${appName}* APK... Please wait.`);

                // Download the APK as a buffer to send as real file bytes
                const apkResponse = await axios.get(dlLink, {
                    responseType: 'arraybuffer',
                    timeout: 120000,
                    headers: { 'User-Agent': 'Mozilla/5.0' },
                    maxRedirects: 10
                });

                const apkBuffer = Buffer.from(apkResponse.data);
                const fileName = `${appName.replace(/[^\w\s]/gi, '_')}.apk`;

                await sock.sendMessage(m.chat, {
                    document: apkBuffer,
                    fileName: fileName,
                    mimetype: "application/vnd.android.package-archive",
                    contextInfo: {
                        externalAdReply: {
                            title: botname,
                            body: appName,
                            thumbnailUrl: appIcon || undefined,
                            sourceUrl: dlLink,
                            mediaType: 2,
                            showAdAttribution: true,
                            renderLargerThumbnail: true
                        }
                    }
                }, { quoted: m });

                await sock.sendMessage(m.chat, { react: { text: "✅", key: m.key } });

            } catch (error) {
                console.error('APK error:', error);
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                reply(global.mess?.error || "*❌ Failed to download APK. The file may be too large or unavailable.*");
            }
        }
    },
    {
        command: ['gdrive', 'googledrive', 'gdrivedl'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply("*Please provide a Google Drive file URL*");

            try {
                const siputzx = global.siputzx || 'https://api.siputzx.my.id';
                let response = await fetch(`${siputzx}/api/d/gdrive?url=${encodeURIComponent(text)}`);
                let data = await response.json();

                if (response.status !== 200 || !data.status || !data.data) {
                    return reply("*Please try again later or try another command!*");
                }

                const downloadUrl = data.data.download;
                const filePath = path.join(__dirname, `${Date.now()}_${data.data.name}`);

                const writer = fs.createWriteStream(filePath);
                const fileResponse = await axios({
                    url: downloadUrl,
                    method: 'GET',
                    responseType: 'stream'
                });

                fileResponse.data.pipe(writer);

                writer.on('finish', async () => {
                    await sock.sendMessage(m.chat, {
                        document: fs.readFileSync(filePath),
                        fileName: data.data.name,
                        mimetype: fileResponse.headers['content-type'] || 'application/octet-stream'
                    }, { quoted: m });

                    fs.unlinkSync(filePath);
                });

                writer.on('error', (err) => {
                    console.error('Error downloading the file:', err);
                    reply("An error occurred while downloading the file.");
                });

            } catch (error) {
                console.error('Error fetching Google Drive file details:', error);
                reply(global.mess?.error || "*Failed to download from Google Drive*");
            }
        }
    },
    {
        command: ['savestatus', 'save', 'savestatis'],
        operate: async ({ sock, m, saveStatusMessage }) => {
          
                await saveStatusMessage(m);
            
        }
    },
    {
        command: ['itunes', 'applemusic', 'apple'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply("*Please provide a song name*");
            
            try {
                let res = await fetch(`https://api.popcat.xyz/itunes?q=${encodeURIComponent(text)}`);
                if (!res.ok) {
                    throw new Error(`*API request failed with status ${res.status}*`);
                }
                let json = await res.json();
                let songInfo = `*Song Information:*\n\n• *Name:* ${json.name}\n• *Artist:* ${json.artist}\n• *Album:* ${json.album}\n• *Release Date:* ${json.release_date}\n• *Price:* ${json.price}\n• *Length:* ${json.length}\n• *Genre:* ${json.genre}\n• *URL:* ${json.url}`;
                
                if (json.thumbnail) {
                    await sock.sendMessage(
                        m.chat,
                        { image: { url: json.thumbnail }, caption: songInfo },
                        { quoted: m }
                    );
                } else {
                    reply(songInfo);
                }
            } catch (error) {
                console.error(error);
                reply(global.mess?.error || "*Failed to fetch iTunes information*");
            }
        }
    },

    // TikTok command — multi-API fallback (no more rate limit failures)
    {
        command: ['tiktok', 'tt'],
        operate: async ({ sock, m, reply, text, prefix, command }) => {
            if (!text) return reply(`Use : ${prefix + command} <TikTok link>`);

            await sock.sendMessage(m.chat, { react: { text: "⏳", key: m.key } });

            let videoUrl = null, audioUrl = null, images = null;
            let title = '', author = '', likes = '', comments = '', shares = '', plays = '', duration = '';

            // ── API 1: api-dylux (fg.tiktok) ──
            try {
                const data = await fg.tiktok(text);
                const json = data?.result;
                if (json?.play || json?.images) {
                    videoUrl = json.play || null;
                    audioUrl = json.music || null;
                    images = json.images || null;
                    title = json.title || '';
                    author = json.author?.nickname || '';
                    likes = json.digg_count || '';
                    comments = json.comment_count || '';
                    shares = json.share_count || '';
                    plays = json.play_count || '';
                    duration = json.duration || '';
                    console.log('[tiktok] ✅ API 1 (fg.tiktok) success');
                }
            } catch (e) { console.log('[tiktok] ❌ API 1 failed:', e.message); }

            // ── API 2: Tikwm — watermark-free, no rate limit ──
            if (!videoUrl && !images) {
                try {
                    const res2 = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(text)}&hd=1`);
                    const d2 = await res2.json();
                    if (d2?.code === 0 && d2?.data) {
                        const j = d2.data;
                        videoUrl = j.hdplay || j.play || null;
                        audioUrl = j.music || null;
                        images = j.images?.length ? j.images : null;
                        title = j.title || '';
                        author = j.author?.nickname || '';
                        likes = j.digg_count || '';
                        comments = j.comment_count || '';
                        shares = j.share_count || '';
                        plays = j.play_count || '';
                        duration = j.duration || '';
                        console.log('[tiktok] ✅ API 2 (tikwm) success');
                    }
                } catch (e) { console.log('[tiktok] ❌ API 2 failed:', e.message); }
            }

            // ── API 3: Aswin Sparky ──
            if (!videoUrl && !images) {
                try {
                    const res3 = await fetch(`https://api-aswin-sparky.koyeb.app/api/downloader/tiktok?url=${encodeURIComponent(text)}`);
                    const d3 = await res3.json();
                    if (d3?.data?.video || d3?.data?.images) {
                        videoUrl = d3.data.video || null;
                        audioUrl = d3.data.audio || null;
                        images = d3.data.images?.length ? d3.data.images : null;
                        title = d3.data.title || '';
                        author = d3.data.author || '';
                        console.log('[tiktok] ✅ API 3 (aswin) success');
                    }
                } catch (e) { console.log('[tiktok] ❌ API 3 failed:', e.message); }
            }

            // ── API 4: siputzx ──
            if (!videoUrl && !images) {
                try {
                    const siputzx = global.siputzx || 'https://api.siputzx.my.id';
                    const res4 = await fetch(`${siputzx}/api/d/tiktok?url=${encodeURIComponent(text)}`);
                    const d4 = await res4.json();
                    if (d4?.status && d4?.data) {
                        const mediaHD = d4.data.media?.find(x => x.quality === 'HD');
                        const mediaSD = d4.data.media?.find(x => x.quality === 'SD');
                        videoUrl = mediaHD?.url || mediaSD?.url || null;
                        title = d4.data.title || '';
                        author = d4.data.author || '';
                        console.log('[tiktok] ✅ API 4 (siputzx) success');
                    }
                } catch (e) { console.log('[tiktok] ❌ API 4 failed:', e.message); }
            }

            // ── All APIs failed ──
            if (!videoUrl && !images) {
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                return reply('❌ All TikTok download services are busy right now. Please try again in a moment.');
            }

            // ── Build caption ──
            let caption = `[ TIKTOK - DOWNLOAD ]\n\n`;
            if (author)   caption += `◦ *Username* : ${author}\n`;
            if (title)    caption += `◦ *Title* : ${title}\n`;
            if (likes)    caption += `◦ *Like* : ${likes}\n`;
            if (comments) caption += `◦ *Comments* : ${comments}\n`;
            if (shares)   caption += `◦ *Share* : ${shares}\n`;
            if (plays)    caption += `◦ *Play* : ${plays}\n`;
            if (duration) caption += `◦ *Duration* : ${duration}\n`;
            caption += `\n> ${global.wm || ''}`;

            // ── Send content ──
            try {
                if (images && images.length > 0) {
                    for (const img of images) {
                        await sock.sendMessage(m.chat, { image: { url: img } }, { quoted: m });
                    }
                } else {
                    await sock.sendMessage(m.chat, {
                        video: { url: videoUrl },
                        mimetype: 'video/mp4',
                        caption: caption
                    }, { quoted: m });
                    if (audioUrl) {
                        setTimeout(() => {
                            sock.sendMessage(m.chat, { audio: { url: audioUrl }, mimetype: 'audio/mpeg' }, { quoted: m });
                        }, 3000);
                    }
                }
                await sock.sendMessage(m.chat, { react: { text: "✅", key: m.key } });
            } catch (sendError) {
                console.error('[tiktok] Send error:', sendError);
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                reply('❌ Got the video but failed to send it. The file may be too large.');
            }
        }
    },

   {
    command: ['facebook', 'fb'],
    operate: async ({ sock, m, reply, text }) => {
        if (!text) return reply('*Please provide a Facebook URL. Example: .fb https://fb.com/video*');
        
        await sock.sendMessage(m.chat, { react: { text: "⏳", key: m.key } });
        await reply('📥 Downloading Facebook video...');
        
        try {
            let videoUrl = null;
            let videoTitle = 'Facebook Video';

            // API 1: getmyfb (reliable)
            try {
                const res1 = await fetch(`https://getmyfb.com/api?url=${encodeURIComponent(text)}`);
                const d1 = await res1.json();
                if (d1?.links?.[0]?.url) {
                    videoUrl = d1.links[0].url;
                    videoTitle = d1.title || videoTitle;
                }
            } catch (_) {}

            // API 2: SaveFrom-style via SnapSave
            if (!videoUrl) {
                try {
                    const res2 = await fetch(`https://snapsave.app/action.php?lang=en&url=${encodeURIComponent(text)}`, {
                        method: 'GET',
                        headers: { 'User-Agent': 'Mozilla/5.0' }
                    });
                    const d2 = await res2.json();
                    if (d2?.data?.url) {
                        videoUrl = d2.data.url;
                    }
                } catch (_) {}
            }

            // API 3: apiskeith fallback
            if (!videoUrl) {
                try {
                    const res3 = await fetch(`https://apiskeith.top/download/fbdown?url=${encodeURIComponent(text)}`);
                    const d3 = await res3.json();
                    videoUrl = d3?.result?.media?.hd || d3?.result?.media?.sd || null;
                    if (d3?.result?.title) videoTitle = d3.result.title;
                } catch (_) {}
            }

            // API 4: fdown.net (last resort)
            if (!videoUrl) {
                try {
                    const res4 = await fetch(`https://fdown.net/download.php?URLz=${encodeURIComponent(text)}`, {
                        method: 'GET',
                        headers: { 'User-Agent': 'Mozilla/5.0' }
                    });
                    const text4 = await res4.text();
                    const match = text4.match(/href="(https:\/\/video[^"]+)"/);
                    if (match) videoUrl = match[1];
                } catch (_) {}
            }
            
            if (!videoUrl) {
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                return reply('❌ Could not download this Facebook video. The video may be private or unavailable.');
            }
            
            await sock.sendMessage(m.chat, {
                video: { url: videoUrl },
                caption: `✅ *${videoTitle}*\n> ${global.wm || ''}`,
                contextInfo: { externalAdReply: { title: "Facebook Video", sourceUrl: text } }
            }, { quoted: m });
            
            await sock.sendMessage(m.chat, { react: { text: "✅", key: m.key } });
            
        } catch (error) {
            console.error('Facebook error:', error);
            await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
            reply(`❌ Error: ${error.message}`);
        }
    }
},
    {
    command: ['twitter', 'x', 'tw'],
    operate: async ({ sock, m, reply, text }) => {
        if (!text) return reply('*Please provide Twitter/X link or url!*');

        try {
            await sock.sendMessage(m.chat, { 
                react: { text: "⏳", key: m.key } 
            });

            // Using Arslan API
            const apiUrl = `https://arslan-apis.vercel.app/download/twitter?url=${encodeURIComponent(text)}`;
            const response = await fetch(apiUrl);
            const data = await response.json();

            if (!data.status || !data.result) {
                throw new Error('Invalid response');
            }

            const result = data.result;
            
            // Choose video quality (HD preferred, fallback to SD)
            const videoUrl = result.video_hd || result.video_sd;
            
            if (!videoUrl) {
                throw new Error('No video found');
            }

            // Send video with ONLY global.wm as caption
            await sock.sendMessage(
                m.chat,
                {
                    video: { url: videoUrl },
                    caption: `${global.wm || ''}`,
                    contextInfo: {
                        externalAdReply: {
                            title: "Twitter Video",
                            body: result.desc?.substring(0, 50) || "Downloaded",
                            thumbnailUrl: result.thumb,
                            mediaType: 1,
                            sourceUrl: text
                        }
                    }
                },
                { quoted: m }
            );
            
            await sock.sendMessage(m.chat, { 
                react: { text: "✅", key: m.key } 
            });

        } catch (error) {
            console.error('Twitter command error:', error);
            await sock.sendMessage(m.chat, { 
                react: { text: "❌", key: m.key } 
            });
            reply(`❌ *Failed to download:* ${error.message}`);
        }
    }
},
{
  command: ['tiktok2', 'tt2', 'tikdl2'],
  operate: async ({ m, reply, args, sock }) => {
    const url = args[0];
    
    if (!url) return reply("*Please provide a TikTok URL.*`");
    
    try {
      await reply("📥 Downloading TikTok video...");
      
      const response = await fetch(`${global.siputzx}/api/d/tiktok?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      
      if (!data.status || !data.data) {
        return reply("*Failed to download TikTok video. Check the URL*.");
      }
      
      const result = data.data;
      
      // Choose HD if available, otherwise SD
      const videoUrl = result.media?.find(m => m.quality === 'HD')?.url || 
                      result.media?.find(m => m.quality === 'SD')?.url;
      
      if (!videoUrl) {
        return reply("*No video URL found in response*.");
      }
      
      await sock.sendMessage(m.chat, {
        video: { url: videoUrl },
        caption: `> ${global.wm || ''}`
      }, { quoted: m });
      
      await sock.sendMessage(m.chat, { 
        react: { text: "✅", key: m.key } 
      });
      
    } catch (error) {
      console.error('TikTok download error:', error);
      reply("*Error downloading TikTok video. Try again later*.");
      await sock.sendMessage(m.chat, { 
        react: { text: "❌", key: m.key } 
      });
    }
  }
},
    {
        command: ['tiktokaudio', 'tta'],
        operate: async ({ sock, m, reply, args, fetchJson }) => {
            if (!args[0]) return reply('*Please provide a TikTok audio url!*');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: "⏳", key: m.key } });
                
                let apiUrl = await fetchJson(`https://api-aswin-sparky.koyeb.app/api/downloader/tiktok?url=${args[0]}`);
                
                await sock.sendMessage(
                    m.chat,
                    {
                        audio: { url: apiUrl.data.audio },
                        fileName: "tiktok.mp3",
                        mimetype: "audio/mpeg",
                    },
                    { quoted: m }
                );
                
                await sock.sendMessage(m.chat, { react: { text: "✅", key: m.key } });
                
            } catch (error) {
                console.error(error);
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                reply(global.mess?.error || "*Failed to download TikTok audio*");
            }
        }
    },
{
    command: ['video', 'ytmp4', 'ytvideo', 'mp4', 'ytv'],
    operate: async ({ sock, m, reply, text, prefix, command }) => {
        if (!text) return reply(`❌ Provide a name or YouTube link!\nExample: *${prefix + command} Shape of You*`);
        try {
            await sock.sendMessage(m.chat, { react: { text: '🔎', key: m.key } });
            let videoUrl = text, title = 'media', thumb = null;
            if (!/youtube\.com|youtu\.be/.test(text)) {
                const { videos } = await yts(text);
                if (!videos?.length) return reply('⚠️ No results found!');
                videoUrl = videos[0].url; title = videos[0].title; thumb = videos[0].thumbnail;
            }
            if (thumb) await sock.sendMessage(m.chat, { image: { url: thumb }, caption: `🎬 *${title}*\n\n𝘿𝙤𝙬𝙣𝙡𝙤𝙖𝙙𝙞𝙣𝙜...\n\n> ${global.wm}` }, { quoted: m });
            const info = await getVideo(videoUrl);
            await sock.sendMessage(m.chat, { video: { url: info.url }, mimetype: 'video/mp4', caption: `🎬 *${info.title || title}*\n\n> ${global.wm}` }, { quoted: m });
            await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            console.error(command, 'error:', err.message);
            await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            reply('❌ Download failed. Try again later.');
        }
    }
},
{
    command: ['video2', 'ytmp42', 'ytmp4doc', 'videodoc'],
    operate: async ({ sock, m, reply, text, prefix, command }) => {
        if (!text) return reply(`❌ Provide a name or YouTube link!\nExample: *${prefix + command} Shape of You*`);
        try {
            await sock.sendMessage(m.chat, { react: { text: '🔎', key: m.key } });
            let videoUrl = text, title = 'media', thumb = null;
            if (!/youtube\.com|youtu\.be/.test(text)) {
                const { videos } = await yts(text);
                if (!videos?.length) return reply('⚠️ No results found!');
                videoUrl = videos[0].url; title = videos[0].title; thumb = videos[0].thumbnail;
            }
            if (thumb) await sock.sendMessage(m.chat, { image: { url: thumb }, caption: `🎬 *${title}*\n\n𝘿𝙤𝙬𝙣𝙡𝙤𝙖𝙙𝙞𝙣𝙜...\n\n> ${global.wm}` }, { quoted: m });
            const info = await getVideo(videoUrl);
            await sock.sendMessage(m.chat, { document: { url: info.url }, mimetype: 'video/mp4', fileName: `${(info.title || title).replace(/[<>:"/\\|?*]/g, '_')}.mp4` }, { quoted: m });
            await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            console.error(command, 'error:', err.message);
            await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            reply('❌ Download failed. Try again later.');
        }
    }
},
{
  command: ['pindl', 'pinterestdl', 'pindownload'],
  operate: async ({ m, reply, args, sock }) => {
    const url = args[0];
    
    if (!url) return reply("*Please provide a Pinterest URL. Example: `.pindl https://pin.it/1zdlg6EPT*`");
    
    try {
      const response = await fetch(`${global.api}/download/pindl3?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      
      if (!data.status || !data.result) {
        return reply(`Failed to download from Pinterest. Check the URL.`);
      }
      
      const { thumb, video, image } = data.result;
      
      // If it's a video
      if (video) {
        await sock.sendMessage(m.chat, {
          video: { url: video },
          caption: "✅ *Pinterest Video Downloaded*",
          thumbnail: { url: thumb }
        }, { quoted: m });
      }
      // If it's an image
      else if (image) {
        await sock.sendMessage(m.chat, {
          image: { url: image },
          caption: "✅ *Pinterest Image Downloaded*"
        }, { quoted: m });
      }
      else {
        reply("❌ No downloadable content found.");
      }
      
    } catch (error) {
      console.error('Pinterest Download Error:', error);
      reply("❌ Error downloading from Pinterest. Try again later.");
    }
  }
},
{
  command: ['pindl', 'pinterestdl', 'pindownload'],
  operate: async ({ m, reply, args, sock }) => {
    const url = args[0];
    
    if (!url) return reply("*Please provide a Pinterest URL. Example: `.pindl https://pin.it/1zdlg6EPT*`");
    
    try {
      const response = await fetch(`${global.api}/download/pindl3?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      
      if (!data.status || !data.result) {
        return reply(`Failed to download from Pinterest. Check the URL.`);
      }
      
      const { thumb, video, image } = data.result;
      
      // If it's a video
      if (video) {
        await sock.sendMessage(m.chat, {
          video: { url: video },
          caption: "✅ *Pinterest Video Downloaded*",
          thumbnail: { url: thumb }
        }, { quoted: m });
      }
      // If it's an image
      else if (image) {
        await sock.sendMessage(m.chat, {
          image: { url: image },
          caption: "✅ *Pinterest Image Downloaded*"
        }, { quoted: m });
      }
      else {
        reply("❌ No downloadable content found.");
      }
      
    } catch (error) {
      console.error('Pinterest Download Error:', error);
      reply("❌ Error downloading from Pinterest. Try again later.");
    }
  }
},
{
  command: ['instaposts', 'igposts', 'instagramposts'],
  operate: async ({ m, reply, args, sock }) => {
    const query = args.join(' ');
    
    if (!query) return reply("*Please provide a search term. Example: `.instaposts ronaldo*`");
    
    try {
      const response = await fetch(`${global.api}/download/instaposts?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      
      if (!data.status) {
        return reply(`Failed to fetch Instagram posts.`);
      }
      
      if (data.result.total === 0 || !data.result.items?.length) {
        return reply(`No Instagram posts found for "${query}"`);
      }
      
      let message = `*Instagram Posts for "${query}"*\n\n`;
      message += `*📊 Total:* ${data.result.total}\n\n`;
      
      data.result.items.slice(0, 5).forEach((post, i) => {
        message += `*${i + 1}. Post*\n`;
        if (post.caption) message += `📝 ${post.caption.substring(0, 100)}${post.caption.length > 100 ? '...' : ''}\n`;
        if (post.likes) message += `❤️ Likes: ${post.likes}\n`;
        if (post.comments) message += `💬 Comments: ${post.comments}\n`;
        if (post.url) message += `🔗 ${post.url}\n`;
        message += `\n`;
      });
      
      reply(message);
    } catch (error) {
      console.error('Instagram Posts Error:', error);
      reply("❌ Error fetching Instagram posts. Try again later.");
    }
  }
},
{
    command: ['spotify', 'sp', 'spotifydl'],
    operate: async ({ sock, m, reply, text }) => {
        if (!text) return reply('*Please provide a Spotify track URL!*\nExample: .spotify https://open.spotify.com/track/0RX5UmW4ID0NtobeGupa6x');

        try {
            await sock.sendMessage(m.chat, { 
                react: { text: "🎵", key: m.key } 
            });

            // Using Arslan API
            const apiUrl = `https://arslan-apis.vercel.app/download/spotifydl?url=${encodeURIComponent(text)}`;
            const response = await fetch(apiUrl);
            const data = await response.json();

            if (!data.status || !data.result) {
                throw new Error('Failed to fetch track info');
            }

            const track = data.result;
            
            // Check if download URL is valid
            if (!track.download || track.download.includes('undefined')) {
                return reply('❌ Download link not available. The API might be having issues.');
            }

            // Format duration (convert from milliseconds)
            const duration = Math.floor(track.durasi / 1000);
            const minutes = Math.floor(duration / 60);
            const seconds = duration % 60;
            const durationStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;

            // Send track info with thumbnail
            await sock.sendMessage(
                m.chat,
                {
                    image: { url: track.image },
                    caption: `🎵 *Spotify Track*\n\n` +
                             `*Title:* ${track.title}\n` +
                             `*Artist:* ${track.artis}\n` +
                             `*Duration:* ${durationStr}\n\n` +
                             `⬇️ Downloading audio...`
                },
                { quoted: m }
            );

            // Download and send audio
            try {
                await sock.sendMessage(
                    m.chat,
                    {
                        audio: { url: track.download },
                        mimetype: 'audio/mpeg',
                        fileName: `${track.title} - ${track.artis}.mp3`.replace(/[<>:"/\\|?*]/g, '_')
                    },
                    { quoted: m }
                );
                
                await sock.sendMessage(m.chat, { 
                    react: { text: "✅", key: m.key } 
                });
                
            } catch (audioError) {
                console.error('Audio download error:', audioError);
                reply('❌ Failed to download audio. The download link may be invalid.');
                await sock.sendMessage(m.chat, { 
                    react: { text: "❌", key: m.key } 
                });
            }

        } catch (error) {
            console.error('Spotify error:', error);
            await sock.sendMessage(m.chat, { 
                react: { text: "❌", key: m.key } 
            });
            reply(`❌ *Error:* ${error.message}`);
        }
    }
},
{
  command: ['capcut', 'cc', 'capcutdl'],
  operate: async ({ m, reply, args, sock }) => {
    const url = args[0];
    
    if (!url) return reply("*Please provide a CapCut template URL.*`");
    
    try {
      await reply("📥 Downloading CapCut template...");
      
      const response = await fetch(`${global.siputzx}/api/d/capcut?url=${encodeURIComponent(url)}`);
      const data = await response.json();
      
      if (!data.status || !data.data || !data.data.originalVideoUrl) {
        return reply("*Failed to download CapCut template. Check the URL*.");
      }
      
      const { title, originalVideoUrl, authorName } = data.data;
      
      await sock.sendMessage(m.chat, {
        video: { url: originalVideoUrl },
        caption: `📹 *CapCut Template*\n📝 ${title || 'No title'}\n👤 By: ${authorName || 'Unknown'}\n\n> ${global.wm || ''}`
      }, { quoted: m });
      
      await sock.sendMessage(m.chat, { 
        react: { text: "✅", key: m.key } 
      });
      
    } catch (error) {
      console.error('CapCut download error:', error);
      reply("*Error downloading CapCut template. Try again later.*");
      await sock.sendMessage(m.chat, { 
        react: { text: "❌", key: m.key } 
      });
    }
  }
}
    
];