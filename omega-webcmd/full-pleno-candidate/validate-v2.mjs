import assert from 'node:assert/strict';
import {safeUrl} from '../validate.mjs';
const fields={"navigate":[],"read_text":["selector"],"inspect_dom":["selector"],"click":["selector"],"fill":["selector","value"],"select":["selector","value"],"press":["selector","key"],"wait_for":["selector","timeout_ms"],"assert":["selector","property","equals"],"screenshot":[],"close":[]};
const fixedFixture='https://fixture.invalid/';
const exact=(x,keys)=>{assert(x&&typeof x==='object'&&!Array.isArray(x));assert.deepEqual(Object.keys(x).sort(),[...keys].sort());};
const fixtureSelectors=['#name','#choice','#go','#status','#heading','body'];
const publicSelectors=['body','h1','title','a[href]'];
export function validateEnvelope(x,{fixture=false}={}){
  exact(x,['schema_version','task_id','target_url','operations','timeout_ms','result_mode']);
  assert.equal(x.schema_version,'2.0');
  assert(typeof x.task_id==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(x.task_id));
  assert(x.result_mode==='receipt');
  assert(Number.isInteger(x.timeout_ms)&&x.timeout_ms>=1000&&x.timeout_ms<=120000);
  if(fixture)assert.equal(x.target_url,fixedFixture);else safeUrl(x.target_url);
  assert(Array.isArray(x.operations)&&x.operations.length>=2&&x.operations.length<=24);
  assert.equal(x.operations[0]?.type,'navigate');assert.equal(x.operations.at(-1)?.type,'close');
  for(const [i,op] of x.operations.entries()){
    assert(op&&Object.hasOwn(fields,op.type),'unknown operation');
    exact(op,['type',...fields[op.type]]);
    if(i>0)assert(op.type!=='navigate','single target navigation');
    if(i<x.operations.length-1)assert(op.type!=='close','close must be last');
    if(Object.hasOwn(op,'selector'))assert((fixture?fixtureSelectors:publicSelectors).includes(op.selector),'selector denied');
    if(['fill','select','press','click','screenshot'].includes(op.type))assert(fixture,'interaction/screenshot not admitted on v2 public candidate until egress isolation and MCP contract verified');
    if(op.type==='fill')assert(op.selector==='#name'&&op.value==='omega-fixture','fixture input only');
    if(op.type==='select')assert(op.selector==='#choice'&&['alpha','beta'].includes(op.value),'fixture select only');
    if(op.type==='click')assert(op.selector==='#go','fixture button only');
    if(op.type==='press')assert(op.selector==='#name'&&['Enter','Tab','Escape','ArrowDown','ArrowUp'].includes(op.key),'key denied');
    if(op.type==='wait_for')assert(Number.isInteger(op.timeout_ms)&&op.timeout_ms>=100&&op.timeout_ms<=5000);
    if(op.type==='assert'){assert(['text','value','tag'].includes(op.property));assert(typeof op.equals==='string'&&op.equals.length<=120);}
  }
  return structuredClone(x);
}
