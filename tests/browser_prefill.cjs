// A site that reads the uploaded file and writes jobs, schools and skills into the form itself. Offline, for a made-up person.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs");
(async()=>{
 const browser=await chromium.launch(), page=fs.readFileSync("tests/pages/prefill.html","utf8"), up=fs.readFileSync("tests/pages/upload.html","utf8"), shot=process.env.SHOTS;
 const PROFILE={basics:{firstName:"Sam",lastName:"Lee",email:"sam@example.test",city:"Toronto",province:"Ontario",country:"Canada",skills:"Python, SQL, React"},answers:{relocate:"yes"},
  experience:[{title:"Data Intern",company:"Birch Labs",location:"Toronto, Ontario, Canada",start:"2026-05",end:"2026-08",description:"Built reports.",isJob:true},{title:"Lead",company:"School Project",isJob:false,start:"2025-01"}],
  education:[{school:"Maple College",degree:"Diploma",field:"Computer Programming",start:"2024-09",end:"2027-04"}]};
 const open=async(query,{host="recruiting.ultipro.com",profile=PROFILE,body=page,one=false,auto=true,extra}={})=>{
  const p=await browser.newPage({viewport:{width:1100,height:900}});p.setDefaultTimeout(6000);p.errors=[];p.on("pageerror",e=>p.errors.push(e.message));
  await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
  await p.route("**/*",r=>r.fulfill({contentType:"text/html",body}));await p.goto(`https://${host}/apply${query}`);
  if(extra) await p.evaluate(extra);
  for(const path of ["lib/match.js","fill.js"]) await p.addScriptTag({path});
  p.out=await p.evaluate(([profile,one,auto])=>{
   window.parts=[];const papers={asks:{letter:true,transcript:true,one},letter:{id:3,name:"Letter.pdf"},transcript:"ready",name:"Sam_Lee_Application.pdf",file:"Sam_Lee.pdf",skills:[]},PDF=btoa("%PDF-made-up");
   window.chrome={runtime:{id:"x",sendMessage:async m=>{if(m.type==="paper")parts.push(m.parts);return m.type==="details"?{profile,resumes:[],saved:[]}:m.type==="papers"?{value:papers}:m.type==="resumes"?{value:[]}:["paper","resume"].includes(m.type)?{value:PDF}:{};}}};
   return __jobFormFiller.run(auto?{auto:true,country:"canada",papers,resume:{doc:9,job:4,name:"Sam_Lee.pdf",data:PDF,type:"application/pdf"}}:undefined);
  },[profile,one,auto]);
  return p;
 };
 const rows=p=>p.evaluate(()=>[...document.querySelectorAll("#jobs .entry")].map(d=>[...d.querySelectorAll("input,select,textarea")].map(x=>x.value).join("|")));
 const mine="Data Intern|Birch Labs|Toronto, Ontario|May|2026|Aug|2026|Built reports.", tidy=p=>p.getByRole("button",{name:"Remove these and use my details"});
 try {
  // The resume goes in alone, so there are no made-up jobs. What the site left out is added from your details, in the right boxes.
  let p=await open("");
  assert.deepEqual(await p.evaluate(()=>[files,parts,submitted,removed]),[["Sam_Lee.pdf"],[],0,[]]);
  assert.deepEqual(await rows(p),["Data Intern|Birch Labs Inc.|Toronto, Ontario|May|2026|Aug|2026|Built reports."]);
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll("#edus input,#edus select,#edus textarea,#mv")].map(x=>x.type==="checkbox"?x.checked:x.value)),[true,"Maple College","Diploma","Computer Programming","Sep","2024","Apr","2027",""]);
  assert.match(p.out.short,/only your resume.*cover letter and transcript/);assert.equal(p.out.resumeOn,true);assert.deepEqual(p.out.needs,[]);assert.equal(await p.locator("#sk").inputValue(),"");
  // Filling again never sends the file twice.
  await p.getByRole("button",{name:"Fill again"}).click();await p.waitForTimeout(900);assert.equal(await p.evaluate(()=>files.length),1);assert.deepEqual(p.errors,[]);await p.close();
  // One PDF when the posting asks for one, and on sites that don't read the file into a work history.
  p=await open("",{one:true});assert.deepEqual(await p.evaluate(()=>files),["Sam_Lee_Application.pdf"]);await p.close();
  p=await open("?one=1",{host:"jobs.example.test",body:up});assert.deepEqual(await p.evaluate(()=>got),["Sam_Lee_Application.pdf"]);await p.close();

  // A form that is already filled wrong: nothing of yours is mixed in, nothing is removed by itself, and one line says what it is.
  for(const del of ["","ask","icon"]){
   p=await open(`?old=1&del=${del}`);const before=await rows(p);
   assert.equal(before.length,8);assert.ok(before.every(r=>r.startsWith("|Term GPA")&&r.split("|")[2]===""));
   assert.deepEqual(await p.evaluate(()=>[files,removed]),[[],[]]);assert.deepEqual(p.out.needs,["8 work experience entries that aren't in your details"]);
   if(shot&&!del) await p.screenshot({path:shot+"/prefill-before.png"});
   await tidy(p).click();await p.getByText(/Your work experience is in/).waitFor();
   assert.deepEqual(await rows(p),[mine]);assert.equal(await p.evaluate(()=>removed.length),7);assert.equal(await p.evaluate(()=>submitted),0);
   if(shot&&!del) await p.screenshot({path:shot+"/prefill-after.png"});
   if(!del){ // the skills: only the ones that aren't yours, only on your press
    await p.getByText(/The site lists Digital coins, Chemistry\./).waitFor();await p.getByRole("button",{name:"Remove these skills"}).click();await p.getByText("Those skills are off the form.").waitFor();
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll("#tags span")].map(x=>x.textContent)),["Python","Sql"]);
   }
   assert.deepEqual(p.errors,[]);await p.close();
  }
  // No Delete button to be found: your job still goes in whole, and it says what is left for you.
  p=await open("?old=1&del=none");await tidy(p).click();await p.getByText(/couldn't find this site's Delete button. Delete the 7 entries/).waitFor();
  let r=await rows(p);assert.equal(r.length,8);assert.equal(r.filter(x=>x===mine).length,1);assert.equal(r.filter(x=>x.startsWith("|Term GPA")).length,7);await p.close();
  // An entry you typed in is yours: it is neither changed nor removed. A job of yours is recognised and kept.
  p=await open("?old=1");await p.locator("#jobs .entry").nth(2).locator("input").first().fill("Cashier");await p.getByRole("button",{name:"Fill again"}).click();
  await p.getByRole("heading",{name:/^7 work experience entries/}).waitFor();await tidy(p).click();await p.getByText(/Your work experience is in/).waitFor();
  r=await rows(p);assert.equal(r.length,2);assert.ok(r.some(x=>x.startsWith("Cashier|Term GPA 2|")));assert.ok(r.includes(mine));await p.close();
  p=await open("?old=1",{extra:()=>job("Data Intern","Birch Labs","","May","2026","Aug","2026","My own words.")});await tidy(p).click();await p.getByText(/Your work experience is in/).waitFor();
  r=await rows(p);assert.deepEqual(r,["Data Intern|Birch Labs|Toronto, Ontario|May|2026|Aug|2026|My own words."]);await p.close();
  // The icon on a page you opened yourself does the same, and sends no file.
  p=await open("?old=1",{auto:false});assert.deepEqual(await p.evaluate(()=>files),[]);await tidy(p).waitFor();await p.close();
  console.log("Forms the site filled from the file passed");
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
