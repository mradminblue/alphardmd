'use strict';
const axios = require('axios');
const CODES = {0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Foggy',48:'Depositing rime fog',51:'Light drizzle',53:'Moderate drizzle',55:'Dense drizzle',56:'Light freezing drizzle',57:'Dense freezing drizzle',61:'Slight rain',63:'Moderate rain',65:'Heavy rain',66:'Light freezing rain',67:'Heavy freezing rain',71:'Slight snow',73:'Moderate snow',75:'Heavy snow',77:'Snow grains',80:'Slight rain showers',81:'Moderate rain showers',82:'Violent rain showers',85:'Slight snow showers',86:'Heavy snow showers',95:'Thunderstorm',96:'Thunderstorm + slight hail',99:'Thunderstorm + heavy hail'};
async function weatherCommand(sock, chatId, senderId, message, args) {
    const city = (args.free || '').trim() || 'Kampala';
    try {
        const geo = await axios.get('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=en&format=json', { timeout: 8000 });
        const place = geo.data?.results?.[0];
        if (!place) return { type: 'TXT', code: 'NOT_FOUND', data: { query: city }, quoted: true };
        const w = await axios.get('https://api.open-meteo.com/v1/forecast?latitude=' + place.latitude + '&longitude=' + place.longitude + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto', { timeout: 8000 });
        const cur = w.data?.current;
        if (!cur) throw new Error('No current data');
        return { type: 'TXT', code: 'WEATHER', quoted: true, data: { place: place.name, country: place.country, desc: CODES[cur.weather_code] ? 'WEATHER_CODE_' + cur.weather_code : 'WEATHER_CODE_UNKNOWN', code: cur.weather_code, temp: cur.temperature_2m, feels: cur.apparent_temperature, humidity: cur.relative_humidity_2m, wind: cur.wind_speed_10m } };
    } catch (e) {
        console.error('[weather] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_WEATHER' }, quoted: true };
    }
}
weatherCommand.manifest = { name: 'weather', category:'sticker', aliases: [], inputs: 'F?', description: 'Weather for a city (default Kampala)' };
module.exports = weatherCommand;
module.exports.weatherCommand = weatherCommand;
module.exports.default = weatherCommand;
