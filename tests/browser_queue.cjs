// Chromium fixture for queue state, with virtual tabs and no Job Radar connection.
const { chromium } = require("playwright"), assert = require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch();
 try {
  const p=await browser.newPage();p.setDefaultTimeout(4500);
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/*",r=>{
    const file=new URL(r.request().url()).pathname.slice(1);
    return /^(lib\/)?[a-z]+\.(html|css|js)$/.test(file)?r.fulfill({path:file}):r.abort();
  });
  await p.addInitScript(()=>{
    const event={addListener(){}};
    const area=(store)=>({
      get: async keys=>Object.fromEntries([keys].flat().map(k=>[k,JSON.parse(store.getItem(k)||"null")??undefined])),
      set: async values=>Object.keys(values).forEach(k=>store.setItem(k,JSON.stringify(values[k]))),
      remove: async keys=>[keys].flat().forEach(k=>store.removeItem(k))
    });
    const job=window.job={id:7,company:"Example",title:"Developer Intern",locations:["Toronto, ON"],url:"https://jobs.example.test/11111",posted_at:new Date().toISOString()};
    window.chrome={storage:{local:area(localStorage),session:area(sessionStorage),onChanged:event},
      notifications:{onClicked:event,clear(){},create(){}},tabs:{onActivated:event,onRemoved:event,get:async()=>({url:sessionStorage.url||job.url,id:123})},
      windows:{onFocusChanged:event},webNavigation:{onCreatedNavigationTarget:event},runtime:{onMessage:event}};
    chrome.storage.local.set({radar:{url:"https://test.invalid",key:"synthetic"}});
    window.fetch=async(url,opts)=>{
      if(window.fail) throw Error("offline");
      if(url.endsWith("/outcome") && sessionStorage.conflict) return Response.json({detail:"Already applied"},{status:409});
      if(url.endsWith("/outcome"))localStorage.outcome=JSON.parse(opts.body).outcome;
      return Response.json({jobs:url.includes("queue?")&&!localStorage.outcome?[job]:[]});
    };
  });
  await p.goto("https://fixture.test/queue.html");
  await p.locator("#all").click();
  assert.equal(await p.locator("#start").isEnabled(),true);
  if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/Queue.png"});
  // Your own posted range: hides what is older, is kept for next time, and an impossible number filters nothing.
  await p.evaluate(()=>{job.posted_at=new Date(Date.now()-30*36e5).toISOString()});
  await p.locator("#refresh").click();
  const jobs=()=>p.locator("#list input[type=checkbox]").count(), until=async n=>{for(let i=0;i<40&&await jobs()!==n;i++)await p.waitForTimeout(50);assert.equal(await jobs(),n);};
  await p.locator("#posted").selectOption("1");await until(0);
  await p.locator("#posted").selectOption("own");await p.locator("#ownN").fill("29");await until(0);
  await p.locator("#ownN").fill("31");await until(1);
  if(process.env.SHOTS) await p.locator("#s-list").screenshot({path:process.env.SHOTS+"/queue-own.png"});
  await p.locator("#ownN").fill("");await until(1);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.posted)),"31h");
  await p.locator("#ownN").fill("1");await until(0);await p.locator("#ownUnit").selectOption("d");await until(0);
  await p.locator("#ownN").fill("2");await until(1);
  await p.reload();await p.locator("#ownN").waitFor();
  assert.deepEqual([await p.locator("#ownN").inputValue(),await p.locator("#ownUnit").inputValue()],["2","d"]);
  await p.locator("#posted").selectOption("");assert.equal(await p.locator("#ownN").isVisible(),false);
  await p.evaluate(()=>window.fail=true);
  await p.locator("#refresh").click();
  await p.getByText(/Refresh successfully/).waitFor();
  assert.equal(await p.locator("#start").isDisabled(),true);
  await p.evaluate(()=>{sessionStorage.checkpoint=JSON.stringify({account:JSON.parse(localStorage.list).who,tabs:[{id:7,tab:123,checkUrl:"https://jobs.example.test/11111"}]});});
  await p.reload();await p.getByText(/Recovered after reload/).waitFor();
  await p.evaluate(()=>sessionStorage.url="https://jobs.example.test/22222");
  await p.reload();await p.locator("#list input").waitFor();
  assert.equal(await p.locator("#needs button").count(),0);
  await p.evaluate(()=>window.fail=true);
  await p.locator("#list").getByText("I applied",{exact:true}).click();
  await p.getByText(/Not confirmed/).first().waitFor();
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.pending)[7].body.outcome),"applied");
  await p.reload();await p.getByText(/Connected to Job Radar/).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.outcome),"applied");
  await p.evaluate(()=>{
    sessionStorage.conflict="true";
    localStorage.pending=JSON.stringify({7:{account:JSON.parse(localStorage.list).who,body:{job_id:7,outcome:"ready"}}});
    delete localStorage.outcome;
  });
  await p.reload();await p.getByText(/Check Pipeline/).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.pending),"{}");
  await p.locator("#all").click();
  assert.equal(await p.locator("#start").isEnabled(),true);
  assert.deepEqual(errors,[]);
  console.log("Queue refresh, recovery, tab mismatch, offline replay passed");
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
