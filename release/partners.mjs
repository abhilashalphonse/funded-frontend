import assert from 'node:assert/strict';

// Only inserted in the pinned AppRoot. q and J are its React and JSX bindings.
// Use ordinary links so the destinations also work in new tabs.
function PartnerNavigation({ mobile, login, closeMenu }) {
  const box = q.useRef(null);
  const trigger = q.useRef(null);
  const [open, setOpen] = q.useState(false);
  const id = mobile ? 'partners-mobile-links' : 'partners-desktop-links';
  q.useEffect(() => {
    if (!open) return;
    const dismiss = event => {
      if (!box.current?.contains(event.target)) setOpen(false);
    };
    const mode = window.matchMedia('(min-width: 48rem)');
    const collapse = () => setOpen(false);
    document.addEventListener('pointerdown', dismiss);
    mode.addEventListener('change', collapse);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      mode.removeEventListener('change', collapse);
    };
  }, [open]);
  const links = [
    ['Institutional Partnership', '/partners#institutional'],
    ['Affiliate Programme', '/partners#affiliate'],
  ];
  if (login) links.push(['Partner Login', '/partners/portal']);
  return J.jsxs('div', {
    ref: box, className: mobile ? 'acgp-mobile' : 'acgp-desktop',
    onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); },
    onKeyDown: e => {
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    },
    children: [
      J.jsxs('button', {
        type: 'button', ref: trigger, 'aria-expanded': open, 'aria-controls': id,
        onClick: () => setOpen(v => !v),
        children: ['Partners', J.jsx('span', { 'aria-hidden': true })],
      }),
      J.jsx('div', {
        id, hidden: !open,
        children: links.map(([label, href]) => J.jsx('a', {
          href, onClick: () => { setOpen(false); closeMenu?.(); }, children: label,
        }, href)),
      }),
    ],
  });
}

// No API catalogue or application/checkout components while intake is locked.
// Render only the public presentation components already shipped with the site.
function PartnerInformation() {
  nx();
  const closed = () => false;
  return J.jsxs('div', { className: 'partners-landing', children: [
    J.jsx('a', { className: 'pl-skip-link', href: '#main-content', children: 'Skip to content' }),
    J.jsx(rx, { portalEnabled: true, catalogueReady: true }),
    J.jsxs('main', { id: 'main-content', children: [
      J.jsx(ix, { portalEnabled: true }),
      J.jsx(ax, { enabled: closed, commissionEnabled: false }),
      J.jsx(sx, { rate: 3000, commissionEnabled: false, commissionRoutes: [], commissionBasis: 'PUBLIC_INFORMATION' }),
      J.jsx(cx, {}), J.jsx(lx, {}), J.jsx(ux, { enabled: closed }),
      J.jsx('section', { className: 'pl-wrap pl-section', children:
        J.jsx('p', { children: 'New applications are currently closed. Existing partners can sign in to their workspace.' }) }),
    ] }),
    J.jsx(am, { homeHref: '/' }),
  ] });
}

function useProgrammeAnchor() {
  q.useEffect(() => {
    const navigate = () => {
      const hash = window.location.hash;
      if (hash !== '#institutional' && hash !== '#affiliate') return;
      const card = document.getElementById(hash.slice(1));
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'start' });
    };
    navigate();
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
}

const css = `
.acgp-desktop{position:relative;font-size:13px;font-weight:500;color:var(--color-storefront-secondary,#ccc)}
.acgp-mobile{font-size:14px;font-weight:600;color:white}
:is(.acgp-desktop,.acgp-mobile)>button{display:flex;align-items:center;gap:7px;min-height:44px;cursor:pointer}
.acgp-mobile>button{width:100%;padding:0 5px;justify-content:space-between}
:is(.acgp-desktop,.acgp-mobile)>button span{width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg)}
:is(.acgp-desktop,.acgp-mobile)>button[aria-expanded=true] span{transform:translateY(2px) rotate(225deg)}
.acgp-desktop>div{position:absolute;top:calc(100% + 4px);left:50%;transform:translateX(-50%);min-width:230px;border:1px solid #ffffff24;background:#141517;box-shadow:0 16px 38px #0008;border-radius:14px;padding:6px}
.acgp-mobile>div{padding:0 0 10px 6px}
:is(.acgp-desktop,.acgp-mobile) a{display:flex;align-items:center;min-height:44px;padding:0 12px;color:#dedfe2;border-radius:9px}
:is(.acgp-desktop,.acgp-mobile) a:is(:hover,:focus-visible){color:white;background:#ffffff10}
:is(.acgp-desktop,.acgp-mobile) a[href="/partners/portal"]{border-top:1px solid #ffffff1a;color:white;font-weight:600}
.acgp-desktop>button:is(:hover,[aria-expanded=true]){color:white}
.partners-landing .pl-programme[id]{scroll-margin-top:90px}
.partners-landing .pl-programme:focus:not(:focus-visible){outline:none}
@media(min-width:48rem) and (max-width:60rem){
nav[aria-label="Primary navigation"]:has(.acgp-desktop)>.storefront-container{gap:6px;padding-inline:10px}
nav[aria-label="Primary navigation"] div:has(>.acgp-desktop){gap:9px}
}
@media(min-width:48rem) and (max-width:51rem){
nav[aria-label="Primary navigation"]:has(.acgp-desktop)>.storefront-container :is(a,button,.acgp-desktop){font-size:12px}
}
`;

export function includePartners(code) {
  function edit(before, after) {
    assert.equal(code.split(before).length, 2, 'Unexpected Partners boundary: ' + before);
    code = code.replace(before, () => after);
  }
  edit('partnersEnabled:!!D?.publicPage,partnerReferral:A',
    'partnersEnabled:D?.portal===true?"portal":!!D?.publicPage,partnerReferral:A');
  for (const [prefix, mobile] of [['children:m.map(({label:e,href:t})=>', false],
    ['children:m.map(({label:e,href:t},n)=>', true]]) {
    edit(prefix, prefix + 't==="/partners"?J.jsx(PartnerNavigation,{mobile:' + mobile +
      ',login:i==="portal"' + (mobile ? ',closeMenu:()=>s(false)' : '') + '},t):');
  }
  edit('return e.screen===`public`&&t.publicPage?',
    'return e.screen==="public"&&t.publicPage===false&&t.portal===true?J.jsx(PartnerInformation,{}):e.screen===`public`&&t.publicPage?');
  edit('function ax({enabled:e,onChoose:t,commissionEnabled:n}){',
    'function ax({enabled:e,onChoose:t,commissionEnabled:n}){useProgrammeAnchor();');
  edit('className:`pl-programme`,children:', 'className:`pl-programme`,id:r.id.toLowerCase(),tabIndex:-1,children:');
  edit('n===`CONFIRMED_PURCHASE_INCLUDING_TAX`?`Estimate commission',
    'n==="PUBLIC_INFORMATION"?"Enter eligible revenue to see an illustrative estimate.":n===`CONFIRMED_PURCHASE_INCLUDING_TAX`?`Estimate commission');
  edit('function nm({onSignIn:', [PartnerNavigation, PartnerInformation, useProgrammeAnchor].join('\n') + '\nfunction nm({onSignIn:');
  return code;
}

export function addStyles(html) {
  assert.equal(html.split('</head>').length, 2);
  return html.replace('</head>', '<style>' + css + '</style></head>');
}
