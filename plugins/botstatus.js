/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/botstatus.js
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


const { runtime,
formatSize,
sleep,
getBuffer
 } = require('../start/lib/myfunction');
 const moment = require('moment-timezone');
 const os = require('os');
 const fs = require('fs');
 const { performance } = require("perf_hooks");
const fetch = require('node-fetch');
const axios = require('axios');
const checkDiskSpace = require('check-disk-space').default;

// Function to check bandwidth (simplified version)
async function checkBandwidth() {
    return {
        download: formatSize(0), // You can implement actual bandwidth tracking
        upload: formatSize(0)    // You can implement actual bandwidth tracking
    };
}

module.exports = [

{
    command: ['ping', 'p'],
    operate: async ({ sock, m, reply, db, botNumber }) => {
        const botName = await db.get(botNumber, 'botname', global.botname || 'ALPHARD MD');
        const start = performance.now();
        
        const sent = await sock.sendMessage(m.chat, { 
            text: "▸ *Pong!*" 
        }, { quoted: m });
        
        const ping = (performance.now() - start).toFixed(1);
        
        const response = `🔷 *${botName}* Speed : ${ping} Ms`;

        await sock.sendMessage(m.chat, {
            text: response,
            edit: sent.key
        });
    }
},
    {
    command: ['alive'],
    operate: async ({ sock, m, reply, getServerUptime }) => { 
        const serverUptime = getServerUptime();
        
        // Array of image URLs
        const imageUrls = [
            './start/lib/Media/Images/alphard1.jpg',
            './start/lib/Media/Images/alphard2.jpg',
            './start/lib/Media/Images/alphard3.jpg',
            './start/lib/Media/Images/alphard4.jpg',
            './start/lib/Media/Images/alphard5.jpg',
            './start/lib/Media/Images/alphard6.jpg'
        ];
        
        
        // Randomly select an image
        const randomImageUrl = imageUrls[Math.floor(Math.random() * imageUrls.length)];
        
        // Send the randomly selected image with caption (using server uptime)
        await sock.sendMessage(
            m.chat, 
            { 
                image: fs.readFileSync(randomImageUrl),
                caption: `*🌹Hi. I am 👑 ${global.botname}, a friendly advanced WhatsApp bot. Don't worry, I'm still Alive☺🚀*\n\n*⏰ Server Uptime: ${serverUptime}*`
            },
            { quoted: m }
        );
        
    }
},
    {
        command: ['bothosting', 'deploy', 'hosting', 'deploybot'],
        operate: async ({ sock, m, reply, from }) => {
            try {
                const message = `
*STEPS ON HOW TO DEPLOY A WHATSAPP BOT*
First you need a GitHub account.
Create one using the link:
https://github.com/

Secondly create a discord account.
https://discord.com/login

Once your done creating and verifying the two account, move over to the next step.

*NEXT STEPS*
Next step is to fork the bot repository. Click the link
https://github.com/mradminblue/alphardmd

Then download the zip file.

Now authorise your discord account then claim coins for 3days, each day u can claim 10 coins.

https://bot-hosting.net

*NOTE:* Some bot require larger server to process while. (25 coin)

When your done creating a server (25 coin) open the server.

Upload your bot code you have downloaded

Start server Enjoy 😉
                `.trim();

                await sock.sendMessage(from, {
                    image: fs.readFileSync('./start/lib/Media/Images/alphard1.jpg'),
                    caption: message,
                    contextInfo: {
                        mentionedJid: [m.sender],
                        forwardingScore: 999,
                        isForwarded: true,
                        forwardedNewsletterMessageInfo: {
                            newsletterJid: '120363401548261516@newsletter',
                            newsletterName: '🪀『ALPHARD MD』🪀',
                            serverMessageId: 143
                        }
                    }
                }, { quoted: m });

            } catch (e) {
                console.error("Support Cmd Error:", e);
                reply(`⚠️ An error occurred:\n${e.message}`);
            }
        }
    },
    {
    command: ['uptime', 'up', 'runtime'],
    operate: async ({ sock, m, reply, getServerUptime }) => { 
        const serverUptime = getServerUptime();
        
        const info = `🔸 *Server Uptime* : *${serverUptime}*`;

        await sock.sendMessage(m.chat, { text: info }, { quoted: m });
    }
},
        {
        command: ['botinfo', 'info', 'about'],
        operate: async ({ sock, m, reply, botNumber, db }) => {
            const botname = await db.get(botNumber, 'botname', global.botname || 'ALPHARD MD');
            const ownername = await db.get(botNumber, 'ownername', 'Not set');
            
            const botInfo = `
┏▣ ◈ *BOT INFORMATION* ◈
┃
┃  *Name*    : ${botname}
┃  *Owner*   : ${ownername}
┃  *Version* : ${global.versions || '1.4.0'}
┃  *Commands*: 100+
┃  *Runtime* : ${runtime(process.uptime())}
┃
┗▣`;

const imageUrls = [
    './start/lib/Media/Images/alphard1.jpg',
    './start/lib/Media/Images/alphard3.jpg',
    './start/lib/Media/Images/alphard4.jpg',
    './start/lib/Media/Images/alphard2.jpg',
    './start/lib/Media/Images/alphard5.jpg',
    './start/lib/Media/Images/alphard6.jpg'
];

const imageUrl = imageUrls[Math.floor(Math.random() * imageUrls.length)];



await sock.sendMessage(
    m.chat, 
    { 
        image: fs.readFileSync(imageUrl),
        caption: `*🌹Hi. I am 👑 ${global.botname}, a friendly WhatsApp bot.*${botInfo}`
    },
    { quoted: m }
);

        }
    },
    {
    command: ['botstatus', 'systeminfo', 'stats'],
    operate: async ({ sock, m, reply, getHostPlatform, getServerUptime }) => {
        const used = process.memoryUsage();
        const totalRam = os.totalmem();
        const freeRam = os.freemem();
        const usedRam = totalRam - freeRam;
        const ramPercent = ((usedRam / totalRam) * 100).toFixed(1);
        
        const disk = await checkDiskSpace(process.cwd());
        const diskUsed = disk.size - disk.free;
        const diskPercent = ((diskUsed / disk.size) * 100).toFixed(1);
        
        const start = performance.now();
        await reply("⏳ *Calculating system Info...*");
        const ping = (performance.now() - start).toFixed(2);
        
        const serverUptime = getServerUptime();
        
        const cpus = os.cpus();
        const cpuModel = cpus[0].model;
        const cpuCores = cpus.length;
        const loadAvg = os.loadavg();
        
        const status = `
┏▣ ◈ *BOT STATUS* ◈
┃
🔸 *Ping*          : ${ping}ms
🔸 *Server Uptime* : ${serverUptime}
┃
🔹 *RAM*           : ${formatSize(usedRam)} / ${formatSize(totalRam)} (${ramPercent}%)
🔹 *Heap*          : ${formatSize(used.heapUsed)} / ${formatSize(used.heapTotal)}
┃
🔸 *Disk*          : ${formatSize(diskUsed)} / ${formatSize(disk.size)} (${diskPercent}%)
🔸 *Free Disk*     : ${formatSize(disk.free)}
┃
🔹 *CPU*           : ${cpuModel.substring(0, 25)}... (${cpuCores} cores)
🔹 *Load*          : ${loadAvg[0].toFixed(2)}%, ${loadAvg[1].toFixed(2)}%, ${loadAvg[2].toFixed(2)}%
┃
🔸 *Platform*      : ${getHostPlatform()} ${os.release()}
🔸 *Node*          : ${process.version}
🔸 *Host*          : ${os.hostname()}
┃
┗▣`;

        await sock.sendMessage(m.chat, { text: status }, { quoted: m });
    }
},
    {
    command: ['repo', 'source', 'sourcecode', 'repository'],
    operate: async ({ sock, m, reply }) => {
        try {
            const repoOwner = "mradminblue";
            const repoName = "alphardmd";
            const apiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}`;
            
            const { data } = await axios.get(apiUrl, {
                timeout: 5000,
                headers: { 'User-Agent': 'ALPHARD MD Bot' }
            });

            const repoInfo = `
┏▣ ◈ *ALPHARD MD Repository* ◈
┃
🔸 *Repository*  : ${data.name || repoName}
🔸 *Owner*       : ${repoOwner}
🔸 *Description* : ${data.description || 'No description'}
┃
🔹 *Stars*       :  ${data.stargazers_count || 0}
🔹 *Forks*       :  ${data.forks_count || 0}
🔹 *Issues*      :  ${data.open_issues_count || 0}
🔹 *Watchers*    : 👀 ${data.watchers_count || 0}
┃
🔸 *Language*    : ${data.language || 'N/A'}
🔸 *License*     : ${data.license?.name || 'None'}
🔸 *Created*     : ${new Date(data.created_at).toLocaleDateString()}
🔸 *Updated*     :  ${new Date(data.updated_at).toLocaleDateString()}
┃
🔹 *GitHub Link* :
🔹 https://github.com/${repoOwner}/${repoName}
┃
┗▣

✨ @${m.sender.split("@")[0]} *Don't forget to ⭐ star the repo!* ✨`;

            const thumbnailUrl = 'https://i.ibb.co/Fkn2pv1y/alphard1.png';
            
            await sock.sendMessage(m.chat, {
                text: repoInfo,
                contextInfo: {
                    mentionedJid: [m.sender],
                    externalAdReply: {
                        title: "🌟 ALPHARD MD Repository",
                        body: `⭐ ${data.stargazers_count || 0} Stars | 🍴 ${data.forks_count || 0} Forks`,
                        thumbnailUrl: thumbnailUrl,  
                        sourceUrl: `https://github.com/${repoOwner}/${repoName}`,
                        mediaType: 1,
                        renderLargerThumbnail: true
                    }
                }
            }, { quoted: m });

        } catch (error) {
            console.error('Repo error:', error);
            const fallbackInfo = `
┏▣ ◈ *REPOSITORY* ◈
┃
🔸 *Repository* : ALPHARD MD
🔸 *Owner*      : mradminblue
🔸 *GitHub*     : https://github.com/mradminblue/alphardmd
┃
┗▣

✨ @${m.sender.split("@")[0]} *Visit the repo to ⭐ star!* ✨`;

            await sock.sendMessage(m.chat, { 
                text: fallbackInfo,
                contextInfo: { 
                    mentionedJid: [m.sender],
                    externalAdReply: {
                        title: "ALPHARD MD",
                        body: "GitHub Repository",
                        thumbnailUrl: 'https://i.ibb.co/Fkn2pv1y/alphard1.png',
                        sourceUrl: "https://github.com/mradminblue/alphardmd"
                    }
                }
            }, { quoted: m });
        }
    }
}


];