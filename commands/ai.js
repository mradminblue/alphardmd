'use strict';

const axios = require('axios');

const { buildUsage } = require('../lib/dispatcher');

// ── Pool ─────────────────────────────────────────────────
// One command, pool used by all.
// All aliases are just entry points to the same pool.
// New aliases (deepseek, metaai, chatgpt, claude...) just get
// declared in aliases file - no code change here.
// Pool is tried in fixed order until one answers.
//

const POOL = [
    (q) => `https://zellapi.autos/ai/chatbot?text=${encodeURIComponent(q)}`,
    (q) => `https://vapis.my.id/api/gemini?q=${encodeURIComponent(q)}`,
    (q) => `https://api.siputzx.my.id/api/ai/gemini-pro?content=${encodeURIComponent(q)}`,
    (q) => `https://api.ryzendesu.vip/api/ai/gemini?text=${encodeURIComponent(q)}`,
    (q) => `https://api.giftedtech.my.id/api/ai/geminiai?apikey=gifted&q=${encodeURIComponent(q)}`,
    (q) => `https://api.giftedtech.my.id/api/ai/geminiaipro?apikey=gifted&q=${encodeURIComponent(q)}`
];

function pickAnswer(data) {
    if (!data || typeof data !== 'object') return null;
    const answer = data.message || data.data || data.answer || data.result;
    if (typeof answer === 'string' && answer.trim()) return answer;
    if (answer) return String(answer);
    return null;
}

// ── Command ──────────────────────────────────────────




async function aiCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {

    const query = args.free;

    for (const build of POOL) {

        try {

            const res = await axios.get(build(query), {
                timeout: 30000,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });

            const answer = pickAnswer(res.data);

            if (answer) {
                return {
                    type: 'TXT',
                    text: answer,
                    quoted: true
                };
            }

        } catch {
            continue;
        }
    }

    return {
        type: 'ERR',
        code: 'ERROR_IN_COMMAND',
        data: { error: 'AI_APIS_FAILED' },
        quoted: true
    };
}

aiCommand.manifest = {
    name: 'ai', category:'general',
    aliases: [],
    inputs: 'F',
    description: 'Ask AI',
    captions: {
        USAGE: '{usage}'
    }
};

module.exports = aiCommand;
module.exports.aiCommand = aiCommand;
module.exports.default = aiCommand;