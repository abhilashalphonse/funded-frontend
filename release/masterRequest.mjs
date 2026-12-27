import assert from "node:assert/strict";

export function MasterRequest({ react, account, overview, token, base, refresh }) {
  const h=react.createElement, [open,show]=react.useState(false), [busy,wait]=react.useState(false);
  const [method,choose]=react.useState("UPI"), [error,warn]=react.useState("");
  const [review,set]=react.useState(null), [done,finish]=react.useState(false);
  const locked=react.useRef(false);
  const limit=Number(overview.ledger.availableUsd);
  const box={marginTop:16,padding:16,background:"#101114",border:"1px solid #303236",borderRadius:12,fontSize:13,lineHeight:1.55};
  const field={display:"block",marginTop:5,width:"100%",padding:"10px 12px",color:"white",background:"#08090b",border:"1px solid #40434a",borderRadius:7,fontSize:16};
  const button={padding:"11px 16px",borderRadius:8,fontSize:13,fontWeight:600,background:"white",color:"#101114",opacity:busy?0.6:1};
  const muted={color:"#bbc0cd",marginTop:6};
  if(done) return h("p",{role:"status",style:box},"Request submitted for owner review. You can track it in payout history.");
  if(!open) return h("button",{type:"button",style:{...button,marginTop:20},onClick:()=>show(true)},"Request payout");
  function input(name,label,options={}) {
    return h("label",{key:name,style:{display:"block",marginTop:12,color:"#ddd"}},label,
      h("input",{name,required:true,autoComplete:"off",maxLength:128,style:field,...options}));
  }
  async function submit(event) {
    event.preventDefault();
    if(locked.current) return;
    const draft=review || Object.fromEntries(new FormData(event.currentTarget));
    locked.current=true; wait(true); warn("");
    try {
      const session=await token();
      if(!session) throw Error("Sign in again before requesting a payout.");
      const amountUsd=Number(draft.amountUsd);
      const path=base+"/api/customer/accounts/"+encodeURIComponent(account)+"/"+(review?"payouts":"payout-quote");
      const payload=review?{method,amountUsd,quoteId:review.quote.quoteId,idempotencyKey:review.key,destination:review.destination}:{method,amountUsd};
      if(review && Date.parse(review.quote.quoteExpiresAt)<=Date.now()) {
        set(null); throw Error("This quote expired. Review a new quote.");
      }
      const response=await fetch(path,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session},body:JSON.stringify(payload)});
      const {data,message}=await response.json();
      if(!response.ok) throw Error(message||"Unable to process this request. Check payout history.");
      if(review) {
        if(data?.payout?.accountId!==account || !data.payout.payoutId) throw Error("Check payout history before retrying.");
        set(null); finish(true); refresh(); return;
      }
      const quote=data?.quote;
      if(data?.accountId!==account || quote?.method!==method || quote.requestedAmountUsd!==amountUsd ||
        !quote.quoteId || !(Date.parse(quote.quoteExpiresAt)>Date.now()) || quote.quoteStatus!=="LOCKED" ||
        quote.settlementCurrency!=="INR" || !(quote.settlementAmount>0)) throw Error("A current INR quote is unavailable.");
      const {amountUsd:unused,...destination}=draft;
      set({amountUsd,quote,destination,key:crypto.randomUUID()});
    } catch(e) { warn(e instanceof TypeError || e instanceof SyntaxError ? "Connection interrupted. Check payout history before retrying." : e.message); }
    finally {locked.current=false;wait(false);}
  }
  return h("form",{style:box,onSubmit:submit,autoComplete:"off"},
    h("h3",{style:{fontSize:16,fontWeight:600}},review?"Review your payout":"Request a manual payout"),
    h("p",{style:muted},"Master · "+account+" · Owner approval required"),
    h("fieldset",{disabled:busy||!!review,hidden:!!review},
      input("amountUsd","Amount in USD",{type:"number",min:"0.01",step:"0.01",max:limit,defaultValue:limit.toFixed(2)}),
      h("label",{style:{display:"block",marginTop:12}},"Payment method",
        h("select",{style:field,value:method,onChange:e=>{choose(e.target.value);warn("");}},
          h("option",{value:"UPI"},"UPI"),h("option",{value:"BANK"},"Bank transfer"))),
      input("beneficiaryName","Account holder name"),
      method==="UPI"?[input("upiId","UPI ID"),input("phoneNumber","Phone number",{type:"tel"})]:
        [input("accountNumber","Account number",{inputMode:"numeric"}),input("ifsc","IFSC"),input("bankName","Bank name"),input("branch","Branch")]),
    review && h("div",{style:{marginTop:16,overflowWrap:"anywhere"}},
      h("strong",{style:{fontSize:18}},new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(review.quote.settlementAmount)),
      h("p",{style:muted},"For $"+review.amountUsd.toFixed(2)+" USD · ACG covers fees"),
      h("p",{style:{marginTop:10}},method==="BANK"?"Bank transfer":"UPI"," · ",review.destination.beneficiaryName),
      h("p",null,method==="UPI"?review.destination.upiId+" · "+review.destination.phoneNumber:
        [review.destination.bankName,review.destination.branch,review.destination.accountNumber,review.destination.ifsc].join(" · ")),
      h("p",{style:muted},"Quote expires "+new Date(review.quote.quoteExpiresAt).toLocaleTimeString()+". Check your details before submitting.")),
    error && h("p",{role:"alert",style:{color:"#ffbf99",marginTop:12}},error),
    h("div",{style:{display:"flex",gap:18,marginTop:18,alignItems:"center",flexWrap:"wrap"}},
      h("button",{type:"submit",disabled:busy,style:button},busy?"Please wait…":review?"Submit request":"Review INR quote"),
      h("button",{type:"button",disabled:busy,onClick:()=>{warn("");review?set(null):show(false);}},review?"Edit details":"Cancel")));
}

export function integrateMaster(source) {
  const start=source.indexOf("function z_({account:e,savedDetails:t})");
  const button=source.indexOf("f&&(0,J.jsxs)(`div`,{className:`mt-6 flex flex-col gap-2 sm:flex-row sm:items-center`",start);
  const end=source.indexOf("]})]}),(0,J.jsx)(`div`,{className:`border-t border-white/[0.07]",button);
  assert(start>0 && button>start && end>button && end-button<750);
  assert(source.slice(button,end).includes("New payout requests are temporarily unavailable."));
  const banner="Payouts are on hold. Financial actions are disabled.";
  assert.equal(source.split(banner).length,2);
  const component=MasterRequest.toString().replaceAll("\r\n","\n");
  const mount='!o&&!a&&r?.accountId===e.accountId&&r.accountStage==="MASTER"&&r.eligibility?.manualInr===true&&r.eligibility.canRequest===true&&!_&&(0,J.jsx)(MasterRequest,{react:q,account:e.accountId,overview:r,token:n,base:S_,refresh:s},e.accountId)';
  return (source.slice(0,start)+component+"\n"+source.slice(start,button)+mount+source.slice(end+3))
    .replace(banner,"Automatic payouts are disabled. Check Payout history for manual approval status.")
    .replace("Provider-specific payout limits are enforced from provider configuration instead of being hardcoded in ACG.","Manual transfers require owner approval.");
}
