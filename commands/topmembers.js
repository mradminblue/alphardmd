'use strict';
const fs = require('fs');
const path = require('path');
const configManager = require('../lib/configManager');

function loadMessageCounts() {
    return configManager.getJson('data/messageCount.json', {});
}
function incrementMessageCount(groupId, userId) {
    const counts = loadMessageCounts();
    counts[groupId] = counts[groupId] || {};
    counts[groupId][userId] = (counts[groupId][userId] || 0) + 1;
    configManager.setJson('data/messageCount.json', counts);
}
async function topMembersCommand(sock, chatId) {
    const sorted = Object.entries(loadMessageCounts()[chatId] || {})
        .sort(([, a], [, b]) => b - a).slice(0, 5);
    if (!sorted.length) return { type: 'TXT', code: 'NO_ACTIVITY', quoted: true };
    const list = sorted.map(([id, n], i) => `${i + 1}. @${id.split('@')[0]} - ${n} messages`).join('\n');
    return { type: 'TXT', code: 'TOP_MEMBERS', data: { list },
        mentions: sorted.map(([id]) => id), quoted: true };
}
topMembersCommand.manifest = { name: 'topmembers', category:'admin', aliases: [], inputs: '.', scope: 'group', description: 'Top 5 members by message count' };
module.exports = topMembersCommand;
module.exports.topMembers = topMembersCommand;
module.exports.incrementMessageCount = incrementMessageCount;
module.exports.default = topMembersCommand;
