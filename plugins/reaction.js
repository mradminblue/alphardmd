/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/reaction.js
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
const { spawn } = require('child_process');

const WAIFU_PICS = [
  'kiss','cry','blush','dance','kill','hug','kick','slap','happy',
  'bully','pat','wink','poke','cuddle','highfive','smile','wave',
  'bite','lick','bonk','yeet','glomp','stab','nom','tickle',
  'handhold','shoot','punch','stare','sleep',
];

const NEKOS_BEST = [
  'kiss','cry','blush','dance','hug','pat','wink','poke','cuddle',
  'highfive','smile','wave','bite','lick','bored','laugh','shy',
  'angry','confused','happy','sleep','tickle','punch','throw',
  'clap','shrug','stare','feed','scream','surprised','nervous',
  'kick','nom','boop',
];

const OTAKU_GIFS = [
  'kiss','cry','blush','dance','hug','pat','wink','poke','cuddle',
  'highfive','smile','wave','bite','lick','bonk','yeet','glomp',
  'slap','nom','tickle','handhold','shoot','punch','stare','sleep',
  'throw','spank','feed','facepalm','shrug','sip','clap','nervous',
  'scream','pout','bored','laugh','shy','confused','angry','excited',
  'fear','surprised','thinking','embarrassed','tired','sad','love',
  'peace','victory','point','comfort','boop',
];

async function fetchReactionUrl(reaction) {
  if (WAIFU_PICS.includes(reaction)) {
    try {
      const { data } = await axios.get(`https://api.waifu.pics/sfw/${reaction}`, { timeout: 8000 });
      if (data && data.url) return data.url;
    } catch (_) {}
  }
  if (NEKOS_BEST.includes(reaction)) {
    try {
      const { data } = await axios.get(`https://nekos.best/api/v2/${reaction}`, { timeout: 8000 });
      const url = data && data.results && data.results[0] && data.results[0].url;
      if (url) return url;
    } catch (_) {}
  }
  if (OTAKU_GIFS.includes(reaction)) {
    try {
      const { data } = await axios.get(`https://api.otakugifs.xyz/gif?reaction=${reaction}`, { timeout: 8000 });
      if (data && data.url) return data.url;
    } catch (_) {}
  }
  try {
    const { data } = await axios.get(`https://neko-love.xyz/api/v1/${reaction}`, { timeout: 8000 });
    if (data && data.url) return data.url;
  } catch (_) {}
  throw new Error('No working API found for: ' + reaction);
}

async function gifToMp4(url) {
  const { data } = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 });
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-v','error','-i','pipe:0',
      '-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v','libx264','-pix_fmt','yuv420p','-movflags','frag_keyframe+empty_moov',
      '-f','mp4','pipe:1']);
    const out = []; let err = '';
    ff.stdout.on('data', d => out.push(d));
    ff.stderr.on('data', d => err += d);
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve(Buffer.concat(out)) : reject(new Error('ffmpeg: ' + err.slice(-200))));
    ff.stdin.end(Buffer.from(data));
  });
}

async function sendReaction(sock, m, reply, reaction, caption) {
  try {
    await sock.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });
    const url = await fetchReactionUrl(reaction);
    const targetJid = (m.mentionedJid && m.mentionedJid[0]) ? m.mentionedJid[0] : (m.quoted && m.quoted.sender ? m.quoted.sender : null);
    const mentions = (caption && targetJid) ? [m.sender, targetJid] : [];
    const isGif = url.toLowerCase().indexOf('.gif') !== -1;

    if (isGif) {
      // GIFs: send as video with gifPlayback — Baileys animates these correctly
      const mp4 = await gifToMp4(url);
      await sock.sendMessage(m.chat, {
        video: mp4,
        gifPlayback: true,
        caption: caption || '',
        mentions: mentions
      }, { quoted: m });
    } else {
      // Static images: send as image with URL
      await sock.sendMessage(m.chat, {
        image: { url: url },
        caption: caption || '',
        mentions: mentions
      }, { quoted: m });
    }

    await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
  } catch (error) {
    console.error('[reaction:' + reaction + ']', error.message);
    await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
    reply('Could not load ' + reaction + ' reaction. Try again later.');
  }
}

const VERB = {
  kiss: 'kissed', hug: 'hugged', pat: 'patted', slap: 'slapped',
  kick: 'kicked', bite: 'bit', lick: 'licked', poke: 'poked',
  cuddle: 'cuddled', highfive: 'high-fived', bully: 'bullied',
  kill: 'killed', bonk: 'bonked', yeet: 'yeeted', glomp: 'glomped',
  stab: 'stabbed', nom: 'nommed', tickle: 'tickled', throw: 'threw',
  feed: 'fed', spank: 'spanked', handhold: 'held hands with',
  shoot: 'shot', punch: 'punched', stare: 'stared at',
  comfort: 'comforted', boop: 'booped', love: 'loves', point: 'pointed at'
};

function buildCaption(reaction, m, mentionedJid) {
  const sender = '@' + m.sender.split('@')[0];
  const targetJid = (mentionedJid && mentionedJid[0]) ? mentionedJid[0] : (m.quoted && m.quoted.sender ? m.quoted.sender : null);
  const target = targetJid ? '@' + targetJid.split('@')[0] : null;
  const verb = VERB[reaction] || reaction;
  if (target) return sender + ' ' + verb + ' ' + target + ' \uD83C\uDFAD';
  return '';
}

