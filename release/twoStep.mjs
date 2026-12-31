import assert from 'node:assert/strict';

export const acceptedHash = 'f5a8f18bf85c5ca11b1a8f6826560aea7e5ec213a2ce473bcc7058a34f147d1c';

export const rows = [
  ['2-Step exposure rules (V3)', 'V3 applies to both phases of retail and institutional 2-Step Challenges and the Master accounts approved from them. If you agree to V3 terms covering Master, the limits apply from your first Master trade. Otherwise, your dashboard will show a separate notice. These rules do not apply to 1-Step, Instant or Free Trial accounts.'],
  ['Existing Challenges and Masters', 'Review the notice for each eligible account. Your current rules continue until you accept and ACG Trader confirms there are no open positions or pending orders. Accepting for an existing Master covers that account only. Earlier trades, results and payout terms stay unchanged.'],
  ['Gold and FX', 'Under V3, XAUUSD (gold) has maximum leverage of 1:25. FX remains at up to 1:100. Other instruments keep their standard limits. Lower account or instrument limits still apply.'],
  ['50% margin cap', 'When adding exposure, total used margin after the order must be at most 50% of projected equity. At $5,000 projected equity, the limit is $2,500. With $1,800 already in use, up to $700 remains. The platform checks pending orders at placement and again when triggered. At execution, trading costs and the opening price spread can reduce equity.'],
  ['If you reach the cap', 'An order above the cap is rejected. This alone does not fail your Challenge or Master account or close positions. You can still reduce or close positions. The 3% net floating loss level, measured against the starting balance, is monitored only. It adds no breach or pause. Your daily loss, maximum loss and stop-loss rules stay the same.'],
];

