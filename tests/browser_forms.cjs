// Offline only. Every page and every extension message is synthetic.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const browser = await chromium.launch();
  try {
    for (const site of ["Greenhouse","Lever","Ashby","Workday","SuccessFactors"]) {
      const p = await browser.newPage();
      const email = site === "Workday" ? '<input data-automation-id="email" aria-label="Email" id="email">' :
        site === "Lever" ? '<input id="email" placeholder="Email" autocomplete="email">' :
        site === "Ashby" ? '<label>Email<input id="email" type="email"></label>' :
        '<label for="email">Email</label><input id="email">';
      const form = '<h1>'+site+' application</h1><form><label>First Name<input id="first" required></label><label>Last Name<input id="last" value="Existing"></label>'+email+
        '<label>Resume<input required type="file" id="cv"></label><label>Are you authorized to work in Canada and over 18?<select id="rights" required><option value="">Select</option><option>Yes</option><option>No</option></select></label><button>Submit</button><button>Create Account</button></form>';
      await p.route('**/*',r=>r.fulfill({contentType:"text/html",body:form}));
      await p.goto('https://example.test/jobs/11111');
      await p.evaluate(site=>{
        window.attempts = 0;
        document.addEventListener('submit',e=>{attempts++;e.preventDefault()});
        document.addEventListener('click',e=>{if(e.target.matches('button'))attempts++});
        if(site==="SuccessFactors") cv.onchange=()=>cv.value="";
        if(site==="Ashby") first.addEventListener("input",()=>{email.replaceWith(email.cloneNode(true))},{once:true});
        window.chrome ??= {}; window.chrome.runtime={sendMessage:async m=>m.type==="details"?{profile:{basics:{firstName:"Alex",lastName:"Test",email:"test@example.test"},answers:{work:{canada:{authorized:"yes",sponsor:"no"}},over18:"no"}},resumes:[],saved:[]}:{value:[]}};
      },site);
      if(site==="Lever") await p.locator("#cv").setInputFiles({name:"existing.pdf",mimeType:"application/pdf",buffer:Buffer.from("fixture")});
      for (const path of ["lib/page.js","lib/match.js","fill.js"]) await p.addScriptTag({path});
      const result=await p.evaluate(async()=>{
        const r=await __jobFormFiller.run({auto:true,country:"canada",resume:{doc:9,name:"example.pdf",data:btoa("%PDF-synthetic"),type:"application/pdf"}});
        return [first.value,last.value,email.value,rights.value,cv.files[0]?.name||"",r.attachedDoc,__jrPage.openNext(),__jrPage.openApply().ok,attempts];
      });
      assert.deepEqual(result,["Alex","Existing","test@example.test","",site==="Lever"?"existing.pdf":site==="SuccessFactors"?"":"example.pdf",["Lever","SuccessFactors"].includes(site)?null:9,false,false,0],site);
      console.log(site,"passed");
      await p.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
