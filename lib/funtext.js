'use strict';
const fetch = require('node-fetch');
const axios = require('axios');

const SHIZO = name => ({
    thing: name,
    load: async () => {
        const res = await fetch(`https://shizoapi.onrender.com/api/texts/${name}?apikey=shizo`);
        if (!res.ok) throw new Error(await res.text());
        const json = await res.json();
        return json.result || json[name] || json.data;
    }
});

const CONFIGS = {
    dare: SHIZO('dare'),
    truth: SHIZO('truth'),
    flirt: { ...SHIZO('flirt'), thing:'flirt message' },
    quote: { ...SHIZO('quotes'), thing:'quote' },
    shayari: { ...SHIZO('shayari'), buttons:[
        { id:'.shayari', text:'Shayari 🪄' },
        { id:'.roseday', text:'🌹 RoseDay' }
    ]},
    roseday: { thing:'roseday quote', load: async () => {
        const res = await fetch('https://api.princetechn.com/api/fun/roseday?apikey=prince');
        if (!res.ok) throw new Error(await res.text());
        return (await res.json()).result;
    }},
    fact: { thing:'fact', load: async () =>
        (await axios.get('https://uselessfacts.jsph.pl/random.json?language=en')).data.text },
    joke: { thing:'joke', load: async () =>
        (await axios.get('https://icanhazdadjoke.com/', { headers:{ Accept:'application/json' } })).data.joke }
};

function makeFunTextCommand(name) {
    const cfg = CONFIGS[name];
    if (!cfg) throw new Error('Unknown fun text command: ' + name);
    async function command() {
        try {
            const text = await cfg.load();
            if (!text) throw new Error('Empty response from API');
            if (cfg.buttons) return { type:'BTN', body:String(text), buttons:cfg.buttons, quoted:true };
            return { type:'TXT', text:String(text), quoted:true };
        } catch (err) {
            console.error(`[${name}] failed:`, err?.message || err);
            return { type:'ERR', code:'FUN_TEXT_FAILED', data:{ thing:'THING_' + cfg.thing.toUpperCase().replace(/[^A-Z0-9]+/g,'_') }, quoted:true };
        }
    }
    command.manifest = { name, category:'fun', aliases:[], inputs:'.', description:'Random ' + cfg.thing };
    return command;
}

module.exports = { makeFunTextCommand, CONFIGS };
