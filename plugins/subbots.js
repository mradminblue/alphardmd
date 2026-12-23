/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/subbots.js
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
const mgr = require('../start/lib/subbotManager');

const fmtUp = (t) => {
    if (!t) return '-';
    const s = Math.floor((Date.now() - t) / 1000);
    return `${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m ${s%60}s`;
};
const masterOnly = (sock, reply) => {
    if (sock.__isMaster === true) return false;
    reply('❌ This command works on the master bot only.');
    return true;
};

function parseCreds(input) {
    let b64 = null;
    const m = input.match(/VANGUARD-MD;;;([A-Za-z0-9+/=]+)/);
    if (m) b64 = m[1];
    else if (/^[A-Za-z0-9+/=]{100,}$/.test(input.trim())) b64 = input.trim();
    if (!b64) return null;
    const buf = Buffer.from(b64, 'base64');
    const creds = JSON.parse(buf.toString('utf8'));
    const number = mgr.clean(creds.me?.id?.split(':')[0] || creds.me?.id);
    if (!number) throw new Error('creds has no me.id');
    return { number, buf };
}

module.exports = [
{
    command: ['multisession'],
    operate: async ({ sock, reply, text, isBotOwner, prefix }) => {
        if (masterOnly(sock, reply)) return;
        if (!isBotOwner) return reply(global.mess.owner);
        const arg = (text || '').trim().toLowerCase();
        if (!arg) return reply(`🔀 *Multisession:* ${mgr.getMode().toUpperCase()}\nUse ${prefix}multisession public|private`);
        if (!['public', 'private'].includes(arg)) return reply(`Use ${prefix}multisession public|private`);
        mgr.setMode(arg);
        reply(`✅ Multisession set to *${arg.toUpperCase()}*${arg === 'public' ? '\nAnyone can now pair via connect (master mode still applies).' : '\nOnly owner/sudo can connect subbots.'}`);
    }
},
{
    command: ['connect'],
    operate: async ({ sock, m, reply, text, Access, isBotOwner, senderNumber, prefix }) => {
        if (masterOnly(sock, reply)) return;
        if (mgr.getMode() === 'private' && !Access)
            return reply('🔒 Multisession is private. Only owner/sudo can connect.');
        const quotedText = m.quoted?.text || m.quoted?.msg?.conversation || m.quoted?.msg?.extendedTextMessage?.text || '';
        const input = (text || '').trim() || quotedText.trim();
        if (!input) return reply(`Usage:
${prefix}connect <number> — pairing code
${prefix}connect <session ID> — or quote a session ID`);

        let creds = null, number;
        try {
            creds = parseCreds(input);
            number = creds ? creds.number : mgr.clean(input);
        } catch (e) { return reply(`❌ Invalid session ID: ${e.message}`); }
        if (!creds && (number.length < 10 || number.length > 15))
            return reply('❌ Invalid number or session ID.');

        // Anti-flood: one subbot per person (owner exempt)
        if (mgr.active.has(number))
            return reply(`⚠️ *${number}* is already active.
Logout first to pair afresh: ${prefix}delbot ${number}${isBotOwner ? ` or ${prefix}disconnect ${number}` : ''}`);
        const mine = mgr.findByPairedBy(senderNumber);
        if (mine && mine !== number && !isBotOwner)
            return reply(`🚫 You already have a bot: *${mine}* (${mgr.active.has(mine) ? 'active' : 'registered'}).
One bot per person. Logout/delete it first: ${prefix}delbot ${mine}`);

        let notified = false;
        const onOpen = () => { if (!notified) { notified = true; reply('✅ Subbot connected! Default mode: private.'); } };
        const onTimeout = () => reply(`⌛ Pairing for ${number} expired (3 min), session wiped. Try ${prefix}connect again.`);

        try {
            if (creds) {
                await reply(`⏳ Connecting ${number}...`);
                await mgr.spawn(number, { credsBuffer: creds.buf, pairedBy: senderNumber, onOpen, onTimeout, pairingTimeout: true });
            } else {
                await reply(`⏳ Requesting pairing code for ${number}...`);
                await mgr.spawn(number, {
                    phone: number, pairedBy: senderNumber, onOpen, onTimeout, pairingTimeout: true,
                    onPairingCode: (code) => reply(`🔑 *Pairing code:* ${code}
WhatsApp → Linked Devices → Link with phone number instead.
Expires soon, enter it now.`),
                    onPairingError: (e) => reply(`❌ Pairing failed: ${e.message}`)
                });
            }
        } catch (e) { reply(`❌ ${e.message}`); }
    }
},
{
    command: ['disconnect'],
    operate: async ({ sock, reply, text, isBotOwner, prefix }) => {
        if (masterOnly(sock, reply)) return;
        if (!isBotOwner) return reply(global.mess.owner);
        const number = mgr.clean(text);
        if (!number) return reply(`Usage: ${prefix}disconnect <number>`);
        if (!mgr.load().bots[number] && !mgr.active.has(number)) return reply(`❌ ${number} is not a subbot.`);
        await mgr.stop(number, { logout: true });
        reply(`🔌 ${number} logged out and session deleted.`);
    }
},
{
    command: ['listbots', 'bots'],
    operate: async ({ sock, reply, isBotOwner, db, getServerUptime }) => {
        if (masterOnly(sock, reply)) return;
        if (!isBotOwner) return reply(global.mess.owner);
        const reg = mgr.load();
        const nums = Object.keys(reg.bots);
        if (!nums.length) return reply('🤖 No subbots registered.');
        let out = `┏▣ ◈ *SUBBOTS (${nums.length})* ◈\n┃ Multisession: ${mgr.getMode().toUpperCase()} | Server: ${getServerUptime()}\n┃`;
        for (const n of nums) {
            const e = mgr.active.get(n);
            const mode = await db.get(n + '@s.whatsapp.net', 'mode', 'private');
            out += `\n🔸 *${n}*\n┃ Status: ${e ? e.status : 'offline'} | Mode: ${mode}\n┃ Uptime: ${fmtUp(e?.openedAt)} | Paired by: ${reg.bots[n].pairedBy || '-'}\n┃ Since: ${new Date(reg.bots[n].createdAt).toLocaleDateString()}`;
        }
        reply(out + `\n┗▣`);
    }
},
{
    command: ['mybot'],
    operate: async ({ sock, reply, db, botNumber, prefix, getServerUptime, getHostPlatform }) => {
        if (sock.__isMaster === true) return reply('👑 This is the master bot. mybot is for subbots.');
        const number = mgr.clean(botNumber);
        const e = mgr.active.get(number);
        const mode = await db.get(botNumber, 'mode', 'private');
        const pfx = await db.get(botNumber, 'prefix', prefix);
        const master = global.sockInstance?.user?.id?.split(':')[0] || '-';
        reply(`┏▣ ◈ *MY BOT* ◈\n┃\n🔸 *Number* : ${number}\n🔸 *Status* : ${e?.status || 'open'}\n🔸 *Mode* : ${mode}\n🔸 *Prefix* : ${pfx}\n🔸 *Uptime* : ${fmtUp(e?.openedAt)}\n┃\n🔹 *Master* : ${master}\n🔹 *Server Uptime* : ${getServerUptime()}\n🔹 *Platform* : ${getHostPlatform()}\n┃\n┗▣`);
    }
},
{
    command: ['delbot'],
    operate: async ({ sock, reply, text, isBotOwner, senderNumber }) => {
        if (masterOnly(sock, reply)) return;
        const number = mgr.clean(text) || mgr.clean(senderNumber);
        if (number !== mgr.clean(senderNumber) && !isBotOwner) return reply(global.mess.owner);
        if (!mgr.load().bots[number] && !mgr.active.has(number)) return reply(`❌ ${number} is not a subbot.`);
        await mgr.stop(number, { logout: false });
        reply(`🗑️ ${number} data deleted (not logged out from WhatsApp).`);
    }
},
{
    command: ['delbotall'],
    operate: async ({ sock, reply, isBotOwner }) => {
        if (masterOnly(sock, reply)) return;
        if (!isBotOwner) return reply(global.mess.owner);
        const nums = Object.keys(mgr.load().bots);
        if (!nums.length) return reply('🤖 No subbots to delete.');
        for (const n of nums) await mgr.stop(n, { logout: false });
        reply(`🗑️ Deleted ${nums.length} subbot(s), none logged out.`);
    }
}
];
