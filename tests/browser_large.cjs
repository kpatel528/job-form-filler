// A synthetic latency check. Keep measurements informative across different CI machines.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
(async()=>{
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<main></main>"}));
    await page.goto("https://forms.example.test/");
    await page.addScriptTag({path:"lib/page.js"});
    for (const [label,html] of [
      ["300 controls","<form>"+"<label>Email<input></label>".repeat(300)+"<button>Submit</button></form>"],
      ["long posting","<article>"+"<p>Engineering internship, build accessible apps for our team.</p>".repeat(3000)+"</article>"]
    ]) {
      const result = await page.evaluate(markup=>{
        document.querySelector("main").innerHTML = markup;
        const times = [];
        let r;
        for (let i = 0; i < 14; i++) {
          const start = performance.now();
          r = __jrPage.look();
          if(i>2) times.push(performance.now()-start);
        }
        return {median:times.sort((a,b)=>a-b)[5],fields:r.fields,length:r.jd.length};
      },html);
      assert.equal(result.fields,label==="300 controls"?300:0);
      assert.ok(result.length<=30000);
      console.log(label,result.median.toFixed(1),"ms median");
    }
    const blocked = await page.evaluate(()=>{
      document.querySelector("main").innerHTML = '<form><input type="hidden"><button>Apply</button><button>Next</button></form>';
      let attempts=0;
      document.addEventListener("submit",e=>{e.preventDefault();attempts++});
      return [__jrPage.openApply().ok,__jrPage.openNext(),attempts];
    });
    assert.deepEqual(blocked,[false,false,0]);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
