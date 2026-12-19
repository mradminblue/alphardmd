'use strict';
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const axios = require('axios');
const moment = require('moment-timezone');
const { getOwnerNumber } = require('./isOwner');
const tenant = require('./tenant');
const digits = (s) => String(s || '').replace(/[^0-9]/g, '');
const { getStrings, chatLocale } = require('./strings');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;

const botName = () => global.configManager?.get?.('botName') || 'DACH XMD LITE';
const err = (code, data) => ({ type:'ERR', code, data, quoted:true });

async function aliveCommand() {
    return { type:'TXT', quoted:true, code:'ALIVE', data:{ botName:botName() } };
}
aliveCommand.manifest = { name:'alive', category:'general', aliases:[], inputs:'.', description:'Bot status' };

async function clearCommand() {
    return { type:'SEQ', items:[
        { type:'TXT', code:'CLEARING' },
        { type:'DEL', key:'last' }
    ]};
}
clearCommand.manifest = { name:'clear', category:'admin', aliases:[], inputs:'.', description:'Clear bot message' };

async function ownerCommand() {
    return { type:'CNT', name:'Owner', phone:getOwnerNumber() };
}
ownerCommand.manifest = { name:'owner', category:'general', aliases:[], inputs:'.', description:'Owner contact' };

async function restartCommand(sock, chatId, senderId, message) {
    if (!tenant.isMaster())
        return { type:'TXT', quoted:true, code:'BOT_MASTER_ONLY', data:{} };
    if (!message?.key?.fromMe && digits(senderId) !== getOwnerNumber())
        return { type:'TXT', quoted:true, code:'BOT_OWNER_ONLY', data:{} };
    setTimeout(() => {
        console.log('[restart] exiting with 1 for Pterodactyl auto-restart...');
        process.exit(1);
    }, 1000);
    return { type:'TXT', quoted:true, code:'RESTARTING' };
}
restartCommand.manifest = { name:'restart', category:'owner', aliases:[], inputs:'.', description:'Restart bot' };

async function staffCommand(sock, chatId) {
    try {
        const md = await sock.groupMetadata(chatId);
        let pp;
        try { pp = await sock.profilePictureUrl(chatId, 'image'); }
        catch { pp = 'https://i.imgur.com/2wzGhpF.jpeg'; }
        const admins = md.participants.filter(p => p.admin);
        if (!admins.length) return { type:'TXT', quoted:true, code:'STAFF_NO_ADMINS' };
        const owner = md.owner || admins.find(p => p.admin === 'superadmin')?.id ||
            chatId.split('-')[0] + '@s.whatsapp.net';
        const list = admins.map((v, i) => `${i + 1}. @${v.id.split('@')[0]}`).join('\n▢ ');
        return { type:'IMG', url:pp, quoted:true, code:'STAFF_CAPTION',
            data:{ subject:md.subject, list },
            mentions:[...admins.map(v => v.id), owner] };
    } catch (e) { return err('ERROR_IN_COMMAND', { command:'staff', error:e.message }); }
}
staffCommand.manifest = { name:'staff', category:'general', aliases:[], inputs:'.', description:'Group admins' };

async function goodnightCommand() {
    try {
        const res = await fetch('https://shizoapi.onrender.com/api/texts/lovenight?apikey=shizo');
        if (!res.ok) throw new Error(await res.text());
        const json = await res.json();
        if (!json.result) throw new Error('empty result');
        return { type:'TXT', quoted:true, text:String(json.result) };
    } catch { return err('GOODNIGHT_FAILED'); }
}
goodnightCommand.manifest = { name:'goodnight', category:'fun', aliases:[], inputs:'.', description:'Goodnight message' };

async function memeCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const px = meta ? (meta.prefixUsed || '') : '.';
    try {
        const res = await fetch('https://shizoapi.onrender.com/api/memes/cheems?apikey=shizo');
        if (!res.headers.get('content-type')?.includes('image'))
            throw new Error('Invalid response type from API');
        const buffer = await res.buffer();
        return { type:'SEQ', items:[
            { type:'IMG', buffer, quoted:true, code:'MEME_CAPTION' },
            { type:'BTN', body:msgs(chatId).MEME_MORE, quoted:true, buttons:[
                { text:msgs(chatId).MEME_ANOTHER, id:px + 'meme' },
                { text:msgs(chatId).MEME_JOKE, id:px + 'joke' }
            ]}
        ]};
    } catch { return err('MEME_FAILED'); }
}
memeCommand.manifest = { name:'meme', category:'sticker', aliases:[], inputs:'.', description:'Random meme' };

async function newsCommand() {
    try {
        const apiKey = 'dcd720a6f1914e2d9dba9790c188c08c';
        const res = await axios.get(`https://newsapi.org/v2/top-headlines?country=us&apiKey=${apiKey}`);
        const list = res.data.articles.slice(0, 5)
            .map((a, i) => `${i + 1}. *${a.title}*\n${a.description}\n`).join('\n');
        return { type:'TXT', quoted:true, code:'NEWS', data:{ list } };
    } catch { return err('NEWS_FAILED'); }
}
newsCommand.manifest = { name:'news', category:'general', aliases:[], inputs:'.', description:'Latest news' };

async function lyricsCommand(sock, chatId, senderId, message, args) {
    const title = args.free;
    try {
        const res = await fetch(`https://lyricsapi.fly.dev/api/lyrics?q=${encodeURIComponent(title)}`);
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        const lyrics = data?.result?.lyrics;
        if (!lyrics) return err('LYRICS_NOT_FOUND', { title });
        return { type:'TXT', quoted:true,
            text: lyrics.length > 4096 ? lyrics.slice(0, 4093) + '...' : lyrics };
    } catch { return err('LYRICS_FAILED', { title }); }
}
lyricsCommand.manifest = { name:'lyrics', category:'general', aliases:[], inputs:'F', description:'Song lyrics' };

async function githubCommand() {
    try {
        const res = await fetch('https://api.github.com/repos/mradminblue/dachxmdlite');
        if (!res.ok) throw new Error('Error fetching repository data');
        const j = await res.json();
        const buffer = fs.readFileSync(path.join(__dirname, '../assets/bot_image.jpg'));
        return { type:'IMG', buffer, quoted:true, code:'GITHUB_CAPTION', data:{
            botName:botName(), name:j.name, watchers:j.watchers_count,
            size:(j.size / 1024).toFixed(2),
            updated:moment(j.updated_at).format('DD/MM/YY - HH:mm:ss'),
            url:j.html_url, forks:j.forks_count, stars:j.stargazers_count } };
    } catch { return err('GITHUB_FAILED'); }
}
githubCommand.manifest = { name:'github', category:'github', aliases:['git','sc','script','repo'], inputs:'.', description:'Bot repository' };

module.exports = { aliveCommand, clearCommand, ownerCommand, restartCommand, staffCommand,
    goodnightCommand, memeCommand, newsCommand, lyricsCommand, githubCommand };
