'use strict';

// ── Command ──────────────────────────────────────────────
//
// .translate French How are you
// reply + .translate French
//
// Dispatcher owns: O QX?
// API owns: is there a new language?
//

async function translateCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    // args.open = "French How are you" OR "French"
    // args.quoted = "How are you" (already text/caption, from dispatcher via QX) OR undefined
    const userInput = args.quoted ? `${args.open} ${args.quoted}` : args.open;

    const base = global.APIs.wolvarex;
    const key = global.APIKeys[base];

    const prompt = `You are a translator API , intelligenty translate Languages or reply "NO NEW LANGUAGE DETECTED" User input " ${userInput}`;
    const url = `${base}/api/ai/gpt?q=${encodeURIComponent(prompt)}&key=${encodeURIComponent(key)}`;

    const r = await fetch(url);
    const data = await r.json();
    const result = (data?.result || '').trim();

    if (result === 'NO NEW LANGUAGE DETECTED') {
        return {
            type: 'SEQ',
            items: [
                { type: 'TXT', caption: 'NO_NEW_LANGUAGE', quoted: true },
                { type: 'USAGE', quoted: true }
            ]
        };
    }

    return { type: 'TXT', text: result, quoted: true };
}

translateCommand.manifest = {
    name: 'translate', category:'general',
    aliases: ['trt'],
    inputs: 'O QX?',
    description: 'Translate with AI',
    captions: { USAGE: '{usage}' }
};

module.exports = translateCommand;
module.exports.translateCommand = translateCommand;
module.exports.handleTranslateCommand = translateCommand;
module.exports.default = translateCommand;