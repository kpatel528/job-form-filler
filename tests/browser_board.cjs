// A job board's resume form: a whole profile, entries it can add, and notes in an editor. Offline, for a made-up person.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs");
(async()=>{
 const browser=await chromium.launch(), body=fs.readFileSync("tests/pages/board.html","utf8"), shot=process.env.SHOTS, year=new Date().getFullYear();
 const FULL={basics:{firstName:"Sam",lastName:"Lee",email:"sam@example.test",city:"Toronto",province:"ON",country:"Canada"},answers:{student:"yes"},
  experience:[{title:"Data Intern",company:"Birch Labs",start:"2025-05",end:"2025-08",description:"Built reports.\nFixed <b> & tests.",isJob:true},{title:"Lead",company:"School Project",start:"2025-01",isJob:false},{title:"Cashier",company:"Corner Shop",start:"2024-05",end:"2024-08",description:"Served people.",isJob:true}],
  education:[{school:"Maple College",degree:"Bachelor of Engineering",field:"Software Engineering",start:"2024-09",end:`${year+2}-04`}]};
 const open=async(profile,query="",before)=>{
  const p=await browser.newPage({viewport:{width:1100,height:1250}});p.setDefaultTimeout(6000);p.errors=[];p.on("pageerror",e=>p.errors.push(e.message));
  await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
  await p.route("**/*",r=>r.fulfill({contentType:"text/html",body}));await p.goto("https://board.example.test/post"+query);if(before) await p.evaluate(before);
  for(const path of ["lib/match.js","fill.js"]) await p.addScriptTag({path});
  p.out=await p.evaluate((profile)=>{window.learned=[];window.chrome={runtime:{id:"x",sendMessage:async m=>{if(m.type==="remember")learned.push(...m.answers);return m.type==="details"?{profile,resumes:[],saved:[]}:m.type==="resumes"?{value:[]}:{}}}};return __jobFormFiller.run();},profile);
  await p.waitForTimeout(250);p.got=()=>p.evaluate(()=>got());return p;
 };
 const EDU=["Maple College","Bachelor of Engineering, Software Engineering",`Sep 2024 - Apr ${year+2}`,`Expected graduation: April ${year+2}`];
 const JOBS=[["Birch Labs","Data Intern","May 2025 - Aug 2025","Built reports.<br>Fixed &lt;b&gt; &amp; tests."],["Corner Shop","Cashier","May 2024 - Aug 2024","Served people."]];
 try{
  let p=await open(FULL),g=await p.got();
  assert.deepEqual(g.gen,["Ontario","IT/Software","English","Bachelor's Degree","Less than 1 year","Internship"]);
  assert.deepEqual(g.rows,[[EDU],JOBS]);assert.deepEqual(await p.evaluate(()=>pressed),["job"]);assert.deepEqual(p.out.needs,[]);
  for(const t of ["Where you'd like to work. Please check it","Worked out from your jobs' dates: 8 months. Please check it","You haven't finished this one yet. Please check it's what they mean"]) await p.getByText(t).waitFor();
  if(shot) await p.screenshot({path:shot+"/board.png",fullPage:true});
  // Again: nothing doubles, a deleted entry stays deleted, and your own words stay.
  await p.locator(".del").nth(1).click();await p.locator("#job iframe").first().contentFrame().locator("body").fill("My own words");
  await p.getByRole("button",{name:"Fill again"}).click();await p.waitForTimeout(900);g=await p.got();
  assert.equal(g.rows[1].length,1);assert.equal(g.rows[1][0][3],"My own words");assert.deepEqual(await p.evaluate(()=>pressed),["job","delete"]);assert.deepEqual(p.errors,[]);await p.close();
  // Your own saved choices win over anything worked out.
  p=await open({...FULL,answers:{student:"yes",jobCategory:"Engineering",jobLevel:"Entry level",yearsExperience:"4",prefLocations:"Calgary, AB; Alberta",commLanguage:"French"}});
  assert.deepEqual((await p.got()).gen,["Alberta","Engineering","French","Bachelor's Degree","3-5 years","Entry Level"]);await p.close();
  // An editor that doesn't copy your words over by itself: the box that is sent has them all the same.
  p=await open(FULL,"?still=1");assert.deepEqual((await p.got()).rows,[[EDU],JOBS]);await p.close();
  // Little saved: nothing is invented, no entry is added, and the open questions are listed.
  p=await open({basics:{firstName:"Sam"},answers:{},experience:[{title:"Clerk",company:"Shop",start:"2023",isJob:true}],education:[]});g=await p.got();
  assert.deepEqual(g.gen,["","","English","","",""]);assert.deepEqual(g.rows,[[["","","",""]],[["Shop","Clerk","",""]]]);assert.equal(p.out.needs.length,5);
  // What you type into a school or job is never remembered as the answer to a question.
  await p.locator("#edu input").nth(0).fill("Night School");await p.locator("#edu input").nth(1).fill("Welding");await p.locator("#g1").selectOption("Engineering");
  await p.getByRole("button",{name:"Remember my answers"}).click();await p.waitForTimeout(200);assert.deepEqual((await p.evaluate(()=>learned)).map(x=>x.a),["Engineering"]);await p.close();
  // An Add button that does nothing is pressed once, not for ever. What was in a box before stays.
  p=await open(FULL,"?stuck=1",()=>{document.querySelector("#g1").value="Accounting";});g=await p.got();
  assert.equal(g.gen[1],"Accounting");assert.deepEqual(g.rows[1],[JOBS[0]]);assert.deepEqual(await p.evaluate(()=>pressed),["job"]);
  await p.getByRole("button",{name:"Remember my answers"}).click();await p.waitForTimeout(200);assert.deepEqual(await p.evaluate(()=>learned),[]);await p.close();
  console.log("Job board resume passed");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
