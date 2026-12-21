const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const context=vm.createContext({console,TextEncoder});context.window=context;
for(const file of ['planning-core.js','ui.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file),'utf8'),context);
const calculate=context.calculateJobWageAllocation;
const job={assignedPerson:'owner',quoteSnapshot:{},settingsSnapshot:{}};
context.calculateQuote=()=>({costLabourCalibration:300,costLabourTravel:100});
const plain=value=>JSON.parse(JSON.stringify(value));
test('wage allocation cannot exceed funds after reserves',()=>{
 assert.deepEqual(plain(calculate(job,{profit:600,taxAt40:240})),{pensionReserve:42,available:318,intended:400,affordable:318,shortfall:82,retained:0});
});
test('surplus stays in the business, not allocated to wages',()=>{
 assert.deepEqual(plain(calculate(job,{profit:1000,taxAt40:400})),{pensionReserve:70,available:530,intended:400,affordable:400,shortfall:0,retained:130});
});
test('losses do not generate negative wages or reserves',()=>{
 assert.deepEqual(plain(calculate(job,{profit:-100,taxAt40:0})),{pensionReserve:0,available:0,intended:400,affordable:0,shortfall:400,retained:-100});
});
test('solo employee jobs leave owner wage target at zero',()=>{
 assert.deepEqual(plain(calculate({...job,assignedPerson:'shelley'},{profit:1000,taxAt40:400})),{pensionReserve:70,available:530,intended:0,affordable:0,shortfall:0,retained:530});
});
test('missing original quote is not treated as a known zero wage',()=>{
 assert.equal(calculate({}, {profit:1000,taxAt40:400}).intended,null);
 assert.equal(calculate({}, {profit:1000,taxAt40:400}).affordable,null);
});
test('wage section renders figures and an explicit shortfall',()=>{
 const view=context.renderJobWageAllocation(job,{profit:600,taxAt40:240});
 assert.match(view,/Wages to set aside/);assert.match(view,/£318.00/);assert.match(view,/£82.00/);assert.match(view,/Insufficient funds/);
});
