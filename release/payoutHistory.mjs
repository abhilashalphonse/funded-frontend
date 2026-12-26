import assert from "node:assert/strict";

// The held view never mounts a code request or confirmation control.
// Only the verified admin loader supplies data. Never fetch transfer details.
export function PayoutHistory({ react, data, pagination, adminFetch, refresh }) {
  const h = react.createElement;
  const sub = { color: "#b1b8c5", fontSize: 12, lineHeight: 1.65 };
  if (data?.view !== "payout-history" || typeof data.readOnly !== "boolean" || !Array.isArray(data.rows)) {
    return h("p", {role:"status",style:sub}, "Payout history is unavailable. Financial actions remain disabled.");
  }
  const enabled = data.readOnly === false && data.approvalMethod === "EMAIL_OTP" && typeof adminFetch === "function";
  function Confirmation({ row }) {
    const [challenge,setChallenge] = react.useState(null);
    const [busy,setBusy] = react.useState(false);
    const [note,setNote] = react.useState("");
    const [done,setDone] = react.useState(false);
    const [tick,setTick] = react.useState(Date.now);
    react.useEffect(()=>{
      if (!challenge || done) return;
      const timer = setInterval(()=>setTick(Date.now()),1000);
      return ()=>clearInterval(timer);
    },[challenge,done]);
    const endpoint = "/payouts/" + encodeURIComponent(row.payoutId);
    async function send() {
      if(busy || done) return;
      setBusy(true);setNote("");
      try {
        const response = await adminFetch(endpoint + "/owner-code",{method:"POST",body:"{}"});
        if (!response?.challengeId || !Number.isFinite(Date.parse(response.expiresAt))) throw Error();
        setChallenge(response);setTick(Date.now());
        setNote("Check your owner inbox. Compare the payout ID, amount and beneficiary before approving. Only the newest code works.");
      } catch(e) {
        setNote(e.status===429 ? "Please wait before requesting another code." : "Code unavailable. Refresh the payout before trying again.");
      } finally {setBusy(false);}
    }
    async function submit(event) {
      event.preventDefault();
      if(busy || done || !challenge || Date.now() >= Date.parse(challenge.expiresAt)) return;
      const input=event.currentTarget.elements.namedItem("approvalCode");
      const code=input.value;
      if(!/^[0-9]{8}$/.test(code))return;
      input.value="";
      setBusy(true);setNote("");
      try {
        const response=await adminFetch(endpoint+"/action",{method:"POST",body:JSON.stringify({
          action:"APPROVE",ownerProof:{challengeId:challenge.challengeId,code}
        })});
        if(response?.status!=="APPROVED" || response.payoutId!==row.payoutId)throw Error();
        setDone(true);setNote("Approval recorded. No funds sent.");
        if(refresh) void refresh();
      } catch(e) {
        setNote(e.code==="PAYOUT_OTP_INVALID" ? "Code invalid or expired. Check your latest email." : "Approval unconfirmed. Refresh the history before trying again.");
      } finally {setBusy(false);}
    }
    const expired=challenge && tick>=Date.parse(challenge.expiresAt);
    const wait=challenge ? Math.max(0,Math.ceil((Date.parse(challenge.resendAfter)-tick)/1000)) : 0;
    const button={padding:"9px 14px",borderRadius:8,fontSize:13,fontWeight:600,background:"#dce9ff",color:"#101524"};
    return h("div",{style:{marginTop:16}},
      !done && h("button",{type:"button",style:{...button,opacity:busy||wait?0.6:1},disabled:busy||wait>0,onClick:send},
        wait?"Resend in "+wait+"s":challenge?"Resend email code":"Send owner email code"),
      h("p",{style:{...sub,marginTop:8},role:"status"},expired && !done?"Code expired. Request a new code.":note),
      challenge && !done && !expired && h("form",{key:challenge.challengeId,onSubmit:submit,style:{...flow,marginTop:10}},
        h("label",{style:sub},"8-digit email code",
          h("input",{name:"approvalCode",type:"text",inputMode:"numeric",pattern:"[0-9]{8}",required:true,
            autoComplete:"one-time-code",maxLength:8,disabled:busy,style:{display:"block",fontSize:18,
              border:"1px solid #475569",borderRadius:8,background:"#0b0c10",color:"#fff",letterSpacing:3,width:170,padding:"7px 12px"}})),
        h("button",{type:"submit",disabled:busy,style:button},"Approve "+usd(row.requestedAmountUsd))));
  }
  const time = stamp => stamp ? new Date(stamp).toISOString().slice(0,19).replace("T"," ") + " UTC" : "Time unavailable";
  const amount = (n, currency) => Number.isFinite(n) && /^[A-Z]{3}$/.test(currency)
    ? new Intl.NumberFormat("en-US",{style:"currency",currency}).format(n) : "Unavailable";
  const usd = n => amount(n,"USD");
  const box = { border:"1px solid #2a2e36",borderRadius:13,background:"#101216",padding:"16px 18px",minWidth:0 };
  const flow = { display:"flex",gap:12,justifyContent:"space-between",flexWrap:"wrap",alignItems:"center" };
  return h("section", { "aria-label":enabled?"Owner payout review":"Read-only payout history",style:{display:"grid",gap:12} },
    h("div",{style:{...box,background:"#201a10",borderColor:"#594323"}},
      h("strong",{style:{color:"#f8ce81",fontSize:15}}, enabled?"Owner approval · Email code required":"Payouts on hold · Read only"),
      h("p",{style:{...sub,color:"#e1d3b9",marginTop:5}},
        enabled?"Review the exact details in your email. Approval does not transfer funds.":"Owner approval requires an email code. Codes and transfers are disabled during the hold. A paid status alone cannot confirm a bank transfer.")),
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
        (r.ownerEmailVerified?"Owner email code verified":"No owner email approval recorded")),
      enabled && r.canRequestCode === true && !r.incidentReview && !r.ownerEmailVerified &&
        ["REQUESTED","REVIEWING"].includes(r.recordedStatus) && h(Confirmation,{row:r}),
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
  return source.slice(0,start)+'at=()=>('+component+')({react:q,data:c,adminFetch:U,refresh:Me,pagination:(0,J.jsx)(gb,{pagination:c?.pagination,onPage:Fe,pageSize:k,onPageSize:e=>{A(e),O(1)}})})'+source.slice(end);
}
