import test from "node:test";
import assert from "node:assert/strict";
import { connectionKey, api, writeApi, MAC } from "../lib/radar.js";
import { otherJob } from "../lib/sites.js";
await import("../lib/match.js");
const M = globalThis.__jffMatch;
test("no invented source or compound authorization answers",()=>{
  assert.ok(M.answer({key:"hear"},{}).why);
  for (const q of ["Are you legally authorized to work in Canada and over 18?", "Are you never going to require sponsorship in Canada?", "Êtes-vous autorisé à travailler au Canada sans parrainage?", "Are you authorized to work in Canada or do you require sponsorship?"]) {
    assert.equal(M.classify(q),null);
    assert.equal(M.canRemember(q),false);
  }
});
test("a different origin requires a separately entered credential",()=>{
  const old={url:"https://one.test",key:"fixture"};
  assert.throws(()=>connectionKey(old,"https://two.test",""));
  assert.equal(connectionKey(old,old.url,""),old.key);
});
test("numeric and UUID posting changes stop the run",()=>{
  assert.ok(otherJob("https://example.test/jobs/12345","https://example.test/jobs/98765/apply"));
  assert.ok(otherJob("https://example.test/jobs/00000000-0000-0000-0000-000000000001","https://example.test/jobs/00000000-0000-0000-0000-000000000002"));
});
test("pairing checks account before forwarding any build",async t=>{
  const radar={url:"https://site.test",key:"fixture",mac:"local"};
  globalThis.chrome={storage:{local:{get:async()=>({radar})}}};
  let same=false, writes=0;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    const local=url.startsWith(MAC);
    if(opts.method==="POST"){writes++;assert.ok(local);}
    return Response.json({pair:local&&!same?"other":"one",writer:local});
  });
  await assert.rejects(writeApi("resume",{job_id:1}),/pairing/);
  assert.equal(writes,0);same=true;
  await writeApi("resume",{job_id:1});assert.equal(writes,1);
  globalThis.fetch=async()=>{throw Error("offline")};
  await assert.rejects(api("me",null,{conn:{url:MAC,key:"fixture"}}),/this Mac/);
});

test("posting source and common field variants",()=>{
  assert.equal(M.answer({key:"hear"},{},{source:"GitHub"}).value,"GitHub");
  assert.equal(M.answer({key:"hear"},{answers:{hear:"Referral"}},{source:"GitHub"}).value,"Referral");
  assert.equal(M.choose(["Company website","Other"],{value:"GitHub"},"hear"),1);
  for (const [name,key] of [["Given names","firstName"],["Family names","lastName"],["Course of study","field"],["Primary major","field"],["Personal URL","website"],["Most recent institution attended","school"]]) assert.equal(M.classify(name)?.key,key,name);
});
