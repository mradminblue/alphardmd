const { AsyncLocalStorage } = require('async_hooks');
const path = require('path');
const als = new AsyncLocalStorage();
const DEFAULT_DATA_DIR = path.join(process.env.PERSIST_DIR || path.join(__dirname, '..'), 'data');
module.exports = {
  run: (tenant, fn) => als.run(tenant, fn),
  current: () => als.getStore() || null,
  isMaster: () => { const t = als.getStore(); return !t || !!t.isMaster; },
  dataDir: () => (als.getStore() && als.getStore().dataDir) || DEFAULT_DATA_DIR,
  DEFAULT_DATA_DIR,
};
