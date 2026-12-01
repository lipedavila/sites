import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {validate} from './validate.mjs';
let tasks=[];
if(process.env.REQUEST_JSON){
 const input=JSON.parse(process.env.REQUEST_JSON);
 if(input.target_url){
   assert(['read_text','click_link'].includes(input.action_mode),'Unsupported public operation');
   tasks=[validate({task_id:input.task_id,url:input.target_url,operation:input.action_mode,selector:input.selector|| (input.action_mode==='click_link'?'a[href]':'body')})];
 }else tasks=[validate(input)];
}else if(process.env.BEFORE&&/^[0-9a-f]{40}$/.test(process.env.BEFORE)&&!/^0+$/.test(process.env.BEFORE)){
 const paths=execFileSync('git',['diff','--name-only','--diff-filter=A',process.env.BEFORE,process.env.GITHUB_SHA],{encoding:'utf8'}).split('\n').filter(p=>/^omega-webcmd\/requests\/[A-Za-z0-9_-]{1,48}\.json$/.test(p));
 assert(paths.length<=2,'At most two requests per push');
 tasks=paths.map(p=>{const x=validate(JSON.parse(fs.readFileSync(p,'utf8')));assert.equal(p,'omega-webcmd/requests/'+x.task_id+'.json');return x;});
}
assert.equal(new Set(tasks.map(x=>x.task_id)).size,tasks.length);
fs.appendFileSync(process.env.GITHUB_OUTPUT,'matrix='+JSON.stringify({include:tasks})+'\ncount='+tasks.length+'\n');
console.log('Validated requests:',tasks.map(t=>t.task_id));
