import assert from 'node:assert/strict';
export const allowedHosts=new Set(['example.org','www.example.org','example.com','www.example.com','iana.org','www.iana.org','lipedavila.github.io']);
export function safeUrl(raw) {
  assert.equal(typeof raw,'string'); assert(raw.length<=256);
  const u=new URL(raw);
  assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&allowedHosts.has(u.hostname),'Only approved public HTTPS test hosts, no credentials/query/fragment');
  return u.href;
}
export function validate(x) {
  assert(x&&typeof x==='object'&&!Array.isArray(x));
  assert.deepEqual(Object.keys(x).sort(),['operation','selector','task_id','url']);
  assert(typeof x.task_id==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(x.task_id));
  assert(['read_text','click_link'].includes(x.operation));
  assert((x.operation==='click_link'?['a[href]']:['body','h1','title','a[href]']).includes(x.selector));
  return {...x,url:safeUrl(x.url)};
}
