'use strict';
const { MESSAGES } = require('./strings');
const BASE = (process.env.PAIR_SITE_URL || 'https://vanguardmdpair.onrender.com').replace(/\/$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function pollCode(sessionId) {
    for (let i = 0; i < 30; i++) {
        const res = await fetch(BASE + '/getcode/' + sessionId);
        if (res.status === 200) {
            const d = await res.json();
            if (d.code) return d.code;
            if (d.status === 'already_paired') throw new Error('already paired');
        } else if (res.status !== 202) throw new Error('pairing session lost');
        await sleep(2000);
    }
    throw new Error('timed out waiting for pairing code');
}

async function deliverCreds(sock, sessionId, userJid) {
    for (let i = 0; i < 80; i++) {
        await sleep(3000);
        try {
            const res = await fetch(BASE + '/getcreds/' + sessionId);
            if (res.status === 200) {
                const d = await res.json();
                if (d.success && d.creds) {
                    await sock.sendMessage(userJid, {
                        document: Buffer.from(d.creds, 'base64'),
                        mimetype: 'application/json', fileName: 'creds.json',
                        caption: MESSAGES.PLAY_DOC_CAPTION.replace('{title}', 'creds.json'),
                    });
                    return;
                }
            } else if (res.status !== 202) return;
        } catch (e) { console.error('[pair2] creds poll:', e && e.message || e); }
    }
}

function makePairCommand(mode) { // 'md' | 'max'
    const name = mode === 'max' ? 'pair2' : 'pair';
    async function command(sock, chatId, senderId, message, args) {
        const userJid = args.user || args.target;
        const phone = String(userJid || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
        try {
            const check = await sock.onWhatsApp(phone + '@s.whatsapp.net');
            if (!check || !check[0] || !check[0].exists)
                return { type:'ERR', code:'PAIR_NOT_REGISTERED', quoted:true };
            const res = await fetch(BASE + (mode === 'max' ? '/generate-max' : '/generate'), {
                method:'POST', headers:{ 'Content-Type':'application/json' },
                body: JSON.stringify({ phone }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.sessionId) throw new Error(d.error || ('pairing site HTTP ' + res.status));
            const code = await pollCode(d.sessionId);
            if (mode === 'max') deliverCreds(sock, d.sessionId, phone + '@s.whatsapp.net');
            return { type:'TXT', quoted:true, code:'PAIR_CODE',
                data:{ code, user: phone, what: mode === 'max' ? 'creds.json' : 'Session ID' }, mentions:[phone + '@s.whatsapp.net'] };
        } catch (err) {
            console.error('[' + name + '] failed:', err && err.message || err);
            return { type:'ERR', code:'ERROR_IN_COMMAND', quoted:true,
                data:{ error:(err && err.message) || 'pairing failed' } };
        }
    }
    command.manifest = { name, category:'general', aliases:[], inputs:'@|PN',
        description: mode === 'max' ? 'Pair and receive creds.json in DM' : 'Pair and receive Session ID in DM' };
    return command;
}
module.exports = { makePairCommand };
