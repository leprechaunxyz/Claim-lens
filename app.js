const API_BASE = "https://claimlens-api.leprechaunxyz.workers.dev";
const form=document.querySelector("#claim-form");
const input=document.querySelector("#claim-text");
const resultSection=document.querySelector("#result-section");
const resultError=document.querySelector("#result-error");
const interpretation=document.querySelector("#interpretation");
const resultContent=document.querySelector("#result-content");
const verifyButton=document.querySelector("#verify-button");
const verdictBadge=document.querySelector("#verdict-badge");
const progressPanel=document.querySelector("#progress-panel");
const progressSteps=document.querySelector("#progress-steps");
const progressTitle=document.querySelector("#progress-title");
const progressCounter=document.querySelector("#progress-counter");
const progressFill=document.querySelector("#progress-track-fill");
const breakdown=document.querySelector("#analysis-breakdown");
const pipeline=[["interpretation","Interpreting the claim","Extracting asset, metric, percentage and time window."],["asset_resolution","Resolving token identity","Matching names and tickers to CoinGecko Solana token records."],["universe","Building comparison universe","Discovering the observable Solana token cohort."],["methodology","Preparing the methodology","Selecting the correct calculation and comparison period."],["market_data","Retrieving market history","Fetching daily OHLCV data from CoinGecko."],["coverage","Auditing data quality","Checking missing intervals, duplicate candles and aligned windows."],["adjudication","Calculating and adjudicating","Calculating the observed value and comparing the claim."]];
const progressState=new Map();
function paintProgress(event){const key=event.stage;const idx=pipeline.findIndex(x=>x[0]===key);if(idx<0)return;progressState.set(key,event);const done=pipeline.filter(x=>progressState.get(x[0])?.status==="complete").length;const active=[...progressState.values()].find(x=>x.status==="running");progressTitle.textContent=event.label||active?.label||"Analysing claim";progressCounter.textContent=done+" / "+pipeline.length;progressFill.style.width=(done/pipeline.length*100)+"%";progressSteps.innerHTML=pipeline.map(([id,title,detail])=>{const s=progressState.get(id);const status=s?.status||(done===pipeline.length?"complete":"pending");const icon=status==="complete"?"✓":status==="running"?"◌":status==="blocked"?"!":"·";return `<li class="progress-step ${status}"><span class="step-icon">${icon}</span><span><strong>${esc(s?.label||title)}</strong><small>${esc(s?.detail||detail)}</small></span><em>${status==="complete"?"DONE":status==="running"?"IN PROGRESS":status==="blocked"?"ACTION NEEDED":"QUEUED"}</em></li>`;}).join("");}
function resetProgress(){progressState.clear();progressPanel.hidden=false;progressTitle.textContent="Preparing analysis";progressCounter.textContent="0 / "+pipeline.length;progressFill.style.width="0%";progressSteps.innerHTML=pipeline.map(([id,title,detail])=>`<li class="progress-step pending"><span class="step-icon">·</span><span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span><em>QUEUED</em></li>`).join("");}
async function streamVerify(text){const response=await fetch(API_BASE+"/v1/claims/verify-text/stream",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text})});if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error((body.message||"Verification request failed.")+" ["+(body.error||response.status)+"]");}const reader=response.body.getReader();const decoder=new TextDecoder();let buffer="",finalResult=null;while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const frames=buffer.split("\n\n");buffer=frames.pop();for(const frame of frames){const event=(frame.match(/^event: (.+)$/m)||[])[1];const data=(frame.match(/^data: (.+)$/m)||[])[1];if(!event||!data)continue;const payload=JSON.parse(data);if(event==="progress")paintProgress(payload);if(event==="result")finalResult=payload;if(event==="failure"){const e=new Error(payload.message+" ["+(payload.error||"CLAIM_FAILED")+(payload.providerStatus?"; provider HTTP "+payload.providerStatus:"")+"]");e.code=payload.error;throw e;}}}if(!finalResult)throw new Error("The verification stream ended before a result was returned. Please retry.");return finalResult;}
const esc=(s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d=4)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:d}).format(v);
function set(id,value){document.getElementById(id).textContent=value??"—";}
function fail(message){const active=[...progressState.values()].find(x=>x.status==="running");if(active)paintProgress({...active,status:"blocked",label:active.label+" — failed",detail:message});resultError.hidden=false;resultError.textContent=message;resultContent.hidden=true;breakdown.hidden=true;interpretation.hidden=true;verdictBadge.textContent="NEEDS ATTENTION";verdictBadge.className="verdict-badge unverifiable";progressTitle.textContent="Verification could not complete";}
function start(){resultSection.hidden=false;resultSection.scrollIntoView({behavior:"smooth",block:"start"});resultError.hidden=true;interpretation.hidden=true;resultContent.hidden=true;breakdown.hidden=true;resetProgress();verdictBadge.textContent="ANALYSING";verdictBadge.className="verdict-badge";verifyButton.disabled=true;verifyButton.querySelector("span:first-child").textContent="Analysing claim…";}
function renderResult(result,claim){\n  if(result.unit==="rank"){renderRanking(result,claim);return;}
  resultError.hidden=true;interpretation.hidden=false;resultContent.hidden=false;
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
  renderBreakdown(result,claim);
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}

function renderRanking(result,plan){
  resultError.hidden=true;interpretation.hidden=false;resultContent.hidden=false;
  verdictBadge.textContent=result.verdict||"UNVERIFIABLE";verdictBadge.className="verdict-badge "+String(result.verdict||"unverifiable").toLowerCase();
  set("observed-value",result.observedRank?"#"+result.observedRank+" / "+result.cohortSize:"Unranked");
  set("observed-unit","Rank in eligible CoinGecko-observed cohort");
  set("result-reason",result.reason||"Ranking unavailable.");
  set("result-claim","Price return · "+plan.from+" → "+plan.to+" UTC");
  const e=result.evidence||{},u=e.universe||{};
  set("evidence-formula",e.formula||"—");
  set("evidence-coverage",(u.rankedTokens||0)+" ranked / "+(u.discoveredTokens||0)+" discovered · "+(u.excludedTokens||0)+" excluded");
  set("evidence-granularity",e.granularity||"1 day");
  set("evidence-scope",u.scope||"—");
  set("evidence-retrieved",e.retrievedAt?new Date(e.retrievedAt).toLocaleString():"—");
  set("evidence-report",result.reportId||"Not persisted");
  const rows=result.ranking||[];
  breakdown.hidden=false;
  breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">RANKED COMPARISON</div><h3>Eligible Solana token performers</h3></div><span class="breakdown-note">Same UTC window · complete daily coverage only</span></div><div class="ranking-controls"><label>Timeframe<select id="ranking-days"><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></label><button id="rerank-button" class="verify-button" type="button"><span>Re-run ranking</span><span class="button-arrow">↗</span></button></div><div class="ranking-table-wrap"><table class="ranking-table"><thead><tr><th>Rank</th><th>Token</th><th>Price return</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>#'+r.rank+'</td><td>'+esc(r.name)+' <small>const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
async function post(path,body){const r=await fetch(API_BASE+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(data.message||"The request failed.");return data;}

function renderRanking(result,plan){
  resultError.hidden=true;interpretation.hidden=false;resultContent.hidden=false;
  verdictBadge.textContent=result.verdict||"UNVERIFIABLE";
  verdictBadge.className="verdict-badge "+String(result.verdict||"unverifiable").toLowerCase();
  set("observed-value",result.observedRank?"#"+result.observedRank+" / "+result.cohortSize:"Unranked");
  set("observed-unit","Rank in eligible CoinGecko-observed cohort");
  set("result-reason",result.reason||"Ranking unavailable.");
  set("result-claim","Price return · "+plan.from+" → "+plan.to+" UTC");
  const e=result.evidence||{},u=e.universe||{};
  set("evidence-formula",e.formula||"—");
  set("evidence-coverage",(u.rankedTokens||0)+" ranked / "+(u.discoveredTokens||0)+" discovered · "+(u.excludedTokens||0)+" excluded");
  set("evidence-granularity",e.granularity||"1 day");
  set("evidence-scope",u.scope||"—");
  set("evidence-retrieved",e.retrievedAt?new Date(e.retrievedAt).toLocaleString():"—");
  set("evidence-report",result.reportId||"Not persisted");
  const rows=result.ranking||[];
  breakdown.hidden=false;
  breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">RANKED COMPARISON</div><h3>Eligible Solana token performers</h3></div></div><div class="ranking-controls"><label>Timeframe<select id="ranking-days"><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></label><button id="rerank-button" class="verify-button" type="button">Re-run ranking ↗</button></div><div class="ranking-table-wrap"><table class="ranking-table"><thead><tr><th>Rank</th><th>Token</th><th>Price return</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>#'+r.rank+'</td><td>'+esc(r.name)+' <small>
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value);
    start();
    try{
      const next=await streamVerify((plan.asset?.symbol||plan.symbols[0])+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by price return over '+days+' completed UTC days.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}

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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by percentage price return over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value);
    start();
    try{
      const next=await streamVerify((plan.asset?.symbol||plan.symbols[0])+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by price return over '+days+' completed UTC days.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}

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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status==="ranked"){
      const p=data.interpretation;
      interpretation.hidden=false;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+p.windowDays+' completed UTC days</strong> ('+esc(p.windowProvenance)+' timeframe). The comparison set is a disclosed CoinGecko top-pool sample, not every Solana token.</p>';
      renderRanking(data.result,p);return;
    }
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(r.symbol)+'</small></td><td class="'+(r.returnPct>=0?"positive":"negative")+'">'+(r.returnPct>0?"+":"")+fmt(r.returnPct)+'%</td></tr>').join("")+'</tbody></table></div><p class="ranking-scope">'+esc(u.scope||"")+'</p>';
  document.querySelector("#ranking-days").value=String(plan.windowDays||7);
  document.querySelector("#rerank-button").addEventListener("click",async()=>{
    const days=Number(document.querySelector("#ranking-days").value),asset=plan.asset?.symbol||plan.symbols?.[0]||"SOL";
    start();
    try{
      const next=await streamVerify(asset+" best performing token on Solana over the last "+days+" days");
      if(next.status!=="ranked")throw new Error(next.reason||"Ranking could not be rerun.");
      const p=next.interpretation;
      interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(next.originalClaim)+'</p><p>Ranking <strong>'+esc(p.asset.name)+' (const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});+esc(p.asset.symbol)+')</strong> by <strong>percentage price return</strong> over <strong>'+days+' completed UTC days</strong>. Universe: <strong>CoinGecko top-pool sample</strong>.</p>';
      renderRanking(next.result,p);
    }catch(error){fail(error.message);}
    finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
  });
  document.querySelector("#evidence-json").textContent=JSON.stringify(result,null,2);
}
\nfunction renderBreakdown(result,claim){const e=result.evidence||{};const cards=[];const unit=result.unit==="percentage points"?" pp":"%";if(result.claimedValue!=null)cards.push(["Claimed value",(result.claimedValue>0?"+":"")+fmt(result.claimedValue)+unit,"Threshold from the original statement"]);if(result.observedValue!=null&&result.claimedValue!=null)cards.push(["Difference from claim",(result.observedValue-result.claimedValue>0?"+":"")+fmt(result.observedValue-result.claimedValue)+unit,"Observed minus claimed value"]);const money=v=>v==null?"—":"$"+fmt(v,8);if(e.startCloseUsd!=null){cards.push(["Starting close",money(e.startCloseUsd),claim.from]);cards.push(["Ending close",money(e.endCloseUsd),claim.to]);cards.push(["Price movement",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","First close to last close"]);}if(e.previousVolumeUsd!=null){cards.push(["Previous period volume",money(e.previousVolumeUsd),e.previousPeriod?.from?.slice(0,10)+" → "+e.previousPeriod?.to?.slice(0,10)]);cards.push(["Claim period volume",money(e.currentVolumeUsd),e.currentPeriod?.from?.slice(0,10)+" → "+e.currentPeriod?.to?.slice(0,10)]);cards.push(["Volume change",(result.observedValue>0?"+":"")+fmt(result.observedValue)+"%","Equal-length period comparison"]);}if(e.assetReturnPct!=null){cards.push(["Asset return",(e.assetReturnPct>0?"+":"")+fmt(e.assetReturnPct)+"%","Claimed token"]);cards.push(["Comparison return",(e.comparisonReturnPct>0?"+":"")+fmt(e.comparisonReturnPct)+"%","Benchmark token"]);cards.push(["Relative performance",(result.observedValue>0?"+":"")+fmt(result.observedValue)+" pp","Difference in percentage points"]);}if(!cards.length){cards.push(["Coverage status",result.verdict==="UNVERIFIABLE"?"Incomplete or invalid":"Reviewed","See coverage and reason below"]);if(e.coverage?.missingIntervals?.length)cards.push(["Missing daily intervals",e.coverage.missingIntervals.join(", "),"No verdict inferred from missing data"]);}breakdown.hidden=false;breakdown.innerHTML='<div class="breakdown-heading"><div><div class="section-kicker">ANALYTICAL BREAKDOWN</div><h3>What the market data says</h3></div><span class="breakdown-note">Deterministic calculations · USD-denominated data</span></div><div class="breakdown-grid">'+cards.map(([label,value,note])=>'<article class="breakdown-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>').join("")+'</div>';}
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
    try{const verified=await post("/v1/claims/verify",claim);interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Resolved <strong>'+esc(assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';renderResult(verified,claim);}
    catch(e){fail(e.message);}
    finally{document.querySelector("#confirm-assets")?.removeAttribute("disabled");}
  });
}
form.addEventListener("submit",async event=>{
  event.preventDefault();const text=input.value.trim();if(!text)return;
  start();
  try{
    const data=await streamVerify(text);
    if(data.status==="needs_confirmation"){showResolution(data);return;}
    if(data.status!=="verified")throw new Error("The claim could not be interpreted safely.");
    const p=data.interpretation;
    interpretation.hidden=false;
    interpretation.innerHTML='<div class="section-kicker">WHAT I UNDERSTOOD</div><p class="claim-echo">'+esc(data.originalClaim)+'</p><p>Identified <strong>'+esc(p.assets.map(a=>a.name+" ($"+a.symbol+")").join(" vs "))+'</strong> · <strong>'+esc(p.metric.replaceAll("_"," "))+'</strong> · <strong>'+p.windowDays+' days</strong> · claimed <strong>'+p.claimedValue+'%</strong>.</p>';
    renderResult(data.result,p);
  }catch(e){fail(e.message||"Unable to reach ClaimLens. Try again.");}
  finally{verifyButton.disabled=false;verifyButton.querySelector("span:first-child").textContent="Verify this claim";}
});