import test from "node:test";
import assert from "node:assert/strict";
import {createReports} from "../server/report-sync.mjs";
import {fetchGoogle} from "../server/nexus-google.mjs";

const date = "2026-12-27";
const range = { from:"2026-11-30", to:date };
const grants = {
  list(subject) {
    assert.equal(subject, "owner");
    return ["one","two"].map(id=>({id, persistent:true, services:["gsc","ga"]}));
  }
};
test("GSC selects the exact domain and falls back to another authorized connection", async () => {
  const result = await fetchGoogle({...grants, async query(sub, q) {
    assert.equal(sub,"owner");
    if (q.op==="list") return [{id:"https://adamczyk.top/"},{id:"sc-domain:adamczyk.top"}];
    assert.equal(q.property,"sc-domain:adamczyk.top");
    if (q.id==="one") throw Error("expired");
    return {rows:[{keys:[date],clicks:0,impressions:4}]};
  }}, "owner", {id:"search", ...range, sub:"other", property:"sc-domain:other"});
  assert.deepEqual(result,[{date,values:[0,4]}]);
});
test("GA4 checks stream host, deduplicates properties and preserves all metrics", async () => {
  let matches = false;
  const accounts={...grants, async query(sub,q){
    if(q.op==="list")return [{id:"1"},{id:"2"}];
    if(q.op==="streams")return [matches || q.property==="2" ? "https://www.adamczyk.top/" : "https://adamczyk.top.other.example/"];
    assert.equal(q.property,"2");
    assert.equal(q.op,"nexus");
    return {rows:[{dimensionValues:[{value:"20261227"}],metricValues:[1,5,0].map(value=>({value:String(value)}))}]};
  }};
  const get=()=>fetchGoogle(accounts,"owner",{id:"analytics",...range});
  assert.deepEqual(await get(),[{date,values:[1,5,0]}]);
  matches=true;
  await assert.rejects(get(),/Kilka usług/);
});
test("Independent automatic imports retain CSV, retry unavailable APIs and avoid concurrent writes", async () => {
  let time=Date.parse(date+"T10:00:00Z");
  const calls=[];
  const data = {};
  const reports = createReports(id=>data[id],(id,d)=>data[id]=d,
    {NEXUS_AUTO_REPORTS:"1",NEXUS_GOOGLE_SOCKET:"test"},async(id,input)=>{
      calls.push(id);
      assert.equal(input.from,range.from);
      assert.equal(input.to,date);
      if(id==="analytics" && calls.length===2)
        throw Object.assign(Error("SERVICE_DISABLED analyticsadmin.googleapis.com"),{status:502});
      return [{date,values:id==="search"?[1,2]:[2,5,1]}];
    },()=>time);
  const read=id=>reports.request({id,op:"read"});
  await reports.request({id:"analytics",op:"import",csv:"Data;Sesje\n2026-12-01;42"});
  await Promise.all([reports.tick(),reports.tick()]);
  assert.deepEqual(calls,["search","analytics"]);
  assert.match((await read("analytics")).sync.error,/SERVICE_DISABLED/);
  assert.equal((await read("analytics")).rows[0].values[0],42);
  assert.equal((await read("search")).providers.find(s=>s.id==="search").missing.length,0);
  assert.equal((await read("bing")).sync.automatic,false);
  time+=15*60000;
  await reports.tick();
  assert.equal((await read("analytics")).rows.length,2);
  assert.equal((await read("analytics")).sync.error,undefined);
  time+=345*60000;
  await reports.tick();
  assert.deepEqual(calls,["search","analytics","analytics","search"]);
  assert.equal((await read("search")).rows.length,1);
});
