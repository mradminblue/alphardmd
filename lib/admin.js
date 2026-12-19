'use strict';
const fs = require('fs');
const path = require('path');
const { getStrings, chatLocale } = require('./strings');
const configManager = require('./configManager');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;

const err = (command, e) => ({ type:'ERR', code:'ERROR_IN_COMMAND', quoted:true,
    data:{ command, error:e?.message || String(e) } });
const norm = jid => String(jid || '').split('@')[0].split(':')[0];
const botNorms = sock => new Set([norm(sock.user?.id), norm(sock.user?.lid), norm(sock.user?.phoneNumber)]);

function loadBanned() {
    const data = configManager.getJson('data/banned.json', []);
    return Array.isArray(data) ? data : [];
}
function saveBanned(list) {
    configManager.setJson('data/banned.json', list);
}

async function banCommand(sock, chatId, senderId, message, args) {
    const user = args.user;
    if (botNorms(sock).has(norm(user)))
        return { type:'TXT', quoted:true, code:'CANT_BAN_BOT' };
    try {
        const banned = loadBanned();
        if (banned.includes(user))
            return { type:'TXT', quoted:true, code:'ALREADY_BANNED', data:{ user } };
        banned.push(user); saveBanned(banned);
        return { type:'TXT', quoted:true, code:'BANNED', data:{ user } };
    } catch (e) { return err('ban', e); }
}
banCommand.manifest = { name:'ban', category:'admin', aliases:[], inputs:'@', description:'Ban a user' };

async function unbanCommand(sock, chatId, senderId, message, args) {
    const user = args.user || args.target;
    try {
        const banned = loadBanned();
        const i = banned.indexOf(user);
        if (i < 0) return { type:'TXT', quoted:true, code:'NOT_BANNED', data:{ user } };
        banned.splice(i, 1); saveBanned(banned);
        return { type:'TXT', quoted:true, code:'UNBANNED', data:{ user } };
    } catch (e) { return err('unban', e); }
}
unbanCommand.manifest = { name:'unban', category:'admin', aliases:[], inputs:'@|PN', description:'Unban a user' };

async function kickCommand(sock, chatId, senderId, message, args) {
    const users = args.users?.length ? args.users : [args.user];
    if (users.some(u => botNorms(sock).has(norm(u))))
        return { type:'TXT', quoted:true, code:'CANT_KICK_BOT' };
    try {
        await sock.groupParticipantsUpdate(chatId, users, 'remove');
        return { type:'TXT', quoted:true, code:'KICKED', data:{ users } };
    } catch (e) { return err('kick', e); }
}
kickCommand.manifest = { name:'kick', category:'admin', aliases:[], inputs:'@', description:'Kick user(s)' };

async function unmuteCommand(sock, chatId) {
    try {
        const metadata = await sock.groupMetadata(chatId);
        if (metadata.announce !== true)
            return { type:'TXT', quoted:true, code:'GROUP_ALREADY_UNMUTED' };
        await sock.groupSettingUpdate(chatId, 'not_announcement');
        return { type:'TXT', quoted:true, code:'GROUP_UNMUTED' };
    } catch (e) { return err('unmute', e); }
}
unmuteCommand.manifest = { name:'unmute', category:'admin', aliases:[], inputs:'.', description:'Unmute the group' };

async function tagAllCommand(sock, chatId) {
    try {
        const participants = (await sock.groupMetadata(chatId)).participants || [];
        if (!participants.length) throw new Error('no participants found in the group');
        return { type:'TXT', quoted:true, code:'TAGALL',
            data:{ list:participants.map(p => '@' + norm(p.id)).join('\n') },
            mentions:participants.map(p => p.id) };
    } catch (e) { return err('tagall', e); }
}
tagAllCommand.manifest = { name:'tagall', category:'admin', aliases:[], inputs:'.', description:'Tag all members' };

async function groupInfoCommand(sock, chatId) {
    try {
        const md = await sock.groupMetadata(chatId);
        let pp;
        try { pp = await sock.profilePictureUrl(chatId, 'image'); }
        catch { pp = 'https://i.imgur.com/2wzGhpF.jpeg'; }
        const admins = md.participants.filter(p => p.admin);
        const owner = md.owner || admins.find(p => p.admin === 'superadmin')?.id ||
            chatId.split('-')[0] + '@s.whatsapp.net';
        return { type:'IMG', url:pp, quoted:true, code:'GROUPINFO',
            data:{ id:md.id, name:md.subject, members:md.participants.length,
                owner:'@' + norm(owner),
                admins:admins.map((v, i) => `${i + 1}. @${norm(v.id)}`).join('\n'),
                desc:md.desc?.toString() || msgs(chatId).NO_DESCRIPTION },
            mentions:[...admins.map(v => v.id), owner] };
    } catch (e) { return err('groupinfo', e); }
}
groupInfoCommand.manifest = { name:'groupinfo', category:'general', aliases:[], inputs:'.', description:'Group info' };

async function resetlinkCommand(sock, chatId) {
    try {
        const code = await sock.groupRevokeInvite(chatId);
        return { type:'TXT', quoted:true, code:'RESETLINK', data:{ code } };
    } catch (e) { return err('resetlink', e); }
}
resetlinkCommand.manifest = { name:'resetlink', category:'admin', aliases:[], inputs:'.', description:'Reset group link' };

module.exports = { banCommand, unbanCommand, kickCommand, unmuteCommand,
    tagAllCommand, groupInfoCommand, resetlinkCommand };
