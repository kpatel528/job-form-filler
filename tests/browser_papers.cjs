// A posting that wants a letter, the resume and a transcript in one PDF, when one of them can't be had. The panel's buttons still work.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("fs");
(async()=>{
 const browser=await chromium.launch();
 const open=async(o)=>{
  const p=await browser.newPage();p.setDefaultTimeout(5000);
  await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
  await p.route("**/*",r=>r.fulfill({contentType:"text/html",body:fs.readFileSync("tests/pages/upload.html","utf8")}));
  await p.goto("https://jobs.example.test/apply?one=1");
  await p.evaluate((o)=>{
    window.sent=[];const PDF=btoa("%PDF-made-up"),papers=(on)=>({asks:{letter:!!o.letter,transcript:!o.none,one:!o.none},letter:null,transcript:on?"ready":"off",name:"All.pdf",file:"Mine.pdf",skills:[]});
    window.chrome={runtime:{id:"x",sendMessage:async(m)=>{sent.push(m.type||m);if(window.old)throw new Error("Extension context invalidated.");if(window.down&&m.type==="papers")return{error:"Offline"};
      if(m.type==="details")return{profile:{basics:{firstName:"Sam",lastName:"Lee",email:"sam@example.test"}},resumes:[],saved:[]};
      if(m.type==="resumes")return{value:[{id:9,name:"Mine.pdf",company:"Birch Labs",title:"Data Analyst Intern",job_id:4,at:new Date().toISOString()}]};
      if(m.type==="papers")return{value:papers(window.on)};
      if(m.type==="letter")return{error:"Your Mac writes this cover letter."};
      if(m.type==="resume")return o.gone?{error:"Offline"}:{value:PDF};
      if(m.type==="paper")return{value:PDF};
      return{};}}};
    window.on=!!o.on;window.papers0=papers(window.on);
  },o);
  for(const path of ["lib/match.js","fill.js"]) await p.addScriptTag({path});
  // the run could not put the paper in, so it leaves the panel open for you
  await p.evaluate(()=>{const f=document.querySelector("#f");return __jobFormFiller.run({auto:true,country:"canada",papers:papers0,resume:{doc:9,job:4,name:"Mine.pdf",data:btoa("%PDF-made-up"),type:"application/pdf"}}).then(()=>{document.querySelector("#list").replaceChildren();got.length=0;sent.length=0;});});
  await p.getByRole("button",{name:o.none?"Add transcript":"Attach all in one PDF"}).first().waitFor();
  return p;
 };
 const said=(p,re)=>p.getByText(re).first().waitFor(), got=p=>p.evaluate(()=>got.join());
 try {
  // The transcript is off, then the letter can't be written: it says so, and the resume alone still goes in.
  for(const [o,why] of [[{},/Turn it on in Job Radar, under Settings, Extension, then/],[{on:true,letter:true},/Your Mac writes this cover letter/]]){
    const p=await open(o);await p.getByRole("button",{name:"Attach all in one PDF"}).first().click();
    await said(p,why);await p.waitForFunction(()=>got.length===1);assert.equal(await got(p),"Mine.pdf");
    assert.equal(await p.getByText(/atob|not correctly encoded/).count(),0);await p.close();
  }
  // You switched the transcript on after the run: the next press knows.
  let p=await open({});await p.evaluate(()=>{window.on=true;});await p.getByRole("button",{name:"Attach all in one PDF"}).first().click();
  await p.waitForFunction(()=>got.length===1);assert.equal(await got(p),"All.pdf");await p.close();
  // The same for a transcript the posting didn't ask for: off stays off, and once it's on the button works.
  for(const on of [false,true]){
    p=await open({none:true});await p.evaluate((v)=>{window.on=v;},on);await p.getByRole("button",{name:"Add transcript"}).first().click();
    if(on) await said(p,/Transcript.pdf/);else await said(p,/Turn it on in Job Radar, under Settings, Extension, then/);
    assert.equal(await p.evaluate(()=>sent.includes("paper")),on);await p.close();
  }
  // Job Radar can't be asked, or the extension was reloaded under this page: it says that, and never that the switch is off.
  for(const [k,why] of [["down",/couldn't check your transcript with Job Radar. Offline/],["old",/extension was updated. Reload this page/]]){
    p=await open({});const off=()=>p.getByText(/Extension, then try again/).count(),before=await off();await p.evaluate((k)=>{window[k]=true;},k);await p.getByRole("button",{name:"Attach all in one PDF"}).first().click();
    await said(p,why);assert.equal(await off(),before);await p.close();
  }
  // The file itself can't be fetched: a plain reason, and nothing is put on the page.
  p=await open({gone:true});await p.getByRole("button",{name:"Attach all in one PDF"}).first().click();
  await said(p,/couldn't get that resume. Offline/);assert.equal(await got(p),"");assert.equal(await p.getByText(/not correctly encoded/).count(),0);await p.close();
  console.log("Papers that can't be had passed");
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
