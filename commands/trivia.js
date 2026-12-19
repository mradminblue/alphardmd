const tenant = require('../lib/tenant');
const tk = (k) => (tenant.current()?.id || 'master') + ':' + k;
// commands/trivia.js - .trivia | .trivia start | .trivia <answer>
const axios = require('axios');

let triviaGames = {};
const txt = (code, data) => ({ type: 'TXT', quoted: true, code, data });

function decode(s) {
    if (!s) return '';
    return String(s)
        .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&eacute;/g, 'é').replace(/&ouml;/g, 'ö').replace(/&uuml;/g, 'ü');
}

async function triviaCommand(sock, chatId, senderId, message, args) {
    const free = (args.free || '').trim();
    const sub = free.split(/\s+/)[0].toLowerCase();

    if (sub === 'answer' || sub === 'a' || sub === 'resposta' || sub === 'r')
        return doAnswer(chatId, free.slice(sub.length).trim());
    if (triviaGames[tk(chatId)] && sub && sub !== 'start' && sub !== 'stop' && sub !== 'end')
        return doAnswer(chatId, free);
    if (sub === 'stop' || sub === 'end' || sub === 'parar' || sub === 'fim') {
        const g = triviaGames[tk(chatId)];
        if (!g) return txt('TRIVIA_NONE');
        delete triviaGames[tk(chatId)];
        return txt('TRIVIA_STOPPED', { answer: g.correctAnswer });
    }
    if (triviaGames[tk(chatId)]) return txt('TRIVIA_RUNNING');
    try {
        const res = await axios.get('https://opentdb.com/api.php?amount=1&type=multiple', { timeout: 15000 });
        const q = res.data?.results?.[0];
        if (!q) throw new Error('No question');
        const correct = decode(q.correct_answer);
        const options = [...q.incorrect_answers.map(decode), correct].sort(() => Math.random() - 0.5);
        const game = { question: decode(q.question), correctAnswer: correct, options };
        triviaGames[tk(chatId)] = game;
        setTimeout(() => { if (triviaGames[tk(chatId)] === game) delete triviaGames[tk(chatId)]; }, 60000);
        return txt('TRIVIA_QUESTION', {
            question: game.question,
            options: options.map((o, i) => `${i + 1}. ${o}`).join('\n')
        });
    } catch (e) {
        console.error('Trivia fetch error:', e.message);
        return txt('FUN_TEXT_FAILED', { thing: 'THING_TRIVIA_QUESTION' });
    }
}
triviaCommand.manifest = { name: 'trivia', category:'games', aliases: [], inputs: 'F?', description: 'Trivia game' };

function doAnswer(chatId, answer) {
    const game = triviaGames[tk(chatId)];
    if (!game) return txt('TRIVIA_NONE_START');
    if (!answer) return txt('TRIVIA_USAGE');
    delete triviaGames[tk(chatId)];
    let userAns = answer.trim();
    const num = parseInt(userAns, 10);
    if (!isNaN(num) && num >= 1 && num <= game.options.length) userAns = game.options[num - 1];
    const code = userAns.toLowerCase() === game.correctAnswer.toLowerCase() ? 'TRIVIA_CORRECT' : 'TRIVIA_WRONG';
    return txt(code, { answer: game.correctAnswer });
}

module.exports = triviaCommand;
module.exports.triviaCommand = triviaCommand;
