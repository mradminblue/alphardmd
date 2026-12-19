const fs = require('fs');
const path = require('path');
const settings = require('../settings');
const { isSudo } = require('./index');

// SESSION_DIR = './session' in start file - creds.json is ALWAYS here
const tenant = require('./tenant');
const credsFile = () => {
    const t = tenant.current();
    return t && t.sessionDir ? path.join(t.sessionDir, 'creds.json')
                             : path.join(__dirname, '../session/creds.json');
};
const ownerCache = new Map(); // credsPath -> {num, mtime}

function readCredsOwner() {
    try {
        const file = credsFile();
        if (!fs.existsSync(file)) return null;
        const stat = fs.statSync(file);
        const hit = ownerCache.get(file);
        if (hit && hit.mtime === stat.mtimeMs) return hit.num;
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        const meId = raw?.me?.id || raw?.me?.jid || raw?.me?.lid || '';
        if (!meId) return null;
        const num = String(meId).split(':')[0].split('@')[0].replace(/[^0-9]/g, '');
        if (num && num.length >= 7) {
            ownerCache.set(file, { num, mtime: stat.mtimeMs });
            return num;
        }
    } catch {}
    return null;
}

function getOwnerNumber() {
    // 1. CREDS FIRST - logged-in account = owner
    const fromCreds = readCredsOwner();
    if (fromCreds) return fromCreds;
    // 2. Settings ONLY if not logged in yet / no creds file
    if (tenant.current() && !tenant.current().isMaster) return '';
    const fromSettings = String(settings?.ownerNumber || '').replace(/[^0-9]/g, '');
    if (fromSettings && fromSettings.length >= 7) return fromSettings;
    return '';
}

function getOwnerJid() {
    const num = getOwnerNumber();
    return num ? num + '@s.whatsapp.net' : '';
}

async function isOwnerOrSudo(senderId, sock = null, chatId = null) {
    if (!senderId) return false;
    const ownerNumber = getOwnerNumber();
    const ownerJid = ownerNumber ? ownerNumber + "@s.whatsapp.net" : '';
    const ownerNumberClean = String(ownerNumber || '').split(':')[0].split('@')[0];
    if (ownerJid && senderId === ownerJid) return true;
    const senderIdClean = String(senderId).split(':')[0].split('@')[0];
    const senderLidNumeric = String(senderId).includes('@lid') ? String(senderId).split('@')[0].split(':')[0] : '';
    if (ownerNumberClean && senderIdClean === ownerNumberClean) return true;
    if (sock && chatId && chatId.endsWith('@g.us') && String(senderId).includes('@lid')) {
        try {
            const botLid = sock.user?.lid || '';
            const botLidNumeric = botLid.includes(':') ? botLid.split(':')[0] : (botLid.includes('@') ? botLid.split('@')[0] : botLid);
            if (senderLidNumeric && botLidNumeric && senderLidNumeric === botLidNumeric) return true;
            const metadata = await sock.groupMetadata(chatId);
            const participants = metadata.participants || [];
            const participant = participants.find(p => {
                const pLid = p.lid || '';
                const pLidNumeric = pLid.includes(':') ? pLid.split(':')[0] : (pLid.includes('@') ? pLid.split('@')[0] : pLid);
                const pId = p.id || '';
                const pIdClean = pId.split(':')[0].split('@')[0];
                return (p.lid === senderId || p.id === senderId || pLidNumeric === senderLidNumeric || pIdClean === senderIdClean || pIdClean === ownerNumberClean);
            });
            if (participant) {
                const participantId = participant.id || '';
                const participantLid = participant.lid || '';
                const participantIdClean = participantId.split(':')[0].split('@')[0];
                const participantLidNumeric = participantLid.includes(':') ? participantLid.split(':')[0] : (participantLid.includes('@') ? participantLid.split('@')[0] : participantLid);
                if (participantId === ownerJid || participantIdClean === ownerNumberClean || participantLidNumeric === botLidNumeric) return true;
            }
        } catch (e) {
            console.error('❌ [isOwner] Error checking participant data:', e);
        }
    }
    try { return await isSudo(senderId); } catch (e) { console.error('❌ [isOwner] Error checking sudo:', e); return false; }
}

module.exports = isOwnerOrSudo;
module.exports.isOwnerOrSudo = isOwnerOrSudo;
module.exports.isOwner = isOwnerOrSudo;
module.exports.default = isOwnerOrSudo;
module.exports.getOwnerNumber = getOwnerNumber;
module.exports.getOwnerJid = getOwnerJid;
