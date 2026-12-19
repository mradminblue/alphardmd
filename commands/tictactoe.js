'use strict';
const TicTacToe = require('../lib/tictactoe');
const { getStrings, chatLocale } = require('../lib/strings');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;
const { renderCaption } = require('../lib/output');
const games = {};
const num = jid => String(jid || '').split('@')[0].split(':')[0];

function rows(game, MESSAGES) {
    const cells = game.render().map(v =>
        v === 'X' ? MESSAGES.TTT_X : v === 'O' ? MESSAGES.TTT_O : v + '\uFE0F\u20E3');
    return { r1: cells.slice(0,3).join(''), r2: cells.slice(3,6).join(''), r3: cells.slice(6).join('') };
}

async function tictactoeCommand(sock, chatId, senderId, message, args) {
    const name = (args && args.open || '').trim();
    if (Object.values(games).find(r => [r.game.playerX, r.game.playerO].includes(senderId)))
        return { type:'ERR', code:'TTT_IN_GAME', quoted:true };
    let room = Object.values(games).find(r => r.state === 'WAITING' && (name ? r.name === name : true));
    if (room) {
        room.o = chatId; room.game.playerO = senderId; room.state = 'PLAYING';
        return { type:'TXT', quoted:true, code:'TTT_STARTED',
            data:{ turn:num(room.game.currentTurn), room:room.id, ...rows(room.game, msgs(chatId)) },
            mentions:[room.game.currentTurn, room.game.playerX, room.game.playerO] };
    }
    room = { id:'tictactoe-' + Date.now(), x:chatId, o:'', name,
             game:new TicTacToe(senderId, 'o'), state:'WAITING' };
    games[room.id] = room;
    return { type:'TXT', quoted:true, code:'TTT_WAITING', data:{ name } };
}
tictactoeCommand.manifest = { name:'tictactoe', category:'games', aliases:['ttt'], inputs:'O?', description:'Play TicTacToe' };

async function handleTicTacToeMove(sock, chatId, senderId, text) {
    const room = Object.values(games).find(r =>
        [r.game.playerX, r.game.playerO].includes(senderId) && r.state === 'PLAYING');
    if (!room) return;
    const surrender = /^(surrender|give up|rendirse|me rindo|abandonar|desistir|desisto)$/i.test(text);
    if (!surrender && !/^[1-9]$/.test(text)) return;
    const send = (code, data, mentions) =>
        sock.sendMessage(chatId, { text: renderCaption(msgs(chatId)[code], data || {}, { messages: msgs(chatId) }).text, mentions: mentions || [] });
    if (senderId !== room.game.currentTurn && !surrender) return send('TTT_NOT_TURN');
    if (surrender) {
        const winner = senderId === room.game.playerX ? room.game.playerO : room.game.playerX;
        delete games[room.id];
        return send('TTT_SURRENDER', { user:num(senderId), winner:num(winner) }, [senderId, winner]);
    }
    if (!room.game.turn(senderId === room.game.playerO, parseInt(text) - 1))
        return send('TTT_INVALID');
    const winner = room.game.winner, tie = room.game.turns === 9;
    const status = winner ? renderCaption(msgs(chatId).TTT_WON, { winner:num(winner) }, { messages: msgs(chatId) }).text
        : tie ? msgs(chatId).TTT_DRAW
        : renderCaption(msgs(chatId).TTT_TURN, { turn:num(room.game.currentTurn),
            symbol: room.game.currentTurn === room.game.playerX ? msgs(chatId).TTT_X : msgs(chatId).TTT_O }, { messages: msgs(chatId) }).text;
    const text2 = renderCaption(msgs(chatId).TTT_BOARD, { status, ...rows(room.game, msgs(chatId)),
        xSymbol:msgs(chatId).TTT_X, oSymbol:msgs(chatId).TTT_O,
        x:num(room.game.playerX), o:num(room.game.playerO),
        hint: (!winner && !tie) ? msgs(chatId).TTT_HINT : '' }, { messages: msgs(chatId) }).text;
    const mentions = [room.game.playerX, room.game.playerO];
    await sock.sendMessage(room.x, { text:text2, mentions });
    if (room.o && room.o !== room.x) await sock.sendMessage(room.o, { text:text2, mentions });
    if (winner || tie) delete games[room.id];
}
module.exports = tictactoeCommand;
module.exports.tictactoeCommand = tictactoeCommand;
module.exports.handleTicTacToeMove = handleTicTacToeMove;
module.exports.default = tictactoeCommand;
