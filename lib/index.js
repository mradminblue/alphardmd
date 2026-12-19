// lib/index.js - slim: 1 generic feature helper, not 5 copy-pastes
// Old API kept: setAntilink, getAntilink, etc. still work, they just call generic.
// New enforcer (antimedia) works with zero new functions: setFeature('antimedia', ...)

const fs = require('fs');
const path = require('path');
const configManager = require('./configManager');

function loadUserGroupData() {
    return configManager.getJson('data/userGroupData.json', { warnings: {}, sudo: [] });
}

function saveUserGroupData(data) {
    return configManager.setJson('data/userGroupData.json', data);
}

// ── Generic - replaces ALL set/get/remove copy-pastes ──
function setFeature(feature, groupId, value) {
    const data = loadUserGroupData();
    if (!data[feature]) data[feature] = {};
    data[feature][groupId] = value;
    return saveUserGroupData(data);
}
function getFeature(feature, groupId) {
    const data = loadUserGroupData();
    return data[feature]?.[groupId] || null;
}
function removeFeature(feature, groupId) {
    const data = loadUserGroupData();
    if (data[feature]?.[groupId]) delete data[feature][groupId];
    return saveUserGroupData(data);
}

// ── Backwards-compat wrappers - 1 line each, same API ──
async function setAntilink(g, type, action) { return setFeature('antilink', g, { enabled: type === 'on', action: action || 'delete' }); }
async function getAntilink(g, type) { const c = getFeature('antilink', g); return c && type === 'on' ? c : null; }
async function removeAntilink(g) { return removeFeature('antilink', g); }

async function setAntitag(g, type, action) { return setFeature('antitag', g, { enabled: type === 'on', action: action || 'delete' }); }
async function getAntitag(g, type) { const c = getFeature('antitag', g); return c && type === 'on' ? c : null; }
async function removeAntitag(g) { return removeFeature('antitag', g); }

async function setAntiBadword(g, type, action) { return setFeature('antibadword', g, { enabled: type === 'on', action: action || 'delete' }); }
async function getAntiBadword(g, type) { const c = getFeature('antibadword', g); return c && type === 'on' ? c : null; }
async function removeAntiBadword(g) { return removeFeature('antibadword', g); }

async function setChatbot(g, enabled) { return setFeature('chatbot', g, { enabled }); }
async function getChatbot(g) { return getFeature('chatbot', g); }
async function removeChatbot(g) { return removeFeature('chatbot', g); }

// ── Welcome / Goodbye - same generic, just different feature name ──
async function addWelcome(jid, enabled, message) { return setFeature('welcome', jid, { enabled, message: message || 'Welcome {user} to {group}', channelId: '120363401831624774@newsletter' }); }
async function delWelcome(jid) { return removeFeature('welcome', jid); }
async function isWelcomeOn(jid) { return !!getFeature('welcome', jid)?.enabled; }
async function getWelcome(jid) { return getFeature('welcome', jid)?.message || null; }

async function addGoodbye(jid, enabled, message) { return setFeature('goodbye', jid, { enabled, message: message || 'Goodbye {user}', channelId: '120363401831624774@newsletter' }); }
async function delGoodBye(jid) { return removeFeature('goodbye', jid); }
async function isGoodByeOn(jid) { return !!getFeature('goodbye', jid)?.enabled; }
async function getGoodbye(jid) { return getFeature('goodbye', jid)?.message || null; }

// ── Sudo - tiny, keep as is ──
async function isSudo(userId) { return !!loadUserGroupData().sudo?.includes(userId); }
async function addSudo(jid) { const d = loadUserGroupData(); d.sudo = d.sudo || []; if (!d.sudo.includes(jid)) d.sudo.push(jid); return saveUserGroupData(d); }
async function removeSudo(jid) { const d = loadUserGroupData(); d.sudo = (d.sudo || []).filter(x => x !== jid); return saveUserGroupData(d); }
async function getSudoList() { return loadUserGroupData().sudo || []; }

// NOTE: incrementWarningCount / resetWarningCount DELETED - enforcer owns warnings[group][user][violation] now, see lib/enforcer.js
// Old flat warnings would corrupt enforcer warnings.

module.exports = {
    loadUserGroupData, saveUserGroupData,
    setFeature, getFeature, removeFeature,
    setAntilink, getAntilink, removeAntilink,
    setAntitag, getAntitag, removeAntitag,
    incrementWarningCount: async () => 0, // stub - old callers don't crash, enforcer is source of truth
    resetWarningCount: async () => true,
    isSudo, addSudo, removeSudo, getSudoList,
    addWelcome, delWelcome, isWelcomeOn, getWelcome,
    addGoodbye, delGoodBye, isGoodByeOn, getGoodbye,
    setAntiBadword, getAntiBadword, removeAntiBadword,
    setChatbot, getChatbot, removeChatbot,
};
