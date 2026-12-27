import assert from "node:assert/strict";

export function PartnerWithdrawals({ react, api }) {
  const h = react.createElement;
  const [data, setData] = react.useState(null);
  const [method, setMethod] = react.useState("UPI");
  const [busy, setBusy] = react.useState(false);
  const [note, setNote] = react.useState("");
  const key = react.useRef(null);
  const path = "/manual-withdrawals";
  react.useEffect(() => {
    const controller = new AbortController();
    api(path, {signal:controller.signal}).then(d => { if (!controller.signal.aborted) setData(d); })
      .catch(() => { if (!controller.signal.aborted) setNote("Could not load your balance. Refresh to try again."); });
    return () => controller.abort();
  }, [api]);
  const flow = {display:"flex", gap:14, flexWrap:"wrap", alignItems:"center"};
  const box = {padding:18, borderRadius:14, border:"1px solid #68788c55", display:"grid", gap:14, minWidth:0};
  const money = (n, currency="USD") => new Intl.NumberFormat("en-US",{style:"currency",currency}).format(Number(n)/100);
  const input = {padding:11, width:"100%", background:"#ffffff", borderRadius:7, border:"1px solid #8896a8", color:"#121822"};
  const field = (name,label,opts={}) => h("label",{key:name,style:{display:"grid",gap:6,fontSize:13}},label,
    h("input",{name,style:input,required:true,disabled:busy,autoComplete:"off",maxLength:100,...opts}));
  async function submit(body,form) {
    if (busy) return;
    setBusy(true);setNote("");
    try {
      const row = await api(path,{method:"POST",body});
      if (!row?.payoutId) throw Error();
      key.current=null;
      form?.reset();
      setNote(body.cancel ? "Request cancelled." : "Request received. Approval and transfer are manual.");
      setData(await api(path));
    } catch (e) {
      setNote(e.status===400 || e.status===409 ? e.message : "Request status unknown. Refresh and check your balance before trying again.");
    } finally {setBusy(false);}
  }
  function request(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const {amount,...destination}=Object.fromEntries(new FormData(form));
    const [whole,part=""]=amount.split(".");
    const cents=BigInt(whole)*100n+BigInt(part.padEnd(2,"0"));
    if (cents<BigInt(data.minimumMinor) || cents>BigInt(data.availableMinor)) {
      setNote("Enter an amount between the minimum and your available balance.");
      return;
    }
    key.current ||= crypto.randomUUID();
    void submit({key:key.current,amountMinor:String(cents),method,destination},form);
  }
  return h("section",{style:box,"aria-label":"Partner withdrawals"},
    h("h3",{style:{fontSize:19,margin:0}},"Partner withdrawals"),
    note && h("p",{role:"status"},note),
    !data ? !note && h("p",null,"Loading balance…") : h(react.Fragment,null,
      h("div",{style:flow},...[["Available",data.availableMinor],["Clearing",data.pendingMinor],["Reserved",data.reservedMinor],["Paid",data.paidMinor]].map(([label,n])=>
        h("div",{key:label,style:{flex:"1 1 115px"}},h("small",null,label),h("div",{style:{fontWeight:650,fontSize:18}},money(n))))),
      !data.eligible ? h("p",null,"Review the current agreement in Promote to request withdrawals.") :
        h("p",null,"Commission clears after seven days. The minimum request is "+money(data.minimumMinor)+". ACG pays manually in INR after owner approval. The INR quote is valid for 30 minutes. Cancel and resubmit if it expires."),
      data.eligible && Number(data.availableMinor)>=data.minimumMinor && data.reservedMinor==="0" &&
      h("form",{onSubmit:request,onChange:()=>{key.current=null;},style:{display:"grid",gap:14}},
        h("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,210px),1fr))",gap:12}},
          field("amount","Withdrawal amount (USD)",{inputMode:"decimal",pattern:"[0-9]{1,12}([.][0-9]{1,2})?"}),
          h("label",{style:{display:"grid",gap:6,fontSize:13}},"Payment method",
            h("select",{style:input,value:method,disabled:busy,onChange:e=>setMethod(e.target.value)},
              h("option",{value:"UPI"},"UPI"),h("option",{value:"BANK"},"Indian bank transfer"))),
          field("beneficiaryName","Account holder name"),
          ...(method==="UPI" ? [field("upiId","UPI ID"),field("phoneNumber","Phone number",{type:"tel"})] :
            [field("accountNumber","Account number",{inputMode:"numeric"}),field("ifsc","IFSC"),field("bankName","Bank name"),field("branch","Branch")])
        ),
        h("button",{type:"submit",className:"px-button px-primary",style:{justifySelf:"start"},disabled:busy},"Request withdrawal")),
      ...data.items.map(r=>h("div",{key:r.payoutId,style:{...flow,borderTop:"1px solid #8794ab55",paddingTop:12}},
        h("strong",null,money(r.amountMinor)+" · "+money(r.inrMinor,"INR")+" · "+r.method),
        h("span",null,r.status==="APPROVED"?"Approved · Awaiting manual transfer":r.status),
        h("small",null,new Date(r.requestedAt).toLocaleString()),
        r.status==="REQUESTED" && h(react.Fragment,null,
          h("small",null,"Quote expires "+new Date(r.expiresAt).toLocaleString()),
          h("button",{type:"button",className:"px-button px-secondary",disabled:busy,onClick:()=>submit({cancel:r.payoutId})},"Cancel request"))))));
}