module.exports = [
  { command: ['kiss','cium','beso'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'kiss', buildCaption('kiss', m, mentionedJid)); } },
  { command: ['cry'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'cry', '\uD83D\uDE22 crying...'); } },
  { command: ['blush'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'blush', '\uD83D\uDE0A blushing...'); } },
  { command: ['dance'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'dance', '\uD83D\uDC83 dancing!'); } },
  { command: ['kill'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'kill', buildCaption('kill', m, mentionedJid)); } },
  { command: ['hug'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'hug', buildCaption('hug', m, mentionedJid)); } },
  { command: ['kick3'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'kick', buildCaption('kick', m, mentionedJid)); } },
  { command: ['slap'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'slap', buildCaption('slap', m, mentionedJid)); } },
  { command: ['happy'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'happy', '\uD83D\uDE04 yay!'); } },
  { command: ['bully'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'bully', buildCaption('bully', m, mentionedJid)); } },
  { command: ['pat','headpat'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'pat', buildCaption('pat', m, mentionedJid)); } },
  { command: ['wink'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'wink', '\uD83D\uDE09 wink~'); } },
  { command: ['poke'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'poke', buildCaption('poke', m, mentionedJid)); } },
  { command: ['cuddle'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'cuddle', buildCaption('cuddle', m, mentionedJid)); } },
  { command: ['highfive','hi5'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'highfive', buildCaption('highfive', m, mentionedJid)); } },
  { command: ['smile'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'smile', '\uD83D\uDE0A smiling~'); } },
  { command: ['wave'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'wave', '\uD83D\uDC4B waving!'); } },
  { command: ['bite'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'bite', buildCaption('bite', m, mentionedJid)); } },
  { command: ['lick'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'lick', buildCaption('lick', m, mentionedJid)); } },
  { command: ['bonk'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'bonk', buildCaption('bonk', m, mentionedJid)); } },
  { command: ['yeet'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'yeet', buildCaption('yeet', m, mentionedJid)); } },
  { command: ['glomp'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'glomp', buildCaption('glomp', m, mentionedJid)); } },
  { command: ['stab'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'stab', buildCaption('stab', m, mentionedJid)); } },
  { command: ['nom'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'nom', buildCaption('nom', m, mentionedJid)); } },
  { command: ['tickle'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'tickle', buildCaption('tickle', m, mentionedJid)); } },
  { command: ['throw'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'throw', buildCaption('throw', m, mentionedJid)); } },
  { command: ['facepalm'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'facepalm', '\uD83E\uDD26 facepalm...'); } },
  { command: ['feed'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'feed', buildCaption('feed', m, mentionedJid)); } },
  { command: ['spank'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'spank', buildCaption('spank', m, mentionedJid)); } },
  { command: ['handhold','holdhands'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'handhold', buildCaption('handhold', m, mentionedJid)); } },
  { command: ['shoot'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'shoot', buildCaption('shoot', m, mentionedJid)); } },
  { command: ['punch'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'punch', buildCaption('punch', m, mentionedJid)); } },
  { command: ['stare'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'stare', buildCaption('stare', m, mentionedJid)); } },
  { command: ['comfort'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'comfort', buildCaption('comfort', m, mentionedJid)); } },
  { command: ['boop','boopnose'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'boop', buildCaption('boop', m, mentionedJid)); } },
  { command: ['sleep'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'sleep', '\uD83D\uDE34 sleeping zzz...'); } },
  { command: ['shrug'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'shrug', '\uD83E\uDD37 shrugging...'); } },
  { command: ['sip'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'sip', '\u2615 sipping...'); } },
  { command: ['clap'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'clap', '\uD83D\uDC4F clapping!'); } },
  { command: ['nervous'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'nervous', '\uD83D\uDE30 nervous...'); } },
  { command: ['scream'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'scream', '\uD83D\uDE31 screaming!'); } },
  { command: ['pout'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'pout', '\uD83D\uDE24 pouting...'); } },
  { command: ['bored'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'bored', '\uD83D\uDE11 so bored...'); } },
  { command: ['laugh'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'laugh', '\uD83D\uDE02 laughing!'); } },
  { command: ['shy'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'shy', '\uD83D\uDE48 shy~'); } },
  { command: ['confused'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'confused', '\uD83D\uDE15 confused...'); } },
  { command: ['angry'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'angry', '\uD83D\uDE20 angry!'); } },
  { command: ['excited'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'excited', '\uD83E\uDD29 excited!'); } },
  { command: ['fear'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'fear', '\uD83D\uDE28 scared...'); } },
  { command: ['surprised'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'surprised', '\uD83D\uDE32 surprised!'); } },
  { command: ['thinking'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'thinking', '\uD83E\uDD14 thinking...'); } },
  { command: ['embarrassed'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'embarrassed', '\uD83D\uDE33 embarrassed...'); } },
  { command: ['tired'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'tired', '\uD83D\uDE29 so tired...'); } },
  { command: ['sad'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'sad', '\uD83D\uDE14 sad...'); } },
  { command: ['love'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'love', buildCaption('love', m, mentionedJid)); } },
  { command: ['peace'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'peace', '\u270C\uFE0F peace!'); } },
  { command: ['victory','victorysign'], operate: async ({ sock, m, reply }) => { await sendReaction(sock, m, reply, 'victory', '\uD83C\uDFC6 victory!'); } },
  { command: ['point'], operate: async ({ sock, m, reply, mentionedJid }) => { await sendReaction(sock, m, reply, 'point', buildCaption('point', m, mentionedJid)); } }
];