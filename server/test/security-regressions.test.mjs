import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, publicPageUrl, publicLookup, readPageBody, fetchPublicPage } from '../src/public-web.js';
import { conversationGate } from '../src/conversation-limits.js';

test('SSRF: bloquea IPv4 privada, IPv6 mapeada, loopback, link-local y credenciales', () => {
  for (const ip of ['127.0.0.1','10.0.0.1','172.16.0.1','192.168.1.1','169.254.169.254','100.64.0.1','0.0.0.0','224.0.0.1','::1','fe80::1','fc00::1','::ffff:192.168.1.1','::ffff:a00:1']) assert.equal(isPublicAddress(ip),false,ip);
  assert.equal(isPublicAddress('1.1.1.1'),true);
  for (const url of ['file:///etc/passwd','http://127.1','http://2130706433','http://[::ffff:c0a8:101]','https://user:pass@example.com']) assert.throws(()=>publicPageUrl(url));
});
test('SSRF: verifica todo el conjunto DNS en el lookup del socket y rechaza un cambio privado', async () => {
  let calls=0;
  const lookup=publicLookup(async()=> ++calls === 1 ? [{address:'1.1.1.1',family:4}] : [{address:'192.168.1.1',family:4}]);
  const resolve=()=>new Promise((yes,no)=>lookup('fixture.example',{all:true},(error,records)=>error?no(error):yes(records)));
  assert.deepEqual(await resolve(),[{address:'1.1.1.1',family:4}]); await assert.rejects(resolve(),/pública/);
  const mixed=publicLookup(async()=>[{address:'1.1.1.1',family:4},{address:'::ffff:10.0.0.1',family:6}]);
  await assert.rejects(new Promise((yes,no)=>mixed('fixture.example',{},e=>e?no(e):yes())),/pública/);
});
test('SSRF: el cliente HTTP real usa el lookup protegido, sin conectar a destinos internos', async () => {
  let lookups=0;
  await assert.rejects(fetchPublicPage('http://fixture.example',{resolve:async()=>{lookups++;return [{address:'127.0.0.1',family:4}];}}));
  assert.equal(lookups,1);
});
test('SSRF: una redirección interna se rechaza antes de la segunda petición', async () => {
  let calls=0;
  await assert.rejects(fetchPublicPage('https://fixture.example',{request:async(_url,options)=>{calls++;assert.equal(options.redirect,'manual');assert.ok(options.dispatcher);return new Response('',{status:302,headers:{location:'http://[::ffff:192.168.1.1]/'}});}}));
  assert.equal(calls,1);
});
test('descarga: rechaza Content-Length excesivo sin leer el cuerpo', async () => {
  let read=false,cancel=false;
  const response={headers:new Headers({'content-length':'500000000'}),body:{getReader(){read=true;throw new Error('No debe leerse');},async cancel(){cancel=true;}}};
  await assert.rejects(readPageBody(response),e=>e.status===413);assert.equal(read,false);assert.equal(cancel,true);
});
test('descarga: cuenta bytes del stream aunque falte o mienta Content-Length, y cancela', async () => {
  for(const headers of [{},{'content-length':'1'}]){
    let cancelled=false,pulls=0;
    const response=new Response(new ReadableStream({pull(c){pulls++;c.enqueue(new Uint8Array(16));},cancel(){cancelled=true;}}),{headers});
    await assert.rejects(readPageBody(response,20),e=>e.status===413);assert.equal(cancelled,true);assert.ok(pulls<=3);
  }
  assert.equal(await readPageBody(new Response('á café'),100),'á café');
});
test('conversaciones: reserva slots sin duplicados, respeta topes y libera tras fallo', () => {
  const bot={id:'bot',userId:'owner'},db={bots:[bot],conversations:[]};
  const gate=conversationGate(db,{perBot:1,perAccount:1,total:1,messagesPerAccount:4});
  const first=gate(bot,'s1');assert.equal(db.conversations.length,0);
  assert.throws(()=>gate(bot,'s1'),e=>e.code==='conversation_busy');assert.throws(()=>gate(bot,'s2'),e=>e.code==='conversation_limit');
  first.release();const retry=gate(bot,'s2');retry.release();assert.equal(db.conversations.length,0);
  db.conversations.push({botId:'bot',sessionId:'s1',messages:[{},{}]});
  const existing=gate(bot,'s1');assert.ok(existing.existing);existing.release();assert.throws(()=>gate(bot,'s2'));
  db.conversations[0].messages.push({},{});assert.throws(()=>gate(bot,'s1'),e=>e.code==='conversation_limit');
});
test('conversaciones: comparte límites entre bots de la cuenta y cuenta pendientes globales',()=>{
  const a={id:'a',userId:'u'},b={id:'b',userId:'u'},c={id:'c',userId:'v'},db={bots:[a,b,c],conversations:[]};
  const gate=conversationGate(db,{perBot:10,perAccount:1,total:2,messagesPerAccount:10});
  const first=gate(a,'one');assert.throws(()=>gate(b,'two'));const other=gate(c,'three');assert.throws(()=>gate(c,'four'));first.release();other.release();
});
test('HTTP: saldo agotado y proveedor fallido no crean conversaciones; una respuesta válida sí',async()=>{
  const fs=await import('node:fs/promises'),path=await import('node:path');
  const serverRoot=new URL('../',import.meta.url);const directory=await fs.mkdtemp(new URL('.test-data-security-',serverRoot));
  Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'',DATA_DIR:directory,JWT_SECRET:'isolated-regression-signing-secret-123456',AUTH_PROVIDER:'local',PUBLIC_URL:'http://localhost:4000',LLM_PROVIDER:'groq',GROQ_API_KEY:''});
  const {db}=await import('../src/db.js');const {config}=await import('../src/config.js');
  const {default:express}=await import('express');const{default:routes}=await import('../src/routes/public.js');const app=express();app.use(express.json());app.use('/api/public',routes);
  const bot={id:'test-bot',userId:'u',allowedDomains:['fixture.example'],strictMode:false};db.bots.push(bot);db.wallets.push({userId:'u',balance:0,used:0});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const send=async(i)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api/public/bots/test-bot/chat`,{method:'POST',headers:{Origin:'https://fixture.example','Content-Type':'application/json'},body:JSON.stringify({sessionId:'security-session-'+i,message:'dato no cargado'})});await r.text();return r.status;};
  try{
    assert.deepEqual(await Promise.all([send(1),send(2),send(3)]),[429,429,429]);assert.equal(db.conversations.length,0);
    db.wallets[0].balance=1;assert.equal(await send(4),502);assert.equal(db.conversations.length,0);assert.equal(db.wallets[0].balance,1);
    bot.strictMode=true;bot.fallbackMessage='No tengo ese dato.';assert.equal(await send(5),200);assert.equal(db.conversations.length,1);assert.equal(db.conversations[0].messages.length,2);
    const persisted=JSON.parse(await fs.readFile(path.join(directory,'db.json'),'utf8'));assert.equal(persisted.conversations.length,1);
  }finally{await new Promise(r=>server.close(r));const real=await fs.realpath(directory);const root=await fs.realpath(serverRoot);if(!real.startsWith(root+path.sep+'.test-data-security-'))throw new Error('Ruta de pruebas inválida');await fs.rm(real,{recursive:true});}
});
