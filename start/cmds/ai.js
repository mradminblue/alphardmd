/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/cmds/ai.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const axios = require("axios");

const BASE_URL = "https://api.siputzx.my.id/api/ai/gptoss120b?prompt=";

// Helper: extract answer from API response
function extractAnswer(data) {
    if (data?.data?.response) return data.data.response;
    if (typeof data?.data === 'string') return data.data;
    if (typeof data === 'string') { const t=data.trim(); if (t.startsWith('{')) { try { const j=JSON.parse(t); if (j.success===false) return null; return extractAnswer(j); } catch {} } return t || null; }
    // Primary format: { success: true, message: { content: "..." } }
    if (data?.success && data?.message?.content) return data.message.content;
    // Fallback formats
    if (typeof data?.message === 'string') return data.message;
    if (data?.response) return data.response;
    if (data?.result) return data.result;
    if (data?.data) return data.data;
    return null;
}

async function aiRequest(model, query) {
    const url = `${({deepseek:'https://api.siputzx.my.id/api/ai/deepseekr1?prompt=',qwen:'https://api.siputzx.my.id/api/ai/qwq32b?prompt=',metaai:'https://api.siputzx.my.id/api/ai/metaai?query=',llama:'https://api.siputzx.my.id/api/ai/metaai?query=',glm:'https://api.siputzx.my.id/api/ai/glm47flash?prompt='}[String(model).toLowerCase()]||BASE_URL)}${encodeURIComponent(query)}&message=${encodeURIComponent(query)}&system=${encodeURIComponent('You are ' + model + ' AI, a helpful assistant. Answer clearly.')}`;
    let lastErr;
    for (let i = 0; i < 3; i++) {
        try {
            const response = await axios.get(url, { timeout: 30000 });
            const answer = extractAnswer(response.data);
            if (answer && !answer.includes('Free limit reached')) return answer;
            lastErr = new Error('Bad/empty AI response: ' + String(response.data).slice(0, 120));
        } catch (e) { lastErr = e; }
        console.log('AI retry', i + 1, lastErr.message);
        await new Promise(res => setTimeout(res, 8000));
    }
    throw lastErr;
}

async function veniceAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🤖 *Venice AI*\n\nPlease ask me something!\n\nExample: .venice What is quantum computing?"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('venice', query);
        await sock.sendMessage(chatId, {
            text: `🤖 *Venice AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Venice AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Venice AI failed. Please try again." }, { quoted: message });
    }
}

async function mistralAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🦅 *Mistral AI*\n\nPlease ask me something!\n\nExample: .mistral Explain machine learning"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('mistral', query);
        await sock.sendMessage(chatId, {
            text: `🦅 *Mistral AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Mistral AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Mistral AI failed. Please try again." }, { quoted: message });
    }
}

async function perplexityAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🔍 *Perplexity AI*\n\nPlease ask me something!\n\nExample: .perplexity How does photosynthesis work?"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('perplexity', query);
        await sock.sendMessage(chatId, {
            text: `🔍 *Perplexity AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Perplexity AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Perplexity AI failed. Please try again." }, { quoted: message });
    }
}

async function bardAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🎭 *Google Bard AI*\n\nPlease ask me something!\n\nExample: .bard Explain blockchain technology"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('gemini', query); // Bard → Gemini
        await sock.sendMessage(chatId, {
            text: `🎭 *Google Bard AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Bard AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Bard AI failed. Please try again." }, { quoted: message });
    }
}

async function gpt4NanoAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🧠 *GPT-4 Nano AI*\n\nPlease ask me something!\n\nExample: .gpt4nano Solve this math problem: 2x + 5 = 15"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('gpt-4o-mini', query);
        await sock.sendMessage(chatId, {
            text: `🧠 *GPT-4 Nano AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('GPT-4 Nano Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ GPT-4 Nano failed. Please try again." }, { quoted: message });
    }
}

async function aiCommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🤖 *Alphard AI*\n\nPlease ask me something!\n\nExample: .alphardai Hello, how are you?"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('deepseek', query);
        await sock.sendMessage(chatId, {
            text: `🤖 *Alphard AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Alphard AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Alphard AI failed. Please try again." }, { quoted: message });
    }
}

async function claudeAICommand(sock, chatId, query, message) {
    try {
        if (!query) return await sock.sendMessage(chatId, {
            text: "🤖 *Claude AI*\n\nPlease ask me something!\n\nExample: .claude Explain object-oriented programming"
        }, { quoted: message });

        await sock.sendMessage(chatId, { react: { text: '🤔', key: message.key } });
        const answer = await aiRequest('claude', query);
        await sock.sendMessage(chatId, {
            text: `🤖 *Claude AI*\n\n${answer}`
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });

    } catch (error) {
        console.error('Claude AI Error:', error.message);
        await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } });
        await sock.sendMessage(chatId, { text: "❌ Claude AI failed. Please try again." }, { quoted: message });
    }
}

module.exports = {
    veniceAICommand,
    mistralAICommand,
    perplexityAICommand,
    bardAICommand,
    gpt4NanoAICommand,
    aiCommand,
    claudeAICommand
};
