// A job whose description isn't read by itself: a short link that forwards to a site you haven't allowed yet, the paste box on any
// job without a resume, the progress bar, and the same box in the panel on the job's own page.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("fs");
(async()=>{
 const browser=await chromium.launch(), JD="We need an intern who writes Python and SQL every day. ".repeat(14).trim();
 const queue=async(o={})=>{
  const p=await browser.newPage();p.setDefaultTimeout(9000);p.errors=[];p.on("pageerror",e=>p.errors.push(e.message));
  await p.route("**/*",r=>{const f=new URL(r.request().url()).pathname.slice(1);return /^(lib\/)?[a-z]+\.(html|css|js)$/.test(f)?r.fulfill({path:f}):r.abort();});
  await p.addInitScript(([o,JD])=>{
    const Real=window.Worker;window.Worker=class{postMessage([id,ms]){setTimeout(()=>this.onmessage({data:id}),ms>=3000?60:ms/4)}};
    const event={addListener(){}}, area=s=>({get:async k=>Object.fromEntries([k].flat().map(k=>[k,JSON.parse(s.getItem(k)||"null")??undefined])),set:async v=>Object.keys(v).forEach(k=>s.setItem(k,JSON.stringify(v[k]))),remove:async k=>[k].flat().forEach(k=>s.removeItem(k))});
    window.calls=[];window.granted=[];window.heard=[];window.allowed=new Set(["https://go.example.test/*"]);window.tab={id:50,windowId:1,url:"about:blank",status:"loading"};window.polls=0;
    const page=()=>({url:tab.url,sig:"s",key:"k",title:"Job",status:200,form:false,files:0,fields:0,apply:"Apply now",next:"",submit:"",jd:JD,closed:"",done:false,wall:false,password:false});
    window.chrome={storage:{local:area(localStorage),session:area(sessionStorage),onChanged:event},notifications:{onClicked:event,clear(){},create(){}},
      permissions:{request:async x=>{granted.push(...x.origins);x.origins.forEach(y=>allowed.add(y));return true},contains:async x=>x.origins.every(y=>allowed.has(y))},
      tabs:{onActivated:event,onRemoved:event,get:async()=>({...tab}),query:async()=>[],update:async()=>tab,getCurrent:async()=>({id:1,windowId:1}),create:async()=>tab},
      windows:{onFocusChanged:event,getLastFocused:async()=>({}),update:async()=>{},create:async({url})=>{tab.url=url;setTimeout(()=>{tab.url=o.stay?url:o.to||"https://careers.example.test/job";tab.status="complete"},150);return{id:1,tabs:[tab]}}},
      scripting:{executeScript:async({func,args})=>{
        if(!o.account) return[{frameId:0,documentId:"d",result:page()}];
        const src=String(func||""), done=x=>[{frameId:0,documentId:"d",result:x}];
        if(src.includes("choose(")){(window.chosen??=[]).push(args[0].email);return done(true);}
        if(args?.[0]?.auto){window.filled=(window.filled||0)+1;return done({needs:[],left:[],filled:5,fields:5,terms:1,agreed:[],resumeBox:true,resumeOn:true,attachedDoc:5,page:"Form"});}
        return done({...page(),form:true,account:true,fields:20,files:1,apply:"",submit:"Apply"});}},webNavigation:{onCreatedNavigationTarget:event,getAllFrames:async()=>[{frameId:0,documentId:'d',url:tab.url}]},
      runtime:{id:"x",onMessage:{addListener:f=>heard.push(f)},sendMessage:async()=>{},getManifest:()=>({version:"0"})}};
    window.tellQueue=(m,from)=>{let got="none";heard.forEach(f=>f(m,from,v=>{got=v}));return got;};
    if(o.login) chrome.storage.session.set({login:o.login});if(o.to) allowed.add(new URL(o.to).origin+"/*");
    chrome.storage.local.set({radar:{url:"https://test.invalid",key:"synthetic"},profile:{basics:{firstName:"Sam"}}});
    const at=new Date().toISOString(),job={id:7,company:"Example",title:"Developer Intern",url:"https://go.example.test/a",posted_at:at},other={id:8,company:"Birch",title:"Data Intern",url:"https://go.example.test/b",posted_at:at};
    let left=o.fail?1:0;window.hold=!!o.hold;
    window.fetch=async(url,x={})=>{
      calls.push({url,body:x.body&&JSON.parse(x.body)});
      if(url.startsWith("http://127.0.0.1")) return Response.json({ok:true});
      if(url.endsWith("/api/ext/resume")){ if(left-->0) return Response.json({detail:"The resume didn't come out as one clean page."},{status:422}); if(window.hold) return Response.json({detail:{waiting:true,message:"Saved."}},{status:402}); return Response.json({pdf_doc_id:5,name:"Made.pdf"}); }
      if(url.includes("/asked/")) return Response.json({state:window.hold?"building":"ready"});
      if(url.endsWith("/resolve")) return Response.json({url:job.url,site:"go.example.test",board:false,jd:""});
      if(url.includes("/resume/5")) return new Response(new Uint8Array([37,80,68,70]));
      return Response.json({jobs:url.includes("queue?")?[job,other]:[]});
    };
  },[o,JD]);
  await p.goto("https://fixture.test/queue.html");await p.locator("#list input[type=checkbox]").first().waitFor();return p;
 };
 const made=p=>p.evaluate(()=>calls.filter(c=>c.url.endsWith("/api/ext/resume")).map(c=>c.body)), line=(p,t)=>p.locator("li",{hasText:t});
 const press=(l,name)=>l.getByRole("button",{name,exact:true}).click();
 try {
  // The short link forwards to a site you haven't allowed: you're asked about it, and then the description is read and the resume built.
  let p=await queue();
  await p.locator("#mode").selectOption("resume");await line(p,"Developer Intern").locator("input").check();await p.locator("#start").click();
  await p.locator("#needs").getByText(/Check this new employer address.*careers\.example\.test/).waitFor();
  assert.deepEqual(await made(p),[]);assert.equal(await p.getByText(/never finished loading/).count(),0);
  await line(p,"Developer Intern").getByRole("button",{name:"Paste description"}).waitFor(); // or paste it, if you'd rather not allow it
  await press(p.locator("#needs"),"Allow careers.example.test");
  await p.locator("#list").getByText("Resume built").waitFor();
  assert.equal((await made(p))[0].jd,JD);assert.equal((await made(p))[0].job_id,7);assert.ok((await p.evaluate(()=>granted)).includes("https://careers.example.test/*"));
  assert.deepEqual(p.errors,[]);await p.close();

  // A form that makes your account on the same page is filled, not signed in to. The password goes only to a known application system.
  for(const [to,login,chosen] of [["https://career2.successfactors.eu/job",{email:"jobs@example.test",password:"Made-up-9"},["jobs@example.test"]],["https://career2.successfactors.eu/job",null,[]],["https://careers.example.test/job",{email:"jobs@example.test",password:"Made-up-9"},[]]]){ // leak-ok: made up
    p=await queue({account:true,to,login});await line(p,"Developer Intern").locator("input").check();await p.locator("#start").click();await press(p.locator("#needs"),`Allow ${new URL(to).host}`);
    await p.getByText(/Open the terms or privacy link on the page/).first().waitFor();
    assert.deepEqual(await p.evaluate(()=>[filled,window.chosen||[]]),[1,chosen]);assert.equal(await p.getByText(/Sign in or create an account/).count(),0);assert.deepEqual(p.errors,[]);await p.close();
  }

  // Straight from the list: too short is refused, a failure keeps your text and says why, the next try works, and no page is opened.
  p=await queue({fail:true});let l=line(p,"Data Intern");
  await press(l,"Paste description");await l.locator("textarea").fill("Too short");await press(l,"Build resume");await p.getByText(/too short/).waitFor();assert.deepEqual(await made(p),[]);
  await l.locator("textarea").fill(JD);await press(l,"Build resume");await l.getByText(/one clean page/).waitFor();
  await press(l,"Paste description");assert.equal(await l.locator("textarea").inputValue(),JD);await press(l,"Build resume");
  await l.getByText("Resume built").waitFor();await l.getByText(/Resume ready: Made.pdf/).waitFor();
  assert.deepEqual((await made(p)).map(x=>[x.job_id,x.jd]),[[8,JD],[8,JD]]);assert.equal(await l.getByRole("button",{name:"Paste description"}).count(),0);
  await line(p,"Developer Intern").getByText("No resume yet").waitFor(); // the other job is untouched
  assert.equal(await p.evaluate(()=>tab.url),"about:blank");assert.deepEqual(p.errors,[]);await p.close();

  // While the Mac writes: a bar that moves, never says it's done, and never goes back. Then it's gone.
  p=await queue({hold:true});l=line(p,"Data Intern");
  await press(l,"Paste description");await l.locator("textarea").fill(JD);await press(l,"Build resume");
  await l.getByText(/Your Mac is writing the resume/).waitFor();
  const bar=l.getByRole("progressbar",{name:"Progress for Data Intern, Birch"}), seen=[];
  for(let i=0;i<4;i++){seen.push(await bar.evaluate(x=>x.value));await p.waitForTimeout(1050);}
  assert.ok(seen[0]>=30&&seen.at(-1)<=85&&seen.at(-1)>seen[0],String(seen));assert.deepEqual(seen,[...seen].sort((a,b)=>a-b));
  if(process.env.SHOTS){await p.screenshot({path:process.env.SHOTS+"/progress.png",fullPage:true});await p.setViewportSize({width:390,height:800});await p.screenshot({path:process.env.SHOTS+"/progress-phone.png",fullPage:true});}
  await p.evaluate(()=>{window.hold=false;});await l.getByText("Resume built").waitFor();assert.equal(await bar.count(),0);assert.deepEqual(p.errors,[]);await p.close();

  // The panel on the job's page: it hears only about the job opened in its own tab, and only from this extension's code on a web page.
  p=await queue();await p.locator("#mode").selectOption("resume");await line(p,"Developer Intern").locator("input").check();await p.locator("#start").click();
  await p.locator("#needs").getByText(/Check this new employer address/).waitFor();
  const tell=(m,from)=>p.evaluate(([m,from])=>tellQueue(m,from),[m,from]), on=(id,url="https://careers.example.test/job")=>({id:"x",url,tab:{id,url}});
  assert.equal((await tell({type:"jobhere"},on(50))).id,7);assert.deepEqual(await tell({type:"jobhere"},on(51)),{none:true});
  for(const from of [{...on(50),id:"another"},on(50,"https://www.linkedin.com/jobs/view/1")]) assert.equal(await tell({type:"build",jd:JD},from),"none");
  assert.match((await tell({type:"build",jd:"short"},on(50))).error,/too short/);assert.match((await tell({type:"build",jd:{}},on(50))).error,/too short/);
  assert.deepEqual(await tell({type:"build",jd:JD},on(51)),{none:true});assert.deepEqual(await made(p),[]);
  assert.equal((await tell({type:"build",jd:JD},on(50))).busy,true);await tell({type:"build",jd:JD},on(50)); // pressed twice
  await p.waitForFunction(()=>tellQueue({type:"jobhere"},{id:"x",url:"https://careers.example.test/job",tab:{id:50}}).built);
  assert.equal((await made(p)).length,1);await p.waitForTimeout(300);assert.equal((await tell({type:"jobhere"},on(50))).busy,false); // not left as "working"
  await p.locator("#needs").getByText(/Resume ready: Made.pdf/).waitFor();assert.deepEqual(p.errors,[]);await p.close();

  // The panel itself: no queue, no box. With one: the page's description is in it, the bar moves, and the new resume joins the list.
  for(const o of [{none:true},{},{blank:true},{lost:true}]){
    p=await browser.newPage({viewport:{width:900,height:800}});p.setDefaultTimeout(6000);
    await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
    await p.route("**/*",r=>r.fulfill({contentType:"text/html",body:`<!doctype html><title>Data Intern</title><main><h1>Data Intern</h1><p>${o.blank?"Hello":JD}</p><a href="/apply">Apply now</a></main>`}));
    await p.goto("https://careers.example.test/job");
    await p.evaluate(o=>{window.sent=[];window.busy=0;window.done=false;const j=()=>({id:7,title:"Data Intern",company:"Birch",built:done,busy:!!busy&&!done,note:busy?"Your Mac is writing the resume.":"",pct:Math.min(80,30+busy*10)});
      window.chrome={runtime:{id:"x",sendMessage:async m=>{sent.push(m);
        if(m.type==="resumes")return{value:done?[{id:9,name:"Birch_Resume.pdf",company:"Birch",title:"Data Intern",job_id:7,at:new Date().toISOString()}]:[]};
        if(m.type==="jobhere"){if(o.none)return undefined;if(busy)busy++;if(o.lost&&busy>2)return undefined;if(busy>3)done=true;return j();}
        if(m.type==="build"){busy=1;return j();}
        if(m.type==="papers")return{value:{asks:{},skills:[]}};return{};}}};},o);
    for(const path of ["lib/match.js","lib/page.js","fill.js"]) await p.addScriptTag({path});
    await p.evaluate(()=>{__jobFormFiller.showEmpty();});
    const box=p.getByLabel("Job description"), go=p.getByRole("button",{name:"Build resume"});
    if(o.none){await p.getByText(/No resumes yet/).waitFor();await p.waitForTimeout(200);assert.equal(await box.isVisible(),false);assert.equal(await p.evaluate(()=>sent.some(m=>m.type==="build")),false);await p.close();continue;}
    await box.waitFor();
    if(o.blank){assert.equal(await box.inputValue(),"");await go.click();await p.getByText(/too short/).waitFor();assert.equal(await p.evaluate(()=>sent.some(m=>m.type==="build")),false);await box.fill(JD);}
    else assert.ok((await box.inputValue()).includes(JD));
    if(process.env.SHOTS&&!o.blank&&!o.lost) await p.screenshot({path:process.env.SHOTS+"/panel-box.png"});
    await go.click();await p.getByRole("progressbar",{name:"Progress of your resume"}).waitFor();assert.equal(await box.isVisible(),false);
    if(process.env.SHOTS&&!o.blank&&!o.lost) await p.screenshot({path:process.env.SHOTS+"/panel-bar.png"});
    if(o.lost){await p.getByText(/lost touch with the apply list/).waitFor();assert.equal(await p.evaluate(()=>sent.filter(m=>m.type==="build").length),1);await p.close();continue;}
    await p.getByText("Your resume is ready").waitFor();await p.getByText(/Birch_Resume/).first().waitFor();
    if(process.env.SHOTS&&!o.blank) await p.screenshot({path:process.env.SHOTS+"/panel-ready.png"});
    assert.ok(await p.evaluate(J=>sent.find(m=>m.type==="build").jd.includes(J),JD));await p.close();
  }
  console.log("Reading, pasting and progress passed");
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
