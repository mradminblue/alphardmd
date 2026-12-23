/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/ai.js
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
const {
veniceAICommand,
mistralAICommand,
perplexityAICommand,
bardAICommand,
gpt4NanoAICommand,
aiCommand,
claudeAICommand
} = require('../start/cmds/ai');

// Helper: extract text from API response
// Correct format: { success: true, message: { content: "..." } }
function extractAnswer(data) {
    if (data?.data?.response) return data.data.response;
    if (typeof data?.data === 'string') return data.data;
    if (typeof data === 'string') { const t=data.trim(); if (t.startsWith('{')) { try { const j=JSON.parse(t); if (j.success===false) return null; return extractAnswer(j); } catch {} } return t || null; }
    if (data?.success && data?.message?.content) return data.message.content;
    if (typeof data?.message === 'string') return data.message;
    if (data?.response) return data.response;
    if (data?.result) return data.result;
    return null;
}

async function aiFetch(url) {
    let body = '';
    for (let i = 0; i < 3; i++) {
        try {
            const r = await fetch(url);
            body = await r.text();
            const bad = body.includes('Free limit reached') || body.trim().startsWith('{"success":false') || body.includes('"status":false') || body.includes('"status": false');
            if (!bad && body.trim()) break;
            console.log('AI retry', i + 1, body.slice(0, 120));
        } catch (e) { console.log('AI retry', i + 1, e.message); }
        await new Promise(res => setTimeout(res, 8000));
    }
    return { text: async () => body, json: async () => JSON.parse(body) };
}

