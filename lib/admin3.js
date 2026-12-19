'use strict';
const fs = require('fs');
const path = require('path');
const { loadUserGroupData } = require('./index');
const { getWarnLimit } = require('./enforcer');
const isOwner = require('./isOwner');
const configManager = require('./configManager');
const { handleCommand, handleJoinEvent, handleLeaveEvent } = require('./groupEvents');

async function warningsCommand(sock, chatId, senderId, message, args, mentionedJids) {
    const target = (mentionedJids && mentionedJids[0]) || senderId;
    let limit = 3;
    try { limit = getWarnLimit(); } catch {}
    let normal = 0;
    try {
        const data = configManager.getJson('data/warnings.json', {});
        const e = data[chatId]?.[target];
        if (typeof e === 'number') normal = e;
        else if (typeof e?.normal === 'number') normal = e.normal;
        else if (typeof e?.count === 'number') normal = e.count;
    } catch {}
    const byViolation = {};
    try {
        const entry = loadUserGroupData()?.warnings?.[chatId]?.[target];
        if (entry && typeof entry === 'object')
            for (const [k, v] of Object.entries(entry))
                if (k !== 'legacy' && typeof v === 'number' && v > 0) byViolation[k] = v;
    } catch {}
    const others = Object.keys(byViolation).length
        ? Object.entries(byViolation).sort((a, b) => b[1] - a[1])
            .map(([n, c]) => n.charAt(0).toUpperCase() + n.slice(1) + ': ' + c).join('\n')
        : 'None 🆓';
    return { type: 'TXT', quoted: true, code: 'WARNINGS', mentions: [target], data: { limit, normal, others } };
}
warningsCommand.manifest = { name: 'warnings', category:'admin', aliases: [], inputs: '@?', scope: 'group', description: 'Show warnings' };

async function tagNotAdminCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        if (!message.key.fromMe && !(await isOwner(senderId, sock, chatId))) return null;
        const metadata = await sock.groupMetadata(chatId);
        const nonAdmins = (metadata.participants || []).filter(p => !p.admin).map(p => p.id);
        if (!nonAdmins.length)
            return { type: 'TXT', quoted: true, code: 'LIST_EMPTY', data: { command: (meta && meta.aliasUsed) || 'tagnotadmin' } };
        return { type: 'TXT', quoted: true, code: 'TAG_NONADMINS', mentions: nonAdmins,
            data: { userList: nonAdmins.map(j => '@' + j.split('@')[0]).join('\n') } };
    } catch (e) {
        console.error(e);
        return { type: 'TXT', quoted: true, code: 'ERROR_IN_COMMAND',
            data: { command: (meta && meta.aliasUsed) || 'tagnotadmin', error: e.message } };
    }
}
tagNotAdminCommand.manifest = { name: 'tagnotadmin', category:'admin', aliases: [], inputs: '.', scope: 'group', description: 'Tag non-admins' };

async function welcomeCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return handleCommand(sock, chatId, senderId, message, args, 'welcome', meta);
}
welcomeCommand.manifest = { name: 'welcome', category:'admin', aliases: [], inputs: 'F?', scope: 'group', description: 'Welcome messages' };

async function goodbyeCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return handleCommand(sock, chatId, senderId, message, args, 'goodbye', meta);
}
goodbyeCommand.manifest = { name: 'goodbye', category:'admin', aliases: [], inputs: 'F?', scope: 'group', description: 'Goodbye messages' };

module.exports = { warningsCommand, tagNotAdminCommand, welcomeCommand, goodbyeCommand, handleJoinEvent, handleLeaveEvent };
