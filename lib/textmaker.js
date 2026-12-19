'use strict';
const mumaker = require('mumaker');

const STYLES = {
    metallic: "https://en.ephoto360.com/impressive-decorative-3d-metal-text-effect-798.html",
    ice: "https://en.ephoto360.com/ice-text-effect-online-101.html",
    snow: "https://en.ephoto360.com/create-a-snow-3d-text-effect-free-online-621.html",
    impressive: "https://en.ephoto360.com/create-3d-colorful-paint-text-effect-online-801.html",
    matrix: "https://en.ephoto360.com/matrix-text-effect-154.html",
    light: "https://en.ephoto360.com/light-text-effect-futuristic-technology-style-648.html",
    neon: "https://en.ephoto360.com/create-colorful-neon-light-text-effects-online-797.html",
    devil: "https://en.ephoto360.com/neon-devil-wings-text-effect-online-683.html",
    purple: "https://en.ephoto360.com/purple-text-effect-online-100.html",
    thunder: "https://en.ephoto360.com/thunder-text-effect-online-97.html",
    leaves: "https://en.ephoto360.com/green-brush-text-effect-typography-maker-online-153.html",
    1917: "https://en.ephoto360.com/1917-style-text-effect-523.html",
    arena: "https://en.ephoto360.com/create-cover-arena-of-valor-by-mastering-360.html",
    hacker: "https://en.ephoto360.com/create-anonymous-hacker-avatars-cyan-neon-677.html",
    sand: "https://en.ephoto360.com/write-names-and-messages-on-the-sand-online-582.html",
    blackpink: "https://en.ephoto360.com/create-a-blackpink-style-logo-with-members-signatures-810.html",
    glitch: "https://en.ephoto360.com/create-digital-glitch-text-effects-online-767.html",
    fire: "https://en.ephoto360.com/flame-lettering-effect-372.html"
};

function makeTextmakerCommand(name) {
    const url = STYLES[name];
    if (!url) throw new Error('Unknown textmaker style: ' + name);
    async function command(sock, chatId, senderId, message, args, mentionedJids, meta) {
        try {
            const result = await mumaker.ephoto(url, args.free);
            if (!result?.image) throw new Error('No image URL received from the API');
            return { type:'IMG', url:result.image, quoted:true,
                code:'TEXTMAKER_CAPTION', data:{ text:args.free } };
        } catch (err) {
            console.error(`[${name}] failed:`, err?.message || err);
            return { type:'ERR', code:'ERROR_IN_COMMAND',
                data:{ command:name, error:err?.message || 'failed to generate image' }, quoted:true };
        }
    }
    command.manifest = { name:String(name), category:'textmaker', aliases:[], inputs:'F', description:'Textmaker: ' + name };
    return command;
}

async function textmakerCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return { type:'TXT', quoted:true, code:'TEXTMAKER_LIST',
        data:{ list:Object.keys(STYLES).map(name => ({ name, prefix:(meta && meta.prefixUsed) || '' })) } };
}
textmakerCommand.manifest = { name:'textmaker', category:'textmaker', aliases:[], inputs:'.', description:'Textmaker styles' };

module.exports = { makeTextmakerCommand, textmakerCommand, STYLES };
