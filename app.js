const API_BASE = "https://claimlens-api.leprechaunxyz.workers.dev";
const form=document.querySelector("#claim-form");
const input=document.querySelector("#claim-text");
const resultSection=document.querySelector("#result-section");
const resultError=document.querySelector("#result-error");
const interpretation=document.querySelector("#interpretation");
const resultContent=document.querySelector("#result-content");
const verifyButton=document.querySelector("#verify-button");
const verdictBadge=document.querySelector("#verdict-badge");
const esc=(s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d=4)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:d}).format(v);
function set(id,value){document.getElementById(id).textContent=value??"—";}
function fail(message){resultError.hidden=false;resultError.textContent=message;resultContent.hidden=true;interpretation.hidden=true;verdictBadge.textContent="NEEDS ATTENTION";verdictBadge.className="verdict-badge unverifiable";}
function start(){resultSection.hidden=false;resultSection.scrollIntoView({behavior:"smooth",block:"start"});resultError.hidden=true;interpretation.hidden=true;resultContent.hidden=true;verdictBadge.textContent="ANALYSING";verdictBadge.className="verdict-badge";verifyButton.disabled=true;verifyButton.querySelector("span:first-child").textContent="Reading claim…";}
function renderResult(result,claim){
  resultError.hidden=true;interpretation.hidden=true;resultContent.hidden=false;
  const verdict=result.verdict||"UNVERIFIABLE";verdictBadge.textContent=verdict.replaceAll("_"," ");verdictBadge.className="verdict-badge "+verdict.toLowerCase().replaceAll("_","-");
  const suffix=result.unit==="percentage points"?" pp":"%";
  set("observed-value",result.observedValue===undefined?"—":(result.observedValue>0?"+":"")+fmt(result.observedValue)+suffix);
  set("observed-unit",result.unit||"No numeric result");set("result-reason",result.reason||"No explanation returned.");
  set("result-claim",(claim.metric||"").replaceAll("_"," ")+" · "+claim.from+" → "+claim.to+" UTC");
  set("evidence-formula",result.formula||"—");
  const e=result.evidence||{},c=e.coverage||e.currentCoverage;
  if(c)set("evidence-coverage",c.complete?c.returnedCandles+"/"+c.expectedDays+" daily candles · complete":c.returnedCandles+"/"+c.expectedDays+" · incomplete");
  else if(e.previousCoverage&&e.currentCoverage)set("evidence-coverage","Prior "+e.previousCoverage.returnedCandles+"/"+e.previousCoverage.expectedDays+" · Current "+e.currentCoverage.returnedCandles+"/"+e.currentCoverage.expectedDays);
  else if(e.coverageA&&e.coverageB)set("evidence-coverage","Asset "+e.coverageA.returnedCandles+"/"+e.coverageA.expectedDays+" · Benchmark "+e.coverageB.returnedCandles+"/"+e.coverageB.expectedDays);
  else set("evidence-coverage","Coverage metadata unavailable");
  set("evidence-granularity",e.granularity||"—");set("evidence-scope",e.scope||"—");
  set("evidence-retrieved",e.retrievedAt?new Date(e.retrievedAt).toLocaleString():"—");set("evidence-report",result.reportId||"Not persisted");
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
async function post(path,body){const r=await fetch(API_BASE+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(data.message||"The request failed.");return data;}
function showResolution(data){
  const choices=data.candidates||[];
  const unavailable=choices.filter(c=>!c.matches.length);
  if(unavailable.length){fail("I couldn't resolve "+unavailable.map(c=>"$"+c.symbol).join(", ")+" to a supported Solana token in CoinGecko. Try including the exact token name or mint address.");return;}
  const selects=choices.map((c,i)=>{
    const options=c.matches.map((m,j)=>'<option value="'+j+'" '+(c.matches.length===1?"selected":"")+'>'+esc(m.name)+" ($"+esc(m.symbol)+") · "+esc(m.address.slice(0,6))+"…"+esc(m.address.slice(-5))+"</option>").join("");
    return '<label class="field"><span class="field-label">Confirm $'+esc(c.symbol)+(c.matches.length===1?" · matched":" · choose the right token")+'</span><select data-token-index="'+i+'">'+options+'</select></label>';
  }).join("");
  interpretation.hidden=false;
  interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Detected <strong>'+esc(data.interpretation.metric.replaceAll("_"," "))+'</strong> over <strong>'+data.interpretation.windowDays+' days</strong>, with a claimed value of <strong>'+data.interpretation.claimedValue+'%</strong>.</p><div class="token-confirm">'+selects+'</div><button class="verify-button confirm-assets" id="confirm-assets"><span>Confirm token and verify</span><span class="button-arrow">↗</span></button>';
  document.querySelector("#confirm-assets").addEventListener("click",async()=>{
    const assets=choices.map((c,i)=>c.matches[Number(document.querySelector('[data-token-index="'+i+'"]').value)]);
    const p=data.interpretation;
    const claim={metric:p.metric,asset:{network:"solana",address:assets[0].address},from:p.from,to:p.to,claimedValue:p.claimedValue,operator:p.operator,tolerance:p.tolerance};
    if(p.metric==="relative_return")claim.comparisonAsset={network:"solana",address:assets[1].address};
    document.querySelector("#confirm-assets").disabled=true;
    try{const verified=await post("/v1/claims/verify",claim);renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await post("/v1/claims/verify-text",{text});
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});