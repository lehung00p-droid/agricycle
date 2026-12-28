const fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
let old=Module._resolveFilename;Module._resolveFilename=function(s,...rest){return old.call(this,s.startsWith('@/')?path.resolve('src',s.slice(2)):s,...rest)};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const parse=require('./src/modules/organizations/csv.ts').parseAndValidateListingCsv;
for(const [k,v] of Object.entries({status:'HIDDEN',min_order_qty:'100001',unit:'kg',bulk_tiers:'abc'}))console.log(k,parse('title,price,stock,'+k+'\nRice Straw,2000,120000,'+v));
console.log('cart',require('./src/lib/cart-store.ts').cartTotal([{price:2000,quantity:100}]));
