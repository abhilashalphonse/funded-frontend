import assert from "node:assert/strict";

// Standalone read-only view, compiled into the digest-pinned admin shell.
// Only the verified admin loader supplies data. Never fetch transfer details.
export function PayoutHistory({ react, data, pagination }) {
  const h = react.createElement;
  const sub = { color: "#b1b8c5", fontSize: 12, lineHeight: 1.65 };
  if (data?.view !== "payout-history" || !data.readOnly || !Array.isArray(data.rows)) {
    return h("p", {role:"status",style:sub}, "Payout history is unavailable. Financial actions remain disabled.");
  }
  const time = stamp => stamp ? new Date(stamp).toISOString().slice(0,19).replace("T"," ") + " UTC" : "Time unavailable";
  const amount = (n, currency) => Number.isFinite(n) && /^[A-Z]{3}$/.test(currency)
    ? new Intl.NumberFormat("en-US",{style:"currency",currency}).format(n) : "Unavailable";
  const usd = n => amount(n,"USD");
  const box = { border:"1px solid #2a2e36",borderRadius:13,background:"#101216",padding:"16px 18px",minWidth:0 };
  const flow = { display:"flex",gap:12,justifyContent:"space-between",flexWrap:"wrap",alignItems:"center" };
  return h("section", { "aria-label":"Read-only payout history",style:{display:"grid",gap:12} },
    h("div",{style:{...box,background:"#201a10",borderColor:"#594323"}},
      h("strong",{style:{color:"#f8ce81",fontSize:15}}, "Payouts on hold · Read only"),
      h("p",{style:{...sub,color:"#e1d3b9",marginTop:5}},
        "These records show actions taken in ACG. A paid status alone cannot confirm a bank transfer. No approvals or transfers are available here.")),
    h("p",{style:sub},data.pagination.total + " Master payout records · Newest first"),
    ...data.rows.map(r => h("article",{key:r.payoutId,style:box},
      h("div",{style:flow},h("strong",{style:{fontSize:18,color:"#f5f7fb"}},usd(r.requestedAmountUsd)),
        h("span",{style:{fontSize:12,color:r.incidentReview?"#ffc485":"#bdc9dc"}},
          r.incidentReview ? "Incident review · External settlement unverified" : "Check external settlement")),
      h("div",{style:{...flow,marginTop:6}},h("span",{style:sub},r.method+" · "+amount(r.settlementAmount,r.settlementCurrency)+" recorded"),
        h("span",{style:sub},"Recorded status · "+r.recordedStatus)),
      h("div",{style:{...sub,marginTop:9,overflowWrap:"anywhere"}},r.accountId+" · "+r.payoutId),
      h("div",{style:sub},time(r.paidAt||r.requestedAt)+" · "+
        (r.verification==="ADMIN_ENTRY_ONLY"?"Manual admin entry":"External evidence required")+" · "+
        (r.ownerSignatureRecorded?"Owner signature on file":"No personal signature on file")),
      h("details",{style:{marginTop:12}},h("summary",{style:{cursor:"pointer",color:"#c7d8ff",fontSize:13}},"Audit timeline"),
        r.events.length ? h("ol",{style:{marginTop:9}},...r.events.map((event,i)=>
          h("li",{key:i,style:{...sub,...flow}},h("span",null,event.action.replace(/^PAYOUT_/,"").replaceAll("_"," ")),
            h("time",null,time(event.at))))) : h("p",{style:sub},"No audit events recorded.")))),
    pagination);
}

export function integrateHistory(source) {
  function replace(a,b) {
    assert.equal(source.split(a).length,2,"Unexpected payout dashboard boundary: "+a.slice(0,40));
    source=source.replace(a,()=>b);
  }
  replace('id:`payouts`,label:`Payouts`','id:`payouts`,label:`Payout history`');
  replace('payouts:[`Payouts`,`Payout eligibility and review workflow`]','payouts:[`Payout history`,`Master payout records and approval history`]');
  replace('e.id===`payouts`?Ae(`FINANCE_WRITE`)', 'e.id===`payouts`?y?.role==="SUPER_ADMIN"&&y?.aal==="aal2"');
  replace('o===`payouts`?`/payouts?limit=${k}${n}${e}${t}`','o===`payouts`?`/audit?view=payout-history&limit=${k}${n}`');
  replace('We=![`partners`,`overview`','We=![`payouts`,`partners`,`overview`');
  const start=source.indexOf('at=()=>{let e=He.filter(e=>e.status===`REQUESTED`)');
  const end=source.indexOf(',ot=()=>',start);
  assert(start>0 && end>start && end-start<10000);
  const component = PayoutHistory.toString().replaceAll("\r\n","\n");
  return source.slice(0,start)+'at=()=>('+component+')({react:q,data:c,pagination:(0,J.jsx)(gb,{pagination:c?.pagination,onPage:Fe,pageSize:k,onPageSize:e=>{A(e),O(1)}})})'+source.slice(end);
}
