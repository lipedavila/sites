import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateEnvelope} from './validate-v2.mjs';
const q=JSON.stringify;
const task={schema_version:'2.0',task_id:'omega-v2-fixture',target_url:'https://fixture.invalid/',timeout_ms:120000,result_mode:'receipt',operations:[
{type:'navigate'},{type:'read_text',selector:'#heading'},{type:'inspect_dom',selector:'#name'},{type:'fill',selector:'#name',value:'omega-fixture'},{type:'assert',selector:'#name',property:'value',equals:'omega-fixture'},{type:'select',selector:'#choice',value:'beta'},{type:'assert',selector:'#choice',property:'value',equals:'beta'},{type:'press',selector:'#name',key:'Enter'},{type:'assert',selector:'#status',property:'text',equals:'Key:omega-fixture'},{type:'click',selector:'#go'},{type:'wait_for',selector:'#status',timeout_ms:5000},{type:'assert',selector:'#status',property:'text',equals:'Applied:omega-fixture:beta'},{type:'screenshot'},{type:'close'}]};
const tested=validateEnvelope(task,{fixture:true});let negatives=0;
for(const mut of [
x=>x.target_url='http://169.254.169.254/',x=>x.target_url='https://example.com/?secret=x',x=>x.operations[3].value='arbitrary',x=>x.operations[3].script='return 1',x=>x.operations[2].selector='*',x=>x.operations[7].key='Control+V',x=>x.timeout_ms=120001,x=>x.operations[2].type='evaluate',x=>x.operations.splice(1,0,{type:'close'}),x=>x.operations.push({type:'close'}),x=>x.schema_version='1.0',x=>x.operations[3].value='password',x=>x.operations[2].type='__proto__']){const y=structuredClone(task);mut(y);assert.throws(()=>validateEnvelope(y,{fixture:true}));negatives++;}
const publicTask=structuredClone(task);publicTask.target_url='https://example.com/';assert.throws(()=>validateEnvelope(publicTask));negatives++;
console.log('V2_NEGATIVE_VALIDATIONS='+negatives);
const call=(args,input,timeout=45000)=>{const p=spawnSync('webcmd',args,{input,encoding:'utf8',timeout,maxBuffer:2*1024*1024});if(p.status!==0)throw new Error('Webcmd '+args.slice(0,2).join(' ')+' failed: '+(p.stderr||p.stdout||'').slice(0,600));return p.stdout;};
let fixture,session,profile='omega-v2-fixture',receipt={task_id:task.task_id,engine:'@agentrhq/webcmd',version:'0.8.4',run_id:process.env.GITHUB_RUN_ID,fixture_only:true,checks:[],negative_validations:negatives};
try{
 assert.equal(call(['--version']).trim(),'0.8.4');call(['setup','--browser',process.env.BROWSER]);
 for(let i=1;;i++){try{const d=call(['doctor']);assert(d.includes('Everything looks good!'));console.log(d);break;}catch(e){if(i===3||!/Connectivity|connectivity|timed out/i.test(String(e)))throw e;await new Promise(r=>setTimeout(r,2000*i));}}
 fixture=spawn(process.execPath,[fileURLToPath(new URL('./fixture-server.mjs',import.meta.url))],{stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{let t=setTimeout(()=>reject(Error('fixture boot timeout')),5000);fixture.once('error',e=>{clearTimeout(t);reject(e);});fixture.once('exit',c=>{clearTimeout(t);reject(Error('fixture exit '+c));});fixture.stdout.once('data',d=>{clearTimeout(t);if(String(d).includes('FIXTURE_READY'))resolve();else reject(Error('fixture invalid'));});});
 call(['profile','create',profile]);
 session=JSON.parse(call(['--profile',profile,'session','create','omega-v2-task','-f','json'])).id;assert(typeof session==='string'&&/^[A-Za-z0-9_-]+$/.test(session));receipt.session_id=session;
 const deadline=Date.now()+tested.timeout_ms;
 const run=(program)=>{const remaining=deadline-Date.now();assert(remaining>0,'task deadline');const out=JSON.parse(call(['--profile',profile,'--session',session,'browser','run','--stdin','--no-snapshot-diff','-f','json'],program,Math.min(45000,remaining)));assert.equal(out.ok,true);return out;};
 const get=(s,p)=>'return await page.evaluate(()=>{const e=document.querySelector('+q(s)+');if(!e)throw new Error("missing element");return '+({text:'e.textContent.trim()',value:'e.value',tag:'e.tagName'}[p])+';});';
 for(const op of tested.operations){
  if(op.type==='close')break;
  let o,program;
  switch(op.type){
   case 'navigate':program='await page.goto("http://127.0.0.1:18765/",{waitUntil:"domcontentloaded",timeout:15000});return {url:page.url(),title:await page.title()};';break;
   case 'read_text':program=get(op.selector,'text');break;
   case 'inspect_dom':program='return await page.evaluate(()=>{const e=document.querySelector('+q(op.selector)+');return {tag:e.tagName,id:e.id,type:e.type};});';break;
   case 'fill':program='await page.locator('+q(op.selector)+').fill('+q(op.value)+');return true;';break;
   case 'select':program='await page.locator('+q(op.selector)+').selectOption('+q(op.value)+');return true;';break;
   case 'press':program='await page.locator('+q(op.selector)+').press('+q(op.key)+');return true;';break;
   case 'click':program='await page.locator('+q(op.selector)+').click({timeout:5000});return true;';break;
   case 'wait_for':program='await page.locator('+q(op.selector)+').waitFor({state:"visible",timeout:'+op.timeout_ms+'});return true;';break;
   case 'assert':program=get(op.selector,op.property);break;
   case 'screenshot':program='await page.screenshot({path:"fixture.png"});return true;';break;
  }
  o=run(program);
  if(op.type==='assert')assert.equal(o.result,op.equals);
  if(op.type==='navigate'){assert.equal(o.result.url,'http://127.0.0.1:18765/');assert.equal(o.result.title,'Omega Webcmd controlled fixture');}
  if(op.type==='read_text')assert.equal(o.result,'Omega fixture');
  if(op.type==='inspect_dom')assert.deepEqual(o.result,{tag:'INPUT',id:'name',type:'text'});
  if(op.type==='screenshot'){
    const a=o.artifacts?.find(x=>x.filename==='fixture.png');assert(a&&a.byteSize>8&&/^[A-Za-z0-9_-]+$/.test(a.artifactId));
    const file=path.join(process.env.WEBCMD_CACHE_DIR||path.join(os.homedir(),'.webcmd','cache'),'browser-run',a.artifactId,'fixture.png');const bytes=fs.readFileSync(file);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes.length,a.byteSize);receipt.screenshot={bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};fs.unlinkSync(file);
  }
  receipt.checks.push({op:op.type,selector:op.selector||null,ok:true,result:op.type==='screenshot'?receipt.screenshot:o.result});
 }
}finally{
 if(session){const c=call(['--profile',profile,'session','close',session]);assert(/closed:\s*true/.test(c));receipt.session_closed=true;receipt.checks.push({op:'close',ok:true});}
 if(fixture)fixture.kill();
 console.log('V2_FIXTURE_RECEIPT='+JSON.stringify(receipt));
}
assert.equal(receipt.checks.length,tested.operations.length);assert(receipt.session_closed);
