'use strict'
const manifest = require('./manifest.json')
const data={}
for(const [k,f] of Object.entries(manifest.data)) data[k]=require('./'+f)
globalThis.BAData=data
for(const path of [...manifest.core,...manifest.addons])require('./'+path)
module.exports=data
