const {test}=require('node:test');
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup() {
 const container={innerHTML:'',querySelector:()=>null};
 const context=vm.createContext({console,TextEncoder,document:{getElementById:id=>id==='invoiceSpreadsheet'?container:null,addEventListener(){}},confirm:()=>true,isLocalPreviewMode:true,StorageManager:{saveJob(){}},currentJobs:[]});
 context.window=context;
 for(const file of ['planning-core.js','ui.js','invoice-spreadsheet.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file),'utf8'),context);
 context.calculateQuote=()=>({costLabourCalibration:300,costLabourTravel:100});
 context.calculateJobSheet=()=>({actualRevenue:1000,revenueIncVat:1200,vatAmount:200,totalCosts:400,profit:600,taxAt40:240,profitAfterTax:360,actualDays:1});
 return {context,container};
}
const job={id:'job',assignedPerson:'owner',invoiceNumber:'KC100',customerName:'Lab',quoteSnapshot:{assignedPerson:'owner'},settingsSnapshot:{},invoiceSpreadsheetAdded:true};
function wageValues(v){return [v.ownerWagesToSetAside,v.ownerWageShortfall,v.ownerRetainedFunds];}
test('live invoice uses the job sheet allocation without changing existing financial figures',()=>{
 const {context:c}=setup(),v=c.getInvoiceSpreadsheetValues(job);
 assert.deepEqual(wageValues(v),[318,82,0]);assert.equal(v.cost,400);assert.equal(v.preTaxProfit,600);assert.equal(v.postTaxProfit,360);
});
test('completing a job locks the wage allocation despite subsequent changes',async()=>{
 const {context:c}=setup(),j=structuredClone(job);c.currentJobs=[j];
 await c.completeInvoiceSpreadsheetJob(j.id);
 assert.equal(j.invoiceSpreadsheetLocked,true);
 assert.deepEqual(wageValues(j.invoiceSpreadsheetSnapshot),[318,82,0]);
 c.calculateQuote=()=>({costLabourCalibration:1,costLabourTravel:1});
 c.calculateJobSheet=()=>({profit:9999,taxAt40:0});
 assert.deepEqual(wageValues(c.getInvoiceSpreadsheetValues(j)),[318,82,0]);
});
test('older locked invoices reconstruct only from the saved financial values and quote',()=>{
 const {context:c}=setup(),snapshot={preTaxProfit:600,tax:240,pension:45,cost:400};
 c.calculateJobSheet=()=>{throw Error('must not use live costs');};
 const j={...job,invoiceSpreadsheetLocked:true,invoiceSpreadsheetSnapshot:snapshot};
 const v=c.getInvoiceSpreadsheetValues(j);assert.deepEqual(wageValues(v),[315,85,0]);assert.equal(v.ownerWageEstimate,true);
 assert.deepEqual(snapshot,{preTaxProfit:600,tax:240,pension:45,cost:400});
 const imported=c.getInvoiceSpreadsheetValues({...j,historicalJob:true});assert.deepEqual(wageValues(imported),[null,null,null]);
});
test('explicitly unknown locked fields never get recalculated',()=>{
 const {context:c}=setup(),v=c.getInvoiceSpreadsheetValues({...job,invoiceSpreadsheetLocked:true,invoiceSpreadsheetSnapshot:{preTaxProfit:600,tax:240,pension:42,ownerWagesToSetAside:null,ownerWageShortfall:null,ownerRetainedFunds:null}});
 assert.deepEqual(wageValues(v),[null,null,null]);
});
test('rendered columns and footer totals agree, unknowns excluded and estimates marked',()=>{
 const {context:c,container}=setup();
 c.currentJobs=[job,{...job,id:'old',invoiceNumber:'KC099',invoiceSpreadsheetLocked:true,invoiceSpreadsheetSnapshot:{preTaxProfit:600,tax:240,pension:45}}, {...job,id:'unknown',invoiceNumber:'KC098',historicalJob:true,invoiceSpreadsheetLocked:true,invoiceSpreadsheetSnapshot:{preTaxProfit:600,tax:240,pension:42}}];
 c.renderInvoiceSpreadsheet();
 const html=container.innerHTML;
 assert.match(html,/Wages to set aside/);assert.match(html,/Wage shortfall/);assert.match(html,/Retained business funds/);
 assert.match(html,/data-owner-wage-total="ownerWagesToSetAside">£633.00/);
 assert.match(html,/data-owner-wage-total="ownerWageShortfall">£167.00/);
 assert.match(html,/£315.00\*/);assert.match(html,/data-owner-wage="ownerWagesToSetAside">—/);assert.match(html,/included for 2 of 3 jobs/);
 const header=html.match(/<thead>([\s\S]*?)<\/thead>/)[1],body=html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1],footer=html.match(/<tfoot>([\s\S]*?)<\/tfoot>/)[1];
 const count=header.match(/<th[ >]/g).length;
 for(const row of body.match(/<tr[\s\S]*?<\/tr>/g))assert.equal(row.match(/<td[ >]/g).length,count);
 assert.equal([...footer.matchAll(/<th(?:\s[^>]*)?>/g)].reduce((n,m)=>n+Number(m[0].match(/colspan="(\d+)"/)?.[1]||1),0),count);
});