module.exports = [
    {
        command: ['generate', 'genimage', 'aiimage'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply(global.mess?.notext || '*Please provide text to generate image*');
            
            const apiUrl = `https://api.gurusensei.workers.dev/dream?prompt=${encodeURIComponent(text)}`;
            try {
                await sock.sendMessage(m.chat, { image: { url: apiUrl } }, { quoted: m });
            } catch (error) {
                console.error('Error generating image:', error);
                reply(global.mess?.error || '*Failed to generate image*');
            }
        }
    },

    // Copilot/Deepseek/AI (General AI)
    {
        command: ['copilot', 'deepseek', 'ai'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('*Please provide a question*.\nExample: .ai tell me a joke');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+generate+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🤖 *AI Response*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('❌ Error: AI service down');
            }
        }
    },

    // GPT
    {
        command: ['gpt'],
        operate: async ({ sock, m, reply, text }) => {
            if (!text) return reply(global.mess?.notext || '*Please provide text*');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(text)}&system=You+are+gpt+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🤖 *GPT Response*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('Error fetching response from GPT API:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply(global.mess?.error || '*Failed to get response*');
            }
        }
    },

    // GPT2/ChatGPT
    {
        command: ['gpt2', 'chatgpt'],
        operate: async ({ sock, m, reply, text, prefix, command }) => {
            if (!text) return reply(`Please provide a query/question\n\nExample: ${prefix + command} what is artificial intelligence?`);
            
            try {
                await sock.sendPresenceUpdate('composing', m.chat);
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });

                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(text)}&system=You+are+gpt2+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);

                if (!result) throw new Error('No response');

                const finalResponse = `🤖 *GPT RESPONSE*\n\n${result}\n\n> ${global.wm}`;
                await sock.sendMessage(m.chat, { text: finalResponse }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
                
            } catch (error) {
                console.error('GPT Command Error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('❌ An error occurred while processing your request. Please try again later.');
            }
        }
    },

    // Meta AI
    {
        command: ['metaai'],
        operate: async ({ sock, m, reply, text, prefix }) => {
            if (!text) return reply(`❌ *Please provide a question!*\n\n📌 *Example:* ${prefix}metaai Hello, how are you?`);

            try {
                await sock.sendMessage(m.chat, { react: { text: "💭", key: m.key } });

                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/metaai?query=${encodeURIComponent(text)}&message=${encodeURIComponent(text)}`);
                const data = await response.text();
                const result = extractAnswer(data);

                if (!result) throw new Error('No response from AI');

                await sock.sendMessage(m.chat, { text: `🤖 *Meta AI Response*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: "✅", key: m.key } });

            } catch (error) {
                console.error('Meta AI command error:', error);
                await sock.sendMessage(m.chat, { react: { text: "❌", key: m.key } });
                reply('❌ *Failed to get AI response. Please try again later.*');
            }
        }
    },

    // Llama AI
    {
        command: ['llama', 'llamaai'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('*Please ask me something*');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/metaai?query=${encodeURIComponent(query)}&message=${encodeURIComponent(query)}`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🦙 *Llama AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('Llama AI error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('⚠️ Error processing your request');
            }
        }
    },

    // Blackbox AI
    {
        command: ['blackbox', 'bb'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('*Please ask me something*');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+blackbox+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🖤 *Blackbox AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('Blackbox AI error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('⚠️ Error processing your request');
            }
        }
    },

    // DALL-E AI
    {
        command: ['dalle', 'luminai'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('*Please describe an image*');
            try {
                await sock.sendMessage(m.chat, { react: { text: '🎨', key: m.key } });
                const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(query)}?width=1024&height=1024&nologo=true`;
                await sock.sendMessage(m.chat, { image: { url }, caption: `🎨 *DALL-E*

${query}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('DALL-E AI error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('⚠️ Error generating image');
            }
        }
    },

    // Summarize AI
    {
        command: ['summarize', 'summary'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('*Please ask me something*');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent('Summarize this: ' + query)}&system=You+are+dalle+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `📝 *Summary*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('Summarize AI error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('⚠️ Error processing your request');
            }
        }
    },

    // Mistral AI
    {
        command: ['mistral', 'mistralai'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('❌ Ask me something');
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+mistral+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🔍 *Mistral AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('❌ Mistral AI service error');
            }
        }
    },

    // Deep Think
    {
        command: ['think'],
        operate: async ({ sock, m, reply, text, q }) => {
            const query = text || q;
            if (!query) return reply('Please provide a complex question.\n\nExample: .think analyze the ethical implications of AI in healthcare');

            try {
                await sock.sendMessage(m.chat, { react: { text: '🧠', key: m.key } });
                await reply('_🧠 Thinking deeply... This may take a moment._');

                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+think+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);

                if (!result) throw new Error('No response');

                await sock.sendMessage(m.chat, {
                    text: `🧠 *Deep Thinking Response*\n\n${result}\n\n💭 *Analysis completed*`
                }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

            } catch (error) {
                console.error('Error in think command:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply('❌ Failed to get response. Please try again later.');
            }
        }
    },

    // Venice AI (from cmds)
    {
        command: ['venice', 'vai'],
        operate: async ({ sock, m, text }) => {
            await veniceAICommand(sock, m.chat, text, m);
        }
    },

    // Perplexity AI (from cmds)
    {
        command: ['perplexity'],
        operate: async ({ sock, m, text }) => {
            await perplexityAICommand(sock, m.chat, text, m);
        }
    },

    // Bard AI (from cmds)
    {
        command: ['bard'],
        operate: async ({ sock, m, text }) => {
            await bardAICommand(sock, m.chat, text, m);
        }
    },

    // GPT4 Nano (from cmds)
    {
        command: ['gpt4nano', 'gpt41nano'],
        operate: async ({ sock, m, text }) => {
            await gpt4NanoAICommand(sock, m.chat, text, m);
        }
    },

    // Alphard AI (from cmds)
    {
        command: ['alphardai'],
        operate: async ({ sock, m, text }) => {
            await aiCommand(sock, m.chat, text, m);
        }
    },

    // Claude AI (from cmds)
    {
        command: ['claude'],
        operate: async ({ sock, m, text }) => {
            await claudeAICommand(sock, m.chat, text, m);
        }
    },

    // Gemini AI
    {
        command: ['gemini', 'geminai'],
        operate: async ({ m, reply, args, text, sock }) => {
            const query = text || args.join(' ');
            if (!query) return reply("*Please provide a question. Example: `.gemini Explain quantum physics`*");
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+venice+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `♊ *Gemini AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('Gemini error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply("❌ Error communicating with Gemini AI.");
            }
        }
    },

    // GLM AI
    {
        command: ['glm', 'glm47', 'glmflash'],
        operate: async ({ m, reply, args, text, sock }) => {
            const query = text || args.join(' ');
            if (!query) return reply("*Please provide a question. Example: `.glm Introduction to JavaScript`*");
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/glm47flash?prompt=${encodeURIComponent(query)}&message=${encodeURIComponent(query)}`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🧩 *GLM AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('GLM error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply("❌ Error communicating with GLM AI.");
            }
        }
    },

    // PHI AI
    {
        command: ['phi2', 'phiai'],
        operate: async ({ m, reply, args, text, sock }) => {
            const query = text || args.join(' ');
            if (!query) return reply("*Please provide a question. Example: `.phi2 How are you`*");
            
            try {
                await sock.sendMessage(m.chat, { react: { text: '🤔', key: m.key } });
                const response = await aiFetch(`https://api.siputzx.my.id/api/ai/gptoss120b?prompt=${encodeURIComponent(query)}&system=You+are+phi2+AI,+a+helpful+assistant.+Answer+clearly.`);
                const data = await response.text();
                const result = extractAnswer(data);
                if (!result) throw new Error('No response');
                await sock.sendMessage(m.chat, { text: `🔷 *PHI AI*\n\n${result}` }, { quoted: m });
                await sock.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (error) {
                console.error('PHI2 error:', error);
                await sock.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
                reply("❌ Error communicating with PHI2 AI.");
            }
        }
    }
];
