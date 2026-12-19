// commands/antibadword.js
const { registerEnforcer } = require('../lib/enforcer');

const BADWORDS = ['gandu', 'madarchod', 'bhosdike', 'bsdk', 'fucker', 'bhosda',
    'lauda', 'laude', 'betichod', 'chutiya', 'maa ki chut', 'behenchod',
    'behen ki chut', 'tatto ke saudagar', 'machar ki jhant', 'jhant ka baal',
    'randi', 'chuchi', 'boobs', 'boobies', 'tits', 'idiot', 'nigga', 'fuck',
    'dick', 'bitch', 'bastard', 'asshole', 'asu', 'awyu', 'teri ma ki chut',
    'teri maa ki', 'lund', 'lund ke baal', 'mc', 'lodu', 'benchod',
    'shit', 'damn', 'hell', 'piss', 'crap', 'slut', 'whore', 'prick',
    'motherfucker', 'cock', 'cunt', 'pussy', 'twat', 'wanker', 'douchebag', 'jackass',
    'moron', 'retard', 'scumbag', 'skank', 'slutty', 'arse', 'bugger', 'sod off',
    'chut', 'laude ka baal', 'madar', 'behen ke lode', 'chodne', 'sala kutta',
    'harami', 'randi ki aulad', 'gaand mara', 'chodu', 'lund le', 'gandu saala',
    'kameena', 'haramzada', 'chamiya', 'chodne wala', 'chudai', 'chutiye ke baap',
    'fck', 'fckr', 'fcker', 'fuk', 'fukk', 'fcuk', 'btch', 'bch', 'f*ck', 'assclown',
    'a**hole', 'f@ck', 'b!tch', 'd!ck', 'n!gga', 'f***er', 's***head', 'a$$', 'l0du', 'lund69',
    'spic', 'chink', 'cracker', 'towelhead', 'gook', 'kike', 'paki', 'honky',
    'wetback', 'raghead', 'jungle bunny', 'sand nigger', 'beaner',
    'blowjob', 'handjob', 'cum', 'cumshot', 'jizz', 'deepthroat', 'fap',
    'hentai', 'milf', 'anal', 'orgasm', 'dildo', 'vibrator', 'gangbang',
    'threesome', 'porn', 'sex', 'xxx',
    'fag', 'faggot', 'dyke', 'tranny', 'homo', 'sissy', 'fairy', 'lesbo',
    'weed', 'pot', 'coke', 'heroin', 'meth', 'crack', 'dope', 'bong', 'kush',
    'hash', 'trip','suka', 'bilyat','rolling'];

function detectAntibadword(message, text) {
    const raw = String(text || '');
    if (!raw) return { hit: false };

    const clean = raw.toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!clean) return { hit: false };

    const words = clean.split(' ');
    for (const word of words) {
        if (word.length < 2) continue;
        if (BADWORDS.includes(word)) return { hit: true, reason: 'bad words' };
    }
    // Multi-word phrases
    for (const bad of BADWORDS) {
        if (bad.includes(' ') && clean.includes(bad)) {
            return { hit: true, reason: 'bad words' };
        }
    }
    return { hit: false };
}

const antibadwordDef = {
    name: 'antibadword',
    label: 'badwords',
    detect: detectAntibadword,
    manifest: {
        name: 'antibadword',
        aliases: [],
        inputs: 'C(delete,warn,kick,remove,off)?',
        description: 'Enforce no-badwords in this group',
        captions: {}
    }
};

try { registerEnforcer(antibadwordDef); } catch (_) {}
module.exports = antibadwordDef;
module.exports.antibadwordDef = antibadwordDef;
module.exports.detectAntibadword = detectAntibadword;