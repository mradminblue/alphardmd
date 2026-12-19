'use strict';
const LINES = { compliment: [
    "You're amazing just the way you are!",
    "You have a great sense of humor!",
    "You're incredibly thoughtful and kind.",
    "You are more powerful than you know.",
    "You light up the room!",
    "You're a true friend.",
    "You inspire me!",
    "Your creativity knows no bounds!",
    "You have a heart of gold.",
    "You make a difference in the world.",
    "Your positivity is contagious!",
    "You have an incredible work ethic.",
    "You bring out the best in people.",
    "Your smile brightens everyone's day.",
    "You're so talented in everything you do.",
    "Your kindness makes the world a better place.",
    "You have a unique and wonderful perspective.",
    "Your enthusiasm is truly inspiring!",
    "You are capable of achieving great things.",
    "You always know how to make someone feel special.",
    "Your confidence is admirable.",
    "You have a beautiful soul.",
    "Your generosity knows no limits.",
    "You have a great eye for detail.",
    "Your passion is truly motivating!",
    "You are an amazing listener.",
    "You're stronger than you think!",
    "Your laughter is infectious.",
    "You have a natural gift for making others feel valued.",
    "You make the world a better place just by being in it."
], insult: [
    "You're like a cloud. When you disappear, it's a beautiful day!",
    "You bring everyone so much joy when you leave the room!",
    "I'd agree with you, but then we'd both be wrong.",
    "You're not stupid; you just have bad luck thinking.",
    "Your secrets are always safe with me. I never even listen to them.",
    "You're proof that even evolution takes a break sometimes.",
    "You have something on your chin... no, the third one down.",
    "You're like a software update. Whenever I see you, I think, 'Do I really need this right now?'",
    "You bring everyone happiness... you know, when you leave.",
    "You're like a penny—two-faced and not worth much.",
    "You have something on your mind... oh wait, never mind.",
    "You're the reason they put directions on shampoo bottles.",
    "You're like a cloud. Always floating around with no real purpose.",
    "Your jokes are like expired milk—sour and hard to digest.",
    "You're like a candle in the wind... useless when things get tough.",
    "You have something unique—your ability to annoy everyone equally.",
    "You're like a Wi-Fi signal—always weak when needed most.",
    "You're proof that not everyone needs a filter to be unappealing.",
    "Your energy is like a black hole—it just sucks the life out of the room.",
    "You have the perfect face for radio.",
    "You're like a traffic jam—nobody wants you, but here you are.",
    "You're like a broken pencil—pointless.",
    "Your ideas are so original, I'm sure I've heard them all before.",
    "You're living proof that even mistakes can be productive.",
    "You're not lazy; you're just highly motivated to do nothing.",
    "Your brain's running Windows 95—slow and outdated.",
    "You're like a speed bump—nobody likes you, but everyone has to deal with you.",
    "You're like a cloud of mosquitoes—just irritating.",
    "You bring people together... to talk about how annoying you are."
] };
const TRAITS = ["Intelligent","Creative","Determined","Ambitious","Caring","Charismatic","Confident","Empathetic","Energetic","Friendly","Generous","Honest","Humorous","Imaginative","Independent","Intuitive","Kind","Logical","Loyal","Optimistic","Passionate","Patient","Persistent","Reliable","Resourceful","Sincere","Thoughtful","Understanding","Versatile","Wise"];
const pick = a => a[Math.floor(Math.random() * a.length)];

function makeTargetLineCommand(name) {
    async function command(sock, chatId, senderId, message, args) {
        return { type:'TXT', quoted:true, code:'TARGET_LINE',
            data:{ user:args.user, line:pick(LINES[name]) } };
    }
    command.manifest = { name, category:'fun', aliases:[], inputs:'@', description:'Random ' + name + ' for a user' };
    return command;
}