export function integratePartnerManual(source) {
  function replace(from,to) {
    assert.equal(source.split(from).length,2,"Partner withdrawal integration boundary "+from.slice(0,40));
    source=source.replace(from,()=>to);
  }
  const component = PartnerWithdrawals.toString().replaceAll("\r\n","\n");
  replace("function Ux({api:e,financeHold:t,",component+"\nfunction Ux({api:e,financeHold:t,manualInr:manual,");
  replace("api:d,financeHold:s?.financeHold,canWithdraw:",'api:d,financeHold:s?.financeHold,manualInr:s?.manualInr===true&&c.has("WITHDRAWAL_REQUEST"),canWithdraw:');
  replace('title:`Earnings and activity`}),r&&','title:`Earnings and activity`}),manual&&q.createElement(PartnerWithdrawals,{react:q,api:e,key:i}),r&&');
  replace("Master payout records and approval history","Master and partner payout approvals");
  replace('data.pagination.total + " Master payout records · Newest first"', 'data.pagination.total + " Master records" + (data.partnerTotal==null?"":" · "+data.partnerTotal+" partner records") + " · Newest first in each group"');
  replace("...data.rows.map(r => h(\"article\"", "...[...(data.partnerRows||[]), ...data.rows].map(r => h(\"article\"");
  replace('const endpoint = "/payouts/" +', 'const [verificationRef,verify] = react.useState("");\n    const endpoint = (row.partner?"/partner-manual/":"/payouts/") +');
  replace('const valid=!receipt || (draft.transferred', 'const valid=!receipt ? (!row.partner || (details && /^[A-Za-z0-9][A-Za-z0-9:_.\\/-]{2,79}$/.test(verificationRef))) : (draft.transferred');
  replace('body:receipt?JSON.stringify(draft):"{}"', 'body:JSON.stringify(receipt?draft:row.partner?{verificationRef}:{})');
  replace('...(receipt?draft:{action:"APPROVE"}),ownerProof:', '...(receipt?draft:{action:"APPROVE",...(row.partner&&{verificationRef})}),ownerProof:');
  replace('receipt && !done && h("div",{style:{display:"grid",gap:10,marginBottom:14}},',`
      row.partner && !receipt && !done && h("div",{style:{display:"grid",gap:10,marginBottom:14}},
        h("strong",{style:{color:"#f8ce81"}},"Partner request · Verify before approving"),
        h("p",{style:sub},"Confirm the beneficiary with a known partner contact. Enter the reference for that check. Do not pay until approval is recorded."),
        h("button",{type:"button",style:{...button,justifySelf:"start"},disabled:busy,onClick:details?()=>{setDetails(null);verify("");setChallenge(null);}:reveal},
          details?"Hide beneficiary":"Review partner beneficiary"),
        details && h("div",{style:{...box,overflowWrap:"anywhere",color:"#eef3ff"}},
          h("strong",null,details.beneficiaryName),h("div",null,details.upiId||details.accountNumber+" / "+details.ifsc)),
        details && h("label",{style:sub},"Destination verification reference",
          h("input",{type:"text",autoComplete:"off",disabled:busy,maxLength:80,value:verificationRef,
            onChange:e=>{setChallenge(null);verify(e.target.value);},style:{display:"block",width:"100%",padding:9,background:"#0b0c10",color:"#fff",border:"1px solid #475569",borderRadius:8}}))),
      receipt && !done && h("div",{style:{display:"grid",gap:10,marginBottom:14}},`);
  return source;
}
