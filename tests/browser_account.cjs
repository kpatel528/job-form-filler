// An application that makes your account on the same page. The real background code presses through it with a made-up person. Offline.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs");
(async()=>{
 const browser=await chromium.launch(), body=fs.readFileSync("tests/pages/account.html","utf8"), shot=process.env.SHOTS;
 const PROFILE={basics:{firstName:"Sam",lastName:"Lee",email:"sam@example.test",phone:"416-555-0100",street:"1 Example Street",city:"Toronto",province:"ON",postal:"M5V 2T6",country:"Canada"},education:[],
  experience:[{title:"Data Intern",company:"Birch Labs",isJob:true}],answers:{conflict:"no",official:"no",onsite:"yes",authTwoYears:"yes",notice:"2 weeks",work:{canada:{authorized:"yes",sponsor:"no"}}}};
 const open=async({query="",host="career2.successfactors.eu",login=null,answers={},before}={})=>{
  const p=await browser.newPage({viewport:{width:1100,height:1300}});p.setDefaultTimeout(6000);p.errors=[];p.on("pageerror",e=>p.errors.push(e.message));
  await p.addInitScript(()=>{const a=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return a.call(this,{mode:"open"})};});
  await p.route("**/*",r=>{const f=new URL(r.request().url()).pathname.slice(1);return /^(lib\/)?[a-z]+\.js$/.test(f)?r.fulfill({path:f}):r.fulfill({contentType:"text/html",body});});
  await p.goto(`https://${host}/career${query}`);if(before) await p.evaluate(before);
  await p.evaluate(async([profile,login])=>{
   const ev={addListener(){}}, url=location.href, heard=[];
   const area=o=>({get:async()=>o,set:async()=>{},remove:async()=>{},setAccessLevel:async()=>{}});
   window.chrome={runtime:{id:"x",onMessage:{addListener:f=>heard.push(f)},onInstalled:ev,onStartup:ev,getURL:x=>x,openOptionsPage(){},
     sendMessage:m=>new Promise(ok=>{if(m.type==="resumes")return ok({value:[]});let late=false;for(const f of heard)if(f(m,{id:"x",url,tab:{id:5}},ok)===true)late=true;if(!late)ok(undefined);})},
    storage:{local:area({profile,resumes:[],saved:[]}),session:area(login?{login}:{}),onChanged:ev},alarms:{getAll:async()=>[],onAlarm:ev,create(){},clear(){}},contextMenus:{onClicked:ev,create(){},removeAll:async()=>{}},
    action:{onClicked:{addListener:f=>{window.pressIcon=f}},setBadgeText:async()=>{},setTitle:async x=>{window.title=x.title}},tabs:{create(){},query:async()=>[]},windows:{},webNavigation:{getFrame:async()=>({documentId:"d",url})},
    scripting:{executeScript:async({files,func,args=[]})=>{for(const f of files||[])(0,eval)(await(await fetch("/"+f)).text());return[{frameId:0,documentId:"d",result:func?await func(...args):null}];}}};
   await import("/background.js");await pressIcon({id:5,url});
  },[{...PROFILE,answers:{...PROFILE.answers,...answers}},login]);
  p.got=()=>p.evaluate(()=>got());return p;
 };
 const DONE={em:"sam@example.test",em2:"sam@example.test",pw:"",pw2:"",fn:"Sam",mn:"",ln:"Lee",co:"Birch Labs",ti:"Data Intern",ph:"416-555-0100",ad:"1 Example Street",ci:"Toronto",st:"Ontario",zi:"M5V 2T6",cy:"Canada",no:"2 weeks",c1:"No",c2:"No",pep:"No",q1:0,q2:0,re:"Canada"};
 const LOGIN={email:"jobs@example.test",password:"Made-up-9"}; // leak-ok: a made-up person's
 try{
  // Nothing saved for sign-in: the whole form is filled, and only the passwords and the privacy statement are left.
  let p=await open();assert.deepEqual(await p.got(),DONE);
  assert.equal(await p.getByText("Choose one yourself, or save a job-site password on My details").count(),2);await p.getByText("Yours to read and accept").waitFor();
  assert.deepEqual(await p.evaluate(()=>[submitted,pressed,nt.checked]),[0,[],true]);assert.equal(await p.getByText("This page wants a sign-in").count(),0);
  if(shot) await p.screenshot({path:shot+"/account.png",fullPage:true});assert.deepEqual(p.errors,[]);
  // The apply queue sees a form to fill, also while a password is shown, and never a button to press.
  const seen=()=>p.evaluate(()=>{const l=__jrPage.look();return [l.form,l.account,l.password,l.next];});
  assert.deepEqual(await seen(),[true,true,false,""]);await p.evaluate(()=>{pw.type="text";});assert.deepEqual(await seen(),[true,true,false,""]);
  // A run puts the resume in.
  const ran=await p.evaluate(()=>__jobFormFiller.run({auto:true,country:"canada",resume:{doc:9,job:4,name:"Sam_Lee.pdf",data:btoa("%PDF-made-up"),type:"application/pdf"}}));assert.equal(ran.terms,1);assert.equal(await p.evaluate(()=>file),"Sam_Lee.pdf");await p.close();
  // A saved job-site sign-in: it makes the account's email and both passwords.
  p=await open({login:LOGIN});assert.deepEqual(await p.got(),{...DONE,em:LOGIN.email,em2:LOGIN.email,pw:LOGIN.password,pw2:LOGIN.password});assert.equal(await p.getByText("Choose one yourself").count(),0);await p.getByText(/^Filled \d+, 0 left|^Filled \d+$|nothing left/i).first().waitFor();if(shot) await p.screenshot({path:shot+"/account-login.png",fullPage:true});assert.equal(await p.evaluate(()=>submitted),0);await p.close();
  // Never on another site, and never over a password you typed.
  p=await open({login:LOGIN,host:"jobs.example.test"});assert.deepEqual(await p.got(),DONE);await p.close();
  p=await open({login:LOGIN,before:()=>{pw.value="mine";}});assert.deepEqual([(await p.got()).pw,(await p.got()).pw2],["mine",""]);await p.close();
  // Real sign-in and sign-up pages stay what they were.
  p=await open({query:"?signin=1"});await p.getByText("This page wants a sign-in").waitFor();assert.equal((await seen())[0],false);await p.close();
  p=await open({query:"?signup=1"});await p.getByText("This page wants a sign-in").waitFor();assert.deepEqual((await seen()).slice(0,3),[false,false,true]);await p.close();
  // Work rights that end sooner, none, or not saved; a conflict is yours to explain.
  for(const [answers,q1] of [[{authTwoYears:"no"},1],[{work:{canada:{authorized:"no",sponsor:"yes"}}},2],[{authTwoYears:""},-1]]){p=await open({answers});assert.equal((await p.got()).q1,q1);await p.close();}
  p=await open({answers:{conflict:"yes",official:""}});const g=await p.got();assert.deepEqual([g.c1,g.c2,g.pep],["","",""]);await p.close();
  console.log("Application with its own account passed");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
