/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/cmds/chatbot.js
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
const autoReplies = require('../data/autoReplies.json');
// Sanitise: lowercase, drop mentions/punctuation/symbols, keep letters, numbers, emoji
const sanitise = t => String(t || '').toLowerCase().replace(/@\d+/g, ' ')
    .replace(/[^\p{L}\p{N}\p{Extended_Pictographic}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim();
const cannedReplies = new Map(Object.entries(autoReplies).map(([k, v]) => [sanitise(k), v]));
const db = require('../../start/Core/databaseManager'); 

// Message memory for conversation context
let messageMemory = new Map();
const MAX_MEMORY = 150; // Maximum messages to remember per chat

// Function to manage conversation memory
function updateMemory(chatId, message, isUser = true) {
    if (!messageMemory.has(chatId)) {
        messageMemory.set(chatId, []);
    }
    
    const chatMemory = messageMemory.get(chatId);
    chatMemory.push({
        role: isUser ? "user" : "assistant",
        content: message,
        timestamp: Date.now()
    });
    
    // Keep only the last MAX_MEMORY messages
    if (chatMemory.length > MAX_MEMORY) {
        messageMemory.set(chatId, chatMemory.slice(-MAX_MEMORY));
    }
}

async function handleAIChatbot(m, sock, body, from, isGroup, botNumber, isCmd, prefix) {
    try {
        botNumber = botNumber || await sock.decodeJid(sock.user.id);
        
        // ✅ GET AI CHATBOT SETTING FROM SQLITE
        const AI_CHAT = await db.get(botNumber, 'AI_CHAT', false);
        
        // Check if AI chatbot is enabled
        if (!AI_CHAT) {
            return false;
        }
        
        console.log("🤖 AI Chatbot: Enabled - processing message");

        // Prevent bot responding to its own messages or commands
        if (!body || m.key.fromMe || (prefix && body.startsWith(prefix))) {
            console.log("🤖 AI: Skipping - own message or command");
            return false;
        }
        
        // DON'T RESPOND TO THESE SPECIFIC NUMBERS
        const senderNumber = m.sender.split('@')[0];
        const ignoredNumbers = ['254110442027', '254110442027'];
        
        if (ignoredNumbers.includes(senderNumber)) {
            console.log(`🤖 AI Chatbot: Ignoring messages from ${senderNumber}`);
            return false;
        }

        // Improved mention detection for groups
        let shouldRespond = true;
        
        if (isGroup) {
            // Check if bot is mentioned
            const mentionedJids = m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
            const isMentioned = mentionedJids.includes(botNumber);
            
            // Check if it's a direct reply to the bot
            const isReplyToBot = m.message?.extendedTextMessage?.contextInfo?.participant === botNumber;
            
            // Only respond in groups if mentioned or replied to
            if (!isMentioned && !isReplyToBot) {
                console.log("🤖 AI: Not mentioned in group, skipping");
                return false;
            }
            
            shouldRespond = true;
        } else {
            // In private chats, respond to all messages
            shouldRespond = true;
        }

        if (!shouldRespond) return false;

        console.log("🤖 AI: Processing message:", body);

        // Show "typing..." indicator
        await sock.sendPresenceUpdate('composing', from);

        // Add user message to memory
        updateMemory(from, body, true);

        // Check if user is asking about creator
        const isAskingAboutCreator = /(who made you|who created you|who is your (creator|developer|owner)|who are you|what are you)/i.test(body);
        
        let response;
        
        const botName = await db.get(botNumber, 'botname', global.botname || 'ALPHARD MD');
        const ownerName = await db.get(botNumber, 'ownername', '');

        const canned = cannedReplies.get(sanitise(body));
        if (canned) {
            response = canned;
        } else if (isAskingAboutCreator) {
            // Special response for creator questions
            response = ownerName ? `I am ${botName} AI, created by ${ownerName}. I'm here to be your helpful assistant.` : `I am ${botName} AI, your helpful WhatsApp assistant.`;
        } else {
            // Get conversation context
            const context = messageMemory.has(from) 
                ? messageMemory.get(from).map(msg => `${msg.role}: ${msg.content}`).join('\n')
                : `user: ${body}`;

            // Create prompt with context and instructions
            const prompt = `You are ${botName} AI, a powerful WhatsApp bot${ownerName ? ` developed by ${ownerName}` : ''}. 
            You respond smartly, confidently, and stay loyal to your creator. 
            When asked about your creator, respond respectfully but keep the mystery alive.
            If someone is being abusive, apologize and say "Let's begin afresh."
            
            Previous conversation context:
            ${context}
            
            Current message: ${body}
            
            Respond as ${botName} AI:`;

            // Encode the prompt for the API
            const query = encodeURIComponent(prompt);
            
            // Use the API endpoint
            const apiUrl = `https://apix.wolvarex.com/api/ai/gpt?q=${query}&key=wxa_p_2a7c2aaf0a`;

            const { data } = await axios.get(apiUrl, { timeout: 60000 });
            
            if (data && data.result) {
                response = data.result;
            } else if (data && data.message) {
                response = data.message;
            } else {
                response = "I'm sorry, I couldn't process that request. Let's begin afresh.";
            }
        }

        // Add user message to memory
        updateMemory(from, response, false);
        
        // Send ONLY the raw response - NO introduction, NO footer
        await sock.sendMessage(from, {
            text: response  // Just the raw response, nothing else
        }, { quoted: m });

        console.log("🤖 AI: Response sent successfully");
        return true;

    } catch (err) {
        console.error("❌ AI Chatbot Error:", err.message);
        return false;
    }
}

module.exports = { handleAIChatbot };