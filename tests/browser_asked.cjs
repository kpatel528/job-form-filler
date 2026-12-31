// Pasting a description when the website can't write the resume itself: it hands the job to the Mac, and this page waits for it.
const { chromium } = require("playwright"), assert = require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch();
 const open=async(mac)=>{
  const p=await browser.newPage();p.setDefaultTimeout(5000);p.errors=[];p.on("pageerror",e=>p.errors.push(e.message));
  await p.route("**/*",r=>{const f=new URL(r.request().url()).pathname.slice(1);return /^(lib\/)?[a-z]+\.(html|css|js)$/.test(f)?r.fulfill({path:f}):r.abort();});
  await p.addInitScript((mac)=>{
    // The page's own clock, a hundred times faster.
    window.Worker=class{postMessage([id,ms]){setTimeout(()=>this.onmessage({data:id}),ms/100)}};
    const event={addListener(){}}, area=s=>({get:async k=>Object.fromEntries([k].flat().map(k=>[k,JSON.parse(s.getItem(k)||"null")??undefined])),set:async v=>Object.keys(v).forEach(k=>s.setItem(k,JSON.stringify(v[k]))),remove:async k=>[k].flat().forEach(k=>s.removeItem(k))});
    window.asked=[];window.calls=[];
    window.chrome={storage:{local:area(localStorage),session:area(sessionStorage),onChanged:event},notifications:{onClicked:event,clear(){},create(){}},
      permissions:{request:async o=>{asked.push(o.origins);return mac.allow},contains:async()=>mac.allow},
      tabs:{onActivated:event,onRemoved:event,get:async()=>null},windows:{onFocusChanged:event},webNavigation:{onCreatedNavigationTarget:event},runtime:{onMessage:event}};
    chrome.storage.local.set({radar:{url:"https://test.invalid",key:"synthetic"},profile:{basics:{firstName:"Sam"}}});
    const job={id:7,company:"Example",title:"Developer Intern",locations:["Toronto, ON"],board:true,url:"https://www.linkedin.com/jobs/view/1",posted_at:new Date().toISOString()};
    let polls=0,rung=false,given=false;
    window.fetch=async(url,o={})=>{
      calls.push({url,method:o.method,auth:o.headers?.Authorization,body:o.body});
      if(url.startsWith("http://127.0.0.1")){ if(mac.off) throw TypeError("refused"); rung=true; return Response.json({ok:true}); }
      if(url.endsWith("/api/ext/resume")){ if(given) return Response.json({pdf_doc_id:5,name:"Made.pdf",reused:true,...(mac.letter?{papers:{asks:{letter:true},letter:null}}:{})}); if(mac.money) return Response.json({detail:"Monthly limit"},{status:402}); return Response.json({detail:{waiting:true,message:"Your description is saved. Your Mac writes it."}},{status:402}); }
      if(url.endsWith("/resolve")) return Response.json({url:job.url,site:"linkedin.com",board:true,jd:""});
      if(url.endsWith("/papers/5/cover-letter")) return Response.json({detail:{waiting:true,job:7,message:"Your Mac writes this cover letter."}},{status:402});
      if(url.endsWith("/papers/5")) return Response.json({letter:{id:6,name:"Letter.pdf"}});
      if(url.includes("/asked/7")){ polls++; if(!rung) return Response.json({state:"waiting"}); if(mac.fails) return Response.json({state:"failed"}); if(polls>12) given=true; return Response.json({state:given?"ready":"building"}); }
      if(url.includes("/resume/5")) return new Response(new Uint8Array([37,80,68,70]));
      return Response.json({jobs:url.includes("queue?")?[job]:[]});
    };
  },mac);
  await p.goto("https://fixture.test/queue.html");
  await p.locator("#list input[type=checkbox]").check();await p.locator("#start").click(); // a job board: you open it yourself
  await p.locator("#boards").getByText("Paste description",{exact:true}).click();
  return p;
 };
 const build=async(p,text)=>{await p.locator("#boards textarea").fill(text);await p.locator("#boards").getByText("Build resume",{exact:true}).click();};
 const JD="We need an intern who writes Python and SQL. ".repeat(10), to=(p,s)=>p.evaluate(s=>calls.filter(c=>c.url.includes(s)),s);
 try {
  // The Mac is on: it is tapped once, without the key or the description, and the resume arrives by itself, however long it takes.
  let p=await open({allow:true});
  await build(p,"Too short");await p.getByText(/too short/).waitFor();assert.equal((await to(p,"/resume")).length,0);
  await build(p,JD);await p.getByText(/Resume ready: Made.pdf/).first().waitFor();
  const taps=await to(p,"127.0.0.1");assert.equal(taps.length,1);assert.equal(taps[0].auth,undefined);assert.equal(taps[0].body,undefined);
  assert.deepEqual(await p.evaluate(()=>asked),[["http://127.0.0.1/*"]]);
  assert.equal(JSON.parse((await to(p,"/api/ext/resume"))[0].body).jd,JD.trim());assert.deepEqual(p.errors,[]);await p.close();
  // The Mac is off, or you said no to the permission: it says so soon, and doesn't wait for ever.
  for(const mac of [{allow:true,off:true},{allow:false}]){
    p=await open(mac);await build(p,JD);await p.locator("#boards").getByText(/Your description is saved/).waitFor();
    assert.equal((await to(p,"127.0.0.1")).length,mac.allow?1:0);assert.ok((await to(p,"/asked/")).length<=7);assert.deepEqual(p.errors,[]);
    // Your text is still there for the next try, and once the Mac has made it, that try gets it.
    await p.locator("#boards").getByText("Paste description",{exact:true}).click();assert.equal(await p.locator("#boards textarea").inputValue(),JD.trim());await p.close();
  }
  // The posting also asks for a letter, which the website refuses too: the Mac writes it, and this page fetches it when it's there.
  p=await open({allow:true,letter:true});await build(p,JD);await p.getByText(/Resume ready: Made.pdf/).first().waitFor();
  await p.waitForFunction(()=>calls.some(c=>c.url.endsWith("/papers/5")));assert.equal((await to(p,"/cover-letter")).length,1);assert.equal(await p.evaluate(()=>localStorage.askMac),undefined);await p.close();
  // Without the permission it is noted, and the next Start asks for it, once.
  p=await open({allow:false});await build(p,JD);await p.locator("#boards").getByText(/Your description is saved/).waitFor();assert.equal(await p.evaluate(()=>localStorage.askMac),"true");
  await p.evaluate(()=>{window.asked.length=0;sessionStorage.clear();});await p.reload();await p.locator("#list input[type=checkbox]").check();
  await p.locator("#start").click();await p.locator("#boards").getByText("Paste description",{exact:true}).waitFor();assert.equal(await p.evaluate(()=>asked.length),1);
  assert.equal(await p.evaluate(()=>localStorage.askMac),undefined);await p.close();
  // It couldn't be made, and a refusal about something else: told as they are, and the Mac isn't bothered with the second.
  p=await open({allow:true,fails:true});await build(p,JD);await p.locator("#boards").getByText(/couldn't make this resume/).waitFor();await p.close();
  p=await open({allow:true,money:true});await build(p,JD);await p.locator("#boards").getByText(/Monthly limit/).waitFor();
  assert.equal((await to(p,"127.0.0.1")).length,0);assert.equal((await to(p,"/asked/")).length,0);await p.close();
  console.log("Handing a pasted description to the Mac passed");
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
