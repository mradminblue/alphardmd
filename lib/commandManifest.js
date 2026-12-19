const { getStrings } = require('./strings');
const COMMAND_LABELS = {
  // General
  help:'F', ping:'F', alive:'F', tts:'F', owner:'F', joke:'F', quote:'F', fact:'F',
  news:'F', lyrics:'F', '8ball':'F', groupinfo:'G', staff:'G', vv:'S',
  trt:'F',  
  // Admin
  addmetai: 'GSAP', ban:'GSAP', unban:'GSAP', promote:'GSAP', demote:'GSAP', mute:'GSAP', unmute:'GSAP', delete:'GSAP', kick:'GSAP', warnings:'GSAP',
  warn:'GSAP', antilink:'GSAP', antibadword:'GSAP', clear:'F', tag:'GSA', tagall:'GSA', tagnotadmin:'GSA', hidetag:'GSAP',
  resetlink:'GSAB', antitag:'GSAP', welcome:'GSA', goodbye:'GSA', setgdesc:'GSAP', setgname:'GSAP', setgpp:'GSAP', translate:'F', remmetai:'GSAP',
    
    
    anime: 'F',  autorecording: 's', autorecordtype:'s', dedupe: 's', 
    
    
textmaker:'F',  ai:'F',
  // Owner
  alljid:'S' ,mode:'S', clearsession:'S', antidelete:'S', cleartmp:'S', update:'S', settings:'S', sudo:'S', setbotname:'S', getpp:'S', setpp:'S', autoreact:'S',
  autoviewstatus:'S', autolikestatus:'S', 'auto':'S', autotyping:'S', autoread:'S', anticall:'S', pmblocker:'S', 
  mention:'s',
  // Image/Sticker
  simage:'F', sticker:'F', removebg:'F', remini:'F', crop:'F', tgsticker:'F', meme:'F',
  take:'F', emojimix:'F', igs:'F', 
  // Pies
  pies:'F',     
  // Games
  tictactoe:'F', hangman:'F',  trivia:'F', answer:'F', truth:'F', dare:'F',
  // AI
  gpt:'F', gemini:'F', imagine:'F',  sora:'F',
  // Fun
  compliment:'F', insult:'F', flirt:'F', shayari:'F', goodnight:'F', roseday:'F', character:'F', 
  ship:'F', simp:'F', stupid:'F',
  // Textmaker
         
         
   
  // Downloader
  play:'F', song:'F', spotify:'F', instagram:'F', facebook:'F', tiktok:'F', video:'F', ytmp4:'F',
  // MISC
  heart:'F', horny:'F', circle:'F', lgbt:'F', lolice:'F', 'its-so-stupid':'F', namecard:'F', oogway:'F',
  tweet:'F', ytcomment:'F', comrade:'F', gay:'F', glajail:'F', passed:'F', triggered:'F',
  // Github
  git:'F', github:'F', sc:'F', script:'F', repo:'F',
  connect:'S', disconnect:'S', listbots:'S', chatbot:'SA', restart:'S', newsletter:'S', setnewsletter:'S', setnewslettername:'S', getnewsletter:'S', mynewsletter:'S', setprefix:'S', font:'S', setlanguage:'SA', setgloballanguage:'S', del:'GSAP', viewonce:'S', dump:'S', getfile:'S', topmembers:'G'
};

const getLabel = c => (COMMAND_LABELS[c] || 'F').toUpperCase();

function canRun(cmd, ctx)
{ const l=getLabel(cmd); 
 const G=l.includes('G'),
       S=l.includes('S'),
       A=l.includes('A'),
       B=l.includes('B'),
       P=l.includes('P'), 
       F=l.includes('F'); 
 if(F && !G) return true; 
 if(G && !ctx?.isGroup) return false; 
 if(F && G) return true; if((B||P) && !ctx?.isBotAdmin) return false; 
 if(S && A) return !!(ctx.isOwner||ctx.isSudo||ctx.isSenderAdmin); 
 if(S) return !!(ctx.isOwner||ctx.isSudo); if(A) return !!ctx.isSenderAdmin; return true; }

function denyMessage(cmd, ctx, locale)
{ const MESSAGES = getStrings(locale).MESSAGES;
 const l=getLabel(cmd); 
 const G=l.includes('G'), 
       S=l.includes('S'),
       A=l.includes('A'), 
       B=l.includes('B'), 
       P=l.includes('P');
 const hasPerm = S && A ? !!(ctx?.isOwner||ctx?.isSudo||ctx?.isSenderAdmin) : S ? !!(ctx?.isOwner||ctx?.isSudo) : A ? !!ctx?.isSenderAdmin : true; 
 
 if(G && !ctx?.isGroup) return MESSAGES.DENY_GROUP_ONLY; 
 if(!hasPerm){ if(S && A) return MESSAGES.DENY_SUDO_ADMIN; 
 if(S) return MESSAGES.DENY_OWNER_SUDO; 
 if(A) return MESSAGES.DENY_ADMIN; } 
 if(P && !ctx?.isBotAdmin) return MESSAGES.DENY_BOT_ADMIN;
 if(B && !ctx?.isBotAdmin) return MESSAGES.DENY_BOT_ADMIN_B; return MESSAGES.DENY_GENERIC; }

module.exports={COMMAND_LABELS,getLabel,canRun,denyMessage};