export function TwoStepNotice({ React, base, token, id }) {
  const h = React.createElement;
  const [data, setData] = React.useState(null);
  const [checked, check] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);
  const sequence = React.useRef(0);
  const load = React.useCallback(async (notice = null) => {
    const current = ++sequence.current;
    setBusy(true);
    setError(false);
    try {
      const session = await token();
      if (!session) throw Error();
      const body = notice ? { action: 'accept', accepted: true, version: notice.version, noticeHash: notice.noticeHash, noticeId: notice.noticeId } : { action: 'notice' };
      const response = await fetch(base + '/api/customer/accounts/' + encodeURIComponent(id) + '/two-step-exposure', {
        method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + session, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw Error();
      const json = await response.json();
      if (current === sequence.current) { setData(json.data); check(false); }
    } catch {
      if (current === sequence.current) { setError(true); check(false); }
    } finally { if (current === sequence.current) setBusy(false); }
  }, [base, token, id]);
  React.useEffect(() => { load(); return () => { sequence.current++; }; }, [load]);
  React.useEffect(() => {
    if (data?.status !== 'WAITING' || busy || error) return;
    const timer = setTimeout(() => load(), 60000);
    return () => clearTimeout(timer);
  }, [data, busy, error, load]);
  if (!data && !error) return null;
  const button = (text, run, disabled = false) => h('button', { type:'button', onClick:run, disabled:disabled || busy,
    style:{ background:'#f2f5f7',color:'#101923',padding:'9px 15px',borderRadius:8,fontWeight:600,opacity:disabled||busy ? 0.55 : 1 } }, text);
  return h('section', { 'aria-label':'2-Step exposure rules', style:{padding:18,marginBottom:16,border:'1px solid #394550',borderRadius:14,background:'#131a22',color:'#e4ebf2',fontSize:14,lineHeight:1.55} },
    h('strong',null,(data?.scope === 'MASTER' ? '2-Step Master exposure rules · ' : '2-Step exposure rules · ') + id),
    h('a',{href:'/rules#execution',style:{marginLeft:12,textDecoration:'underline',color:'#93d4ff'}},'Read rules'),
    error ? h('div',{role:'alert'},'Unable to verify the current rules. ',button('Check again',()=>load())) :
    data?.status === 'ACTIVE' ? h('div',null,'V3 active · Gold up to 1:25 · Total used margin up to 50% of projected equity') :
    data?.status === 'WAITING' ? h('div',{role:'status'},'Activation pending. Your current rules continue until the account has no positions or pending orders and ACG Trader confirms the switch. ',button('Refresh',()=>load())) :
    data?.status === 'NOTICE' && data.noticeId && h(React.Fragment,null,
      h('p',{style:{margin:'10px 0'}},data.notice),
      h('label',{style:{display:'block',marginBottom:12}},h('input',{type:'checkbox',checked,disabled:busy,onChange:e=>check(e.target.checked)}),data.scope === 'MASTER'
        ? ' I accept these rules for this Master account.'
        : ' I accept these rules for the remaining phases of this 2-Step Challenge and the Master account I receive if approved.'),
      button(busy?'Saving…':'Accept rules',()=>checked && load(data),!checked)));
}

export function integrateTwoStep(source) {
  function insert(before, after) {
    assert.equal(source.split(before).length,2,'Unexpected 2-Step release anchor: ' + before);
    source = source.replace(before, () => after);
  }
  insert('Updated 22 December 2026','Updated 31 December 2026');
  const leverage = '(0,J.jsx)(Ub,{title:`Leverage`,children:`The standard ceilings';
  insert(leverage, rows.map(([title,children])=>'(0,J.jsx)(Ub,'+JSON.stringify({title,children})+'),').join('') +
    '(0,J.jsx)(Ub,{title:`Standard leverage`,children:`Except for V3 gold above, the standard ceilings');
  const disclosure = '(0,J.jsx)(`a`,{href:`/rules#execution`,target:`_blank`,rel:`noopener noreferrer`,style:{display:`block`,fontSize:13,lineHeight:1.55,textDecoration:`underline`},children:`2-Step V3 rules · Gold up to 1:25 · Total used margin up to 50% of projected equity · Review both phases and Master`})';
  const retail = '(0,J.jsx)(ny,{checked:b,onChange:x})';
  insert('let m=u?oy.filter', 'let [acceptV3,setAcceptV3]=(0,q.useState)(!1),m=u?oy.filter');
  insert('z=!!_&&I&&b&&S!==Hv.PROCESSING', 'z=!!_&&I&&b&&(se?.step!==`2step`||acceptV3)&&S!==Hv.PROCESSING');
  insert('confirmedPrice:L,confirmedPricingVersion:', '...se?.step===`2step`&&acceptV3&&{acceptedExposureHash:"'+acceptedHash+'"},confirmedPrice:L,confirmedPricingVersion:');
  const agree = '(0,J.jsx)(ny,{checked:acceptV3,onChange:setAcceptV3,children:`I accept the V3 rules for both phases and the Master account I receive if approved.`})';
  insert(retail,'se?.step===`2step`&&'+disclosure+',se?.step===`2step`&&'+agree+','+retail);
  const claim = '(0,J.jsxs)(`label`,{className:`px-check`,children:[(0,J.jsx)(`input`,{type:`checkbox`,required:!0}),`I have read and accept the challenge rules.`]})';
  insert('body:{offerRevision:t}', 'body:{offerRevision:t,acceptedExposureHash:"'+acceptedHash+'"}');
  insert(claim,disclosure+','+claim.replace('I have read and accept the challenge rules.', 'I accept the challenge rules, including V3 for both phases and the Master account I receive if approved.'));
  const overview = 'instantDailyPause:V}),g===`overview`&&B&&';
  insert(overview,overview+'B.accountId&&B.accountMode===`CHALLENGE`&&(!B.challengeType||B.challengeType===`TWO_STEP`)&&(0,J.jsx)(TwoStepNotice,{React:q,base:U_,token:p,id:B.accountId},B.accountId+"-"+B.status),g===`overview`&&B&&');
  return source + '\n' + TwoStepNotice.toString() + '\n';
}