async function characterCommand(sock, chatId, senderId, message, args) {
    let profilePic;
    try { profilePic = await sock.profilePictureUrl(args.user, 'image'); }
    catch { profilePic = 'https://i.imgur.com/2wzGhpF.jpeg'; }
    const count = Math.floor(Math.random() * 3) + 3;
    const traits = [...TRAITS].sort(() => Math.random() - 0.5).slice(0, count)
        .map(t => t + ': ' + (Math.floor(Math.random() * 41) + 60) + '%').join('\n');
    return { type:'IMG', url:profilePic, quoted:true, code:'CHARACTER_CAPTION',
        data:{ user:args.user, traits, rating:Math.floor(Math.random() * 21) + 80 } };
}
characterCommand.manifest = { name:'character', category:'fun', aliases:[], inputs:'@', description:'Character analysis' };

module.exports = { makeTargetLineCommand, characterCommand };

const fetch = require('node-fetch');
const DEFAULT_AVATAR = 'https://telegra.ph/file/24fa902ead26340f3df2c.png';

async function avatarCard(sock, who, apiUrl) {
    let avatarUrl;
    try { avatarUrl = await sock.profilePictureUrl(who, 'image'); }
    catch { avatarUrl = DEFAULT_AVATAR; }
    const res = await fetch(apiUrl(avatarUrl));
    if (!res.ok) throw new Error('API responded with status: ' + res.status);
    return res.buffer();
}

async function simpCommand(sock, chatId, senderId, message, args) {
    const who = args.user || senderId;
    try {
        const buffer = await avatarCard(sock, who, a =>
            `https://some-random-api.com/canvas/misc/simpcard?avatar=${encodeURIComponent(a)}`);
        return { type:'IMG', buffer, quoted:true, code:'SIMP_CAPTION' };
    } catch (err) {
        console.error('[simp] failed:', err?.message || err);
        return { type:'ERR', code:'FUN_TEXT_FAILED', data:{ thing:'THING_SIMP_CARD' }, quoted:true };
    }
}
simpCommand.manifest = { name:'simp', category:'fun', aliases:[], inputs:'@?', description:'Simp card' };

async function stupidCommand(sock, chatId, senderId, message, args) {
    const who = args.user || senderId;
    try {
        const text = args.open || 'im stupid';
        const buffer = await avatarCard(sock, who, a =>
            `https://some-random-api.com/canvas/misc/its-so-stupid?avatar=${encodeURIComponent(a)}&dog=${encodeURIComponent(text)}`);
        return { type:'IMG', buffer, quoted:true, code:'STUPID_CAPTION', data:{ user:who } };
    } catch (err) {
        console.error('[stupid] failed:', err?.message || err);
        return { type:'ERR', code:'FUN_TEXT_FAILED', data:{ thing:'THING_STUPID_CARD' }, quoted:true };
    }
}
stupidCommand.manifest = { name:'stupid', category:'fun', aliases:[], inputs:'@? O?', description:'Stupid card' };

const EIGHTBALL = ["Yes, definitely!","No way!","Ask again later.","It is certain.","Very doubtful.","Without a doubt.","My reply is no.","Signs point to yes."];
async function eightballCommand() {
    return { type:'TXT', quoted:true, code:'EIGHTBALL', data:{ answer:pick(EIGHTBALL) } };
}
eightballCommand.manifest = { name:'eightball', category:'fun', aliases:[], inputs:'F', description:'Magic 8-ball' };

async function shipCommand(sock, chatId) {
    try {
        const ps = (await sock.groupMetadata(chatId)).participants.map(v => v.id);
        if (ps.length < 2) throw new Error('not enough participants');
        const first = pick(ps);
        let second;
        do { second = pick(ps); } while (second === first);
        return { type:'TXT', quoted:true, code:'SHIP', data:{ first, second } };
    } catch (err) {
        console.error('[ship] failed:', err?.message || err);
        return { type:'ERR', code:'ERROR_IN_COMMAND',
            data:{ command:'ship', error:'SHIP_FAILED' }, quoted:true };
    }
}
shipCommand.manifest = { name:'ship', category:'fun', aliases:[], inputs:'.', description:'Ship two random members' };

module.exports.simpCommand = simpCommand;
module.exports.stupidCommand = stupidCommand;
module.exports.eightballCommand = eightballCommand;
module.exports.shipCommand = shipCommand;
