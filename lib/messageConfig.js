const channelInfo = {
    contextInfo: getCtx()
};


function getCtx(){
  if(typeof global.getNewsletterContext==='function') return global.getNewsletterContext();
  return undefined;
}

module.exports = {
    channelInfo: channelInfo
};
