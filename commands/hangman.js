const tenant = require('../lib/tenant');
const tk = (k) => (tenant.current()?.id || 'master') + ':' + k;
const { getStrings, chatLocale } = require('../lib/strings');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;

const words = ['javascript','bot','hangman','whatsapp','nodejs','blue','admin','sticker','group','music','phone','coding','server','panel','crypto','gaming','africa','uganda','kampala'];
const stages = ['😀','😐','😟','😨','😰','💀'];
let games = {}; // chatId -> { word, masked, guessed, wrong, max }

const txt = (code, data) => ({ type: 'TXT', quoted: true, code, data });
const board = (game, status, chatId) => txt('HANGMAN_BOARD', {
    status,
    masked: game.masked.join(' '),
    guessed: game.guessed.join(', ') || msgs(chatId).HANGMAN_NO_GUESSES,
    wrong: game.wrong, max: game.max,
    stage: stages[Math.min(game.wrong, stages.length - 1)]
});

async function hangmanCommand(sock, chatId, senderId, message, args) {
    const input = (args.free || '').trim().split(/\s+/)[0].toLowerCase();
    const game = games[tk(chatId)];

    if (!game && !input) {
        const word = words[Math.floor(Math.random() * words.length)];
        games[tk(chatId)] = { word, masked: Array(word.length).fill('_'), guessed: [], wrong: 0, max: 6 };
        return board(games[tk(chatId)], msgs(chatId).HANGMAN_STARTED, chatId);
    }
    if (!game) return txt('HANGMAN_NONE');
    if (!input) return board(game, '', chatId);
    if (!/^[a-z]$/.test(input)) return txt('HANGMAN_ONE_LETTER');
    if (game.guessed.includes(input))
        return board(game, msgs(chatId).HANGMAN_ALREADY.replace('{letter}', input), chatId);

    game.guessed.push(input);
    if (game.word.includes(input)) {
        for (let i = 0; i < game.word.length; i++)
            if (game.word[i] === input) game.masked[i] = input;
        if (!game.masked.includes('_')) {
            delete games[tk(chatId)];
            return txt('HANGMAN_WON', { word: game.word });
        }
        return board(game, msgs(chatId).HANGMAN_GOOD, chatId);
    }
    game.wrong += 1;
    if (game.wrong >= game.max) {
        delete games[tk(chatId)];
        return txt('HANGMAN_LOST', { word: game.word });
    }
    return board(game, msgs(chatId).HANGMAN_WRONG_GUESS, chatId);
}
hangmanCommand.manifest = { name: 'hangman', category:'games', aliases: [], inputs: 'F?', description: 'Hangman game' };

module.exports = hangmanCommand;
