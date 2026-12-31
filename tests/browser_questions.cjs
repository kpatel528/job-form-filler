// Numbered screening questions and their "If yes, explain" boxes, on a made-up employer's form. Offline.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs");
(async()=>{
 const browser=await chromium.launch(), body=fs.readFileSync("tests/pages/questions.html","utf8"), shot=process.env.SHOTS;
 const ALL={hear:"Company website",prevEmployed:"no",relatives:"no",minEducation:"yes",minLanguage:"yes",understandHours:"yes",otherWork:"no",pronouns:"They/them",onsite:"no",work:{canada:{authorized:"yes",sponsor:"no"}}};
 const open=async(answers,query="")=>{
  const p=await browser.newPage({viewport:{width:1100,height:1300}});p.setDefaultTimeout(6000);
  await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
  await p.route("**/*",r=>r.fulfill({contentType:"text/html",body}));await p.goto("https://career.example.test/career"+query);
  for(const path of ["lib/match.js","fill.js"]) await p.addScriptTag({path});
  p.out=await p.evaluate((answers)=>{window.chrome={runtime:{id:"x",sendMessage:async m=>m.type==="details"?{profile:{basics:{firstName:"Sam",lastName:"Lee"},education:[],experience:[],answers},resumes:[],saved:[]}:m.type==="resumes"?{value:[]}:{}}};return __jobFormFiller.run({auto:true,country:"canada"});},answers);
  p.said=()=>p.evaluate(()=>said());return p;
 };
 const done=["Yes","No","Corporate Website","N/A","No","N/A","Yes","Yes","Yes","Yes","No","N/A"];
 try{
  for(const q of ["","?apart=1"]){
   const p=await open(ALL,q);assert.deepEqual(await p.said(),done);assert.deepEqual(p.out.needs,[]);
   assert.deepEqual(await p.evaluate(()=>[t0.value,t2.value,h0.value,h1.value,submitted]),["","Manitoba","Corporate Website","",0]); // optional boxes stay empty, the site's own choice stays
   assert.equal(await p.getByText("Your saved answer. Check it against this posting").count(),4);
   if(shot&&!q) await p.screenshot({path:shot+"/questions.png"});
   // You change an answer: the N/A we wrote goes, and the words are yours to write.
   await p.locator("#q4_0").check();await p.getByRole("button",{name:"Fill again"}).click();await p.getByText("Your answer above needs a few words here").waitFor();
   assert.equal((await p.said())[5],"");assert.equal((await p.said())[11],"N/A");
   // What you wrote yourself is never replaced.
   await p.locator("#q5").fill("N/A");await p.getByRole("button",{name:"Fill again"}).click();await p.waitForTimeout(700);assert.equal((await p.said())[5],"N/A");await p.close();
  }
  // Nothing saved: nothing is guessed, and every question is listed.
  let p=await open({});assert.deepEqual(await p.said(),Array(12).fill(""));assert.ok(p.out.needs.length>=12,String(p.out.needs.length));await p.close();
  // A yes, another source or a referral needs your own words.
  p=await open({...ALL,otherWork:"yes",relatives:"yes",hear:"Employee referral"});let s=await p.said();assert.deepEqual([s[2],s[3],s[4],s[5],s[10],s[11]],["Employee Referral","","Yes","","Yes",""]);assert.equal(p.out.needs.length,3);await p.close();
  p=await open({...ALL,prevEmployed:"yes",minEducation:"no"});s=await p.said();assert.deepEqual([s[1],s[6]],["Yes","No"]);await p.close();
  console.log("Numbered questions passed");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
