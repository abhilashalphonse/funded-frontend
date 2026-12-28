import assert from "node:assert/strict";

// Let the existing route parser validate the partner slug and product for both URL formats.
export function referralPath(path) {
  return path.replace(/^\/join\//, "/r/");
}

export function storefrontTarget(href, product, offer, parseSelection) {
  const url = new URL(href, "https://storefront.invalid");
  const selection = parseSelection(url.search);
  // Only public product anchors belong in the address bar. Consent is never inferred from a visit.
  return { selection, path: product || offer ? "/" + url.hash : "/" };
}

function ReferralLanding({route, release, onLand}) {
  const [target] = q.useState(() => bt(route, release, location));
  q.useLayoutEffect(() => {
    const {selection, path} = storefrontTarget(target.href, route.product, target.offer, St);
    At(target.offer);
    history.replaceState(history.state, "", path);
    onLand(selection);
  }, [target, onLand, route.product]);
  return null;
}

export function ReferralChoice({react, slug, saved, busy, error, save, decline}) {
  const h = react.createElement;
  return h("div", {className:"acg-invite", role:"group", "aria-label":"Referral preference"},
    h("svg", {width:16, height:16, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor",
      strokeWidth:1.75, strokeLinecap:"round", "aria-hidden":true},
      h("path",{d:"M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"})),
    h("div", {className:"acg-invite-copy"},
      h("strong",null,saved ? "You already have a saved referral." : ["Referral code ", h("bdi",{key:"code"},slug)]),
      " ", saved ? "Clearing it here won’t affect a verified account." :
        "Save on this browser for up to 30 days. Applies when you verify a new account.",
      error && h("div",{role:"alert"},error)),
    h("div",{className:"acg-invite-actions"},
      h("button",{type:"button",disabled:busy,onClick:save},busy ? "Saving…" : saved ? "Keep referral" : "Save referral"),
      h("button",{type:"button",disabled:busy,onClick:decline},saved ? "Clear referral" : "No thanks")));
}

export const inviteStyles = `
.acg-invite{display:flex;align-items:center;gap:10px;margin:10px 0 18px;font-size:13px;line-height:1.55;color:#aaaeb8}
.acg-invite svg{flex:none}
.acg-invite-copy{overflow-wrap:anywhere;min-width:0}
.acg-invite strong{color:#e5e7eb;font-weight:550;margin-right:4px}
.acg-invite-actions{display:flex;gap:18px;margin-left:auto;white-space:nowrap;padding-left:8px}
.acg-invite button{min-height:36px;font:inherit;font-weight:550;color:#dddfe3;cursor:pointer;background:none;border:0;padding:0}
.acg-invite button:first-child{color:#a7c7ff}
.acg-invite button:hover,.acg-invite button:focus-visible{text-decoration:underline;text-underline-offset:4px;color:#fff}
.acg-invite button:disabled{opacity:.6;cursor:wait}
.acg-invite [role=alert]{color:#ffb5bd}
@media(max-width:850px){
.acg-invite{display:grid;grid-template-columns:16px minmax(0,1fr);align-items:start;gap:2px 9px;margin:14px 0}
.acg-invite svg{margin-top:2px}
.acg-invite-actions{grid-column:2;margin:0;padding:0;gap:22px;flex-wrap:wrap;row-gap:0}
.acg-invite button{min-height:40px}
.acg-invite strong{display:block}
}`;

export function integrateReferralLanding(source) {
  function edit(before, after) {
    assert.equal(source.split(before).length,2,"Unexpected referral boundary " + before.slice(0,50));
    source = source.replace(before, () => after);
  }
  edit('value:`/r/`+ot(a)+t','value:`/join/`+ot(a)+t');
  edit('E=yt(window.location.pathname)', 'E=yt(referralPath(window.location.pathname))');
  edit('function hS({route:e,release:t})','function hS({route:e,release:t,onLand})');
  edit('hS,{route:E,release:D}', 'hS,{route:E,release:D,onLand:k}');
  edit('children:`Loading ACG Partners…`','children:e.screen==="referral"?null:`Loading ACG Partners…`');
  edit('dS,{route:e,release:t}', 'ReferralLanding,{route:e,release:t,onLand}');
  // Do not reload the app or expose partnerRef while switching to the storefront.
  const start = source.indexOf('function dS({route:e,release:t})');
  const end = source.indexOf('function fS(',start);
  assert(start>0 && end>start && end-start<500);
  edit(source.slice(start,end),[referralPath,storefrontTarget,ReferralLanding,ReferralChoice].join("\n")+"\n");
  // Clean previously shared query links after capturing the validated choice in memory.
  const registration = '(0,q.useEffect)(()=>{if(!j||!S?.id||!S.email_confirmed_at||D?.publicPage';
  edit(registration,'q.useLayoutEffect(()=>{if(!E&&location.pathname==="/"&&O.slug&&new URLSearchParams(location.search).has("partnerRef"))_t()},[O.slug,E?.screen]),'+registration);
  // Keep the original API request, consent field, error handling and storage boundaries.
  const view = source.indexOf('return(0,J.jsxs)(`section`,{"aria-label":`Referral preference`');
  const next = source.indexOf('function Rv(',view);
  assert(view>0 && next>view && next-view<2000);
  edit(source.slice(view,next),
    'return J.jsx(ReferralChoice,{react:q,slug:e,saved:n,busy:i,error:o,save:()=>void c(),decline:()=>{n&&kt(),t()}})}');
  return source;
}
