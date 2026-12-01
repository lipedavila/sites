import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {validate,safeUrl} from './validate.mjs';
const task=validate(JSON.parse(process.env.REQUEST_JSON));
const cli='webcmd';
const cmd=(args,input)=>{
  const p=spawnSync(cli,args,{input,encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024});
  if(p.status!==0)throw new Error('Webcmd command failed: '+args.slice(0,2).join(' ')+': '+(p.stderr||p.stdout||'').slice(0,500));
  return p.stdout;
};
const call=(args,program)=>{const result=JSON.parse(cmd(args,program));assert(result.ok===true,'Browser result not ok');return result.result;};
const profile='omega-public';
let session, receipt;
try{
  const version=cmd(['--version']).trim(); assert.equal(version,'0.8.4');
  const chrome=process.env.BROWSER;
  assert(chrome);
  cmd(['setup','--browser',chrome]);
  // Retry only the read-only pre-session connectivity probe, never a browser action.
  let doctor;
  for(let attempt=1;attempt<=3;attempt++){
    try {
      doctor=cmd(['doctor']);
      assert(doctor.includes('Everything looks good!'));
      break;
    } catch(error) {
      if(attempt===3||!/Connectivity|connectivity|timed out/i.test(String(error)))throw error;
      console.warn('WEBCMD_DOCTOR_TRANSIENT attempt='+attempt);
      await new Promise(resolve=>setTimeout(resolve,2000*attempt));
    }
  }
  console.log(doctor);
  cmd(['profile','create',profile]);
  session=JSON.parse(cmd(['--profile',profile,'session','create','omega-task','-f','json'])).id;
  assert(typeof session==='string'&&/^[A-Za-z0-9_-]+$/.test(session));
  cmd(['site','memory','context',task.url,'--task-id',task.task_id,'-f','json']);
  const run=['--profile',profile,'--session',session,'browser','run','--stdin','--no-snapshot-diff','-f','json'];
  const base=call(run,'await page.goto('+JSON.stringify(task.url)+',{waitUntil:"domcontentloaded",timeout:15000}); return await page.evaluate(()=>({url:location.href,title:document.title,body:document.body?.innerText?.slice(0,1000)||""}));');
  safeUrl(base.url);assert(base.body.length>0);
  let result;
  if(task.operation==='click_link'){
    const before=call(run,'return await page.evaluate(()=>{const a=document.querySelectorAll("a[href]");return {count:a.length,href:a[0]?.href,text:a[0]?.innerText,target:a[0]?.target,download:a[0]?.hasAttribute("download")};});');
    assert.equal(before.count,1,'Ambiguous link');safeUrl(before.href);
    assert(!before.download&&(!before.target||before.target==='_self'),'Only same-tab navigation links');
    const clicked=call(run,'const link=page.locator("a[href]");if(await link.getAttribute("href")===null)throw new Error("Missing link");await link.click({timeout:8000});return {url:page.url(),title:await page.title()};');
    safeUrl(clicked.url);
    const after=call(run,'return await page.evaluate(()=>({url:location.href,title:document.title,body:document.body?.innerText?.slice(0,1000)||""}));');
    safeUrl(after.url);assert(after.body.length>0&&after.url!==base.url,'No verified navigation');
    result={before_url:base.url,link:before.text,final_url:after.url,title:after.title,text_excerpt:after.body};
  } else {
    const target=call(run,'return await page.evaluate(()=>({url:location.href,title:document.title,text:document.querySelector('+JSON.stringify(task.selector)+')?.textContent?.trim().slice(0,1000)||""}));');
    safeUrl(target.url);assert(target.text.length>0);
    result={final_url:target.url,title:target.title,text_excerpt:target.text};
  }
  receipt={ok:true,task_id:task.task_id,operation:task.operation,engine:'@agentrhq/webcmd',version,session_id:session,run_id:process.env.GITHUB_RUN_ID,job:process.env.GITHUB_JOB,runner:process.env.RUNNER_NAME,cache_hit:process.env.RUNTIME_CACHE_HIT==='true',...result};
} finally {
  if(session){
    const close=cmd(['--profile',profile,'session','close',session]);
    assert(/closed:\s*true/.test(close),'Session closure not verified');
    if(receipt)receipt.session_closed=true;
  }
}
assert(receipt?.session_closed);
fs.writeFileSync(process.env.RUNNER_TEMP+'/omega-webcmd-result.json',JSON.stringify(receipt));
console.log('OMEGA_RESULT_JSON='+JSON.stringify(receipt));
