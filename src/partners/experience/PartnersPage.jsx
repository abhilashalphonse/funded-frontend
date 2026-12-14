import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown, Menu } from "lucide-react";
import logo from "../../assets/ACG.png";
import architecture from "../../assets/partners-architecture.webp";
import Footer from "../../components/ui/Footer.jsx";
import { fetchPartnerProgrammes, submitPartnerApplication } from "../api.js";
import { forgetReferral, persistedReferral } from "../navigation.js";
import { ActionFeedback, Feedback, Field } from "./components.jsx";
import { countryOptions } from "./countries.js";
import { useAction, useResource } from "./hooks.js";
import { applicationPayload, estimateCommission, moneyMinor, programmes } from "./model.js";
import "./partners-landing.css";

const marketing = {
  INSTITUTIONAL: {
    headline: "Turn education into opportunity.",
    description: "For trading academies and educational institutions that want to deliver greater value to their students through exclusive institutional benefits and a dedicated partnership experience.",
    benefits: ["Tailored institutional programmes", "Dedicated partner workspace", "Student progression insights", "Exclusive commercial opportunities", "Co-branded marketing assets", "Long-term business collaboration"],
    audience: "Trading academies and educators",
    focus: "Student engagement and progression",
    cta: "Become an Institutional Partner",
  },
  AFFILIATE: {
    headline: "Turn influence into opportunity.",
    description: "For creators, publishers and trading communities growing alongside ACG Funded. The approved referral policy includes lifetime attribution and commission on eligible repeat purchases.",
    audience: "Creators and communities",
    focus: "Content-led customer referrals",
    cta: "Register your interest",
  },
  IB: {
    headline: "Build a stronger trading network.",
    description: "For introducing brokers and established networks. The approved referral policy will be complemented by additional trading-volume commissions when the IB programme opens.",
    audience: "Brokers and trading networks",
    focus: "Network development",
    cta: "Register your interest",
  },
};

const steps = [
  ["Claim.", "Deliver exclusive student benefits through a dedicated institutional workspace."],
  ["Promote.", "Connect your community with approved institutional opportunities when promotions are available."],
  ["Earn.", "Build long-term commercial value through the approved referral programme when earnings become available."],
];

function intakeLabel(programme, enabled) {
  return enabled ? programme.id === "INSTITUTIONAL" ? "Applications open" : "Interest registration open" : "Intake closed";
}

function useLandingMetadata() {
  useEffect(() => {
    const title = document.title;
    const metadata = [
      [document.querySelector('meta[name="description"]'), "content", "Explore institutional, affiliate and introducing broker partnerships with ACG Funded."],
      [document.querySelector('link[rel="canonical"]'), "href", "https://acgfunded.com/partners"],
    ];
    const previous = metadata.map(([element, attr]) => element?.getAttribute(attr));
    document.title = "ACG Partners | ACG Funded";
    metadata.forEach(([element, attr, value]) => element?.setAttribute(attr, value));
    return () => {
      document.title = title;
      metadata.forEach(([element, attr], index) => {
        if (previous[index] != null) element?.setAttribute(attr, previous[index]);
        else element?.removeAttribute(attr);
      });
    };
  }, []);
}

function Header({ portalEnabled, catalogueReady }) {
  const links = [["#programmes", "Programmes"]];
  if (catalogueReady) links.push(["#referral-policy", "Referral policy"], ["#institutional-experience", "How it works"]);
  return <header className="pl-header">
    <div className="pl-wrap">
      <a className="pl-brand" href="/" aria-label="ACG Funded home"><img src={logo} width="80" alt="ACG Funded" /></a>
      <nav className="pl-nav" aria-label="Partners navigation">
        {links.map(([href, label]) => <a href={href} key={href}>{label}</a>)}
      </nav>
      {portalEnabled && <a className="pl-button pl-button--nav" href="/partners/portal">Partner Sign In <ArrowUpRight size={14} aria-hidden="true" /></a>}
      <details className="pl-mobile-nav">
        <summary aria-label="On this page"><Menu size={21} aria-hidden="true" /></summary>
        <nav aria-label="Partners navigation">
          {links.map(([href, label]) => <a href={href} key={href} onClick={event => {
            event.currentTarget.closest("details").open = false;
          }}>{label}</a>)}
        </nav>
      </details>
    </div>
  </header>;
}

function Hero({ portalEnabled }) {
  return <section className="pl-hero" aria-labelledby="partners-heading">
    <img className="pl-hero-art" src={architecture} width="1440" height="960" alt="" fetchPriority="high" />
    <div className="pl-wrap pl-hero-inner">
      <p className="pl-kicker">ACG Partners</p>
      <h1 id="partners-heading">Built for<br />shared growth.</h1>
      <p className="pl-lede">Empower your community. Expand your business. Build a lasting partnership with ACG Funded.</p>
      <div className="pl-actions">
        <a className="pl-button pl-button--primary" href="#programmes">Explore partnerships <ArrowDown size={16} aria-hidden="true" /></a>
        {portalEnabled && <a className="pl-button pl-button--secondary" href="/partners/portal">Partner Sign In <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </div>
    </div>
  </section>;
}

function ProgrammeList({ enabled, onChoose, commissionEnabled }) {
  return <section className="pl-wrap pl-section" id="programmes" aria-labelledby="programmes-heading">
    <div className="pl-section-intro">
      <h2 id="programmes-heading">Find your partnership.</h2>
      <p>Three ways to work with ACG Funded, shaped around the people you serve.</p>
    </div>
    <div className="pl-programmes">
      {programmes.map(programme => {
        const { headline, description, benefits, cta } = marketing[programme.id];
        const available = enabled(programme.id);
        return <article className="pl-programme" key={programme.id}>
          <div className="pl-programme-label">
            <h3>{programme.name}</h3>
            <p className="pl-status" data-available={available}>{intakeLabel(programme, available)}</p>
          </div>
          <div className="pl-programme-story">
            <p className="pl-programme-headline">{headline}</p>
            <p>{description}</p>
            {benefits && <ul className="pl-benefits">{benefits.map(benefit => <li key={benefit}><Check size={14} aria-hidden="true" />{benefit}</li>)}</ul>}
            {programme.id === "AFFILIATE" && !commissionEnabled && <p className="pl-programme-note">Referral purchases and earnings are currently paused.</p>}
            {programme.id === "IB" && <p className="pl-programme-note">Trading-volume commissions are planned.{!commissionEnabled && " Referral purchases and earnings are currently paused."}</p>}
          </div>
          {available && <a className="pl-text-link pl-programme-cta" href="#apply" onClick={() => onChoose(programme.id)}>
            {cta}<ArrowUpRight size={16} aria-hidden="true" />
          </a>}
        </article>;
      })}
    </div>
  </section>;
}

function Calculator({ rate, commissionEnabled }) {
  const [input, setInput] = useState("");
  const estimate = estimateCommission(input, rate);
  const invalid = input !== "" && estimate === null;
  return <div className="pl-calculator">
    <div>
      <h3>Referral earnings calculator</h3>
      <p>Model potential commission on eligible purchase revenue after discounts and excluding taxes. This is an illustration of the approved policy. Actual earnings depend on qualifying purchases and are never guaranteed.</p>
      {!commissionEnabled && <p className="pl-calculator-status">Referral earnings are currently paused.</p>}
    </div>
    <div className="pl-calculator-control">
      <Field label="Eligible purchase revenue (USD)">
        <span className="pl-money-field">
          <span aria-hidden="true">$</span>
          <input inputMode="decimal" placeholder="0.00" maxLength={15} value={input} onChange={event => setInput(event.target.value)} aria-invalid={invalid} aria-describedby={invalid ? "pl-amount-error" : undefined} />
        </span>
      </Field>
      {invalid && <p className="pl-input-error" id="pl-amount-error">Enter a USD amount with up to two decimal places.</p>}
      <div className="pl-result" aria-live="polite">
        <span>Illustrative commission</span>
        <output>{estimate === null ? "—" : moneyMinor(estimate, "USD")}</output>
      </div>
    </div>
  </div>;
}

function ReferralPolicy({ rate, commissionEnabled }) {
  return <section className="pl-referral" id="referral-policy" aria-labelledby="referral-heading">
    <div className="pl-wrap pl-section">
      <div className="pl-referral-grid">
        <div className="pl-rate">
          <p className="pl-kicker">Approved referral policy</p>
          <p className="pl-rate-number">{rate / 100}<span>%</span></p>
          <p className="pl-rate-label">Fixed referral commission</p>
          {!commissionEnabled && <p className="pl-status" data-available="false">Referral purchases and earnings are currently paused.</p>}
        </div>
        <div className="pl-referral-details">
          <h2 id="referral-heading">A fixed rate for lasting relationships.</h2>
          <dl>
            <div><dt>Lifetime attribution</dt><dd>Eligible referred customers stay attributed to their original partner under the policy.</dd></div>
            <div><dt>Repeat purchases</dt><dd>Commission also applies to repeat purchases of eligible paid Challenge and Instant Accounts.</dd></div>
            <div><dt>One rate</dt><dd>There are no commission tiers. Additional IB earnings based on trading volume are planned.</dd></div>
          </dl>
        </div>
      </div>
      <Calculator rate={rate} commissionEnabled={commissionEnabled} />
    </div>
  </section>;
}

function InstitutionalExperience() {
  return <section className="pl-wrap pl-section pl-institution" id="institutional-experience" aria-labelledby="institutional-heading">
    <div className="pl-section-intro">
      <p className="pl-kicker">Institutional workspace</p>
      <h2 id="institutional-heading">The tools to run your partnership.</h2>
    </div>
    <div className="pl-steps">
      {steps.map(([title, detail]) => <section key={title}>
        <h3>{title}</h3><p>{detail}</p>
      </section>)}
    </div>
  </section>;
}

function PayoutProof() {
  return <section className="pl-wrap" aria-labelledby="proof-heading">
    <div className="pl-proof">
      <div className="pl-proof-emblem" aria-hidden="true"><BadgeCheck strokeWidth={0.85} /></div>
      <div className="pl-proof-copy">
        <p className="pl-kicker">Live Payout Proof</p>
        <h2 id="proof-heading">Achievements worth sharing.</h2>
        <p>Eligible student payouts can generate verified certificates. With the student’s consent, institutions can share those achievements using co-branded marketing assets.</p>
      </div>
    </div>
  </section>;
}

function Comparison({ enabled }) {
  return <section className="pl-wrap pl-section pl-comparison" aria-labelledby="comparison-heading">
    <h2 id="comparison-heading">Compare programmes.</h2>
    <table aria-labelledby="comparison-heading">
      <thead><tr><th scope="col">Programme</th><th scope="col">Designed for</th><th scope="col">Partnership focus</th><th scope="col">Intake</th></tr></thead>
      <tbody>{programmes.map(programme => {
        const { audience, focus } = marketing[programme.id];
        const available = enabled(programme.id);
        return <tr key={programme.id}>
          <th scope="row">{programme.name}</th>
          <td>{audience}<span className="pl-mobile-focus">{focus}</span></td><td>{focus}</td>
          <td><span className="pl-status" data-available={available}>{intakeLabel(programme, available)}</span></td>
        </tr>;
      })}</tbody>
    </table>
  </section>;
}

function Application({ programme, enabled, onChoose }) {
  const action = useAction();
  const receipt = useRef(null);
  const [submitted, setSubmitted] = useState(null);
  const { field } = programme;

  useEffect(() => { if (submitted) receipt.current?.focus(); }, [submitted]);

  if (submitted === programme.id) return <div className="pl-form-panel pl-confirmation" tabIndex={-1} ref={receipt}>
    <BadgeCheck size={32} strokeWidth={1.4} aria-hidden="true" />
    <h3>{submitted === "INSTITUTIONAL" ? "Application received." : "Interest registered."}</h3>
    <p role="status">Thank you. ACG Funded has received your submission.</p>
    <button className="pl-text-link" type="button" onClick={() => setSubmitted(null)}>Submit another enquiry <ArrowRight size={16} aria-hidden="true" /></button>
  </div>;

  return <form className="pl-form-panel pl-form" onSubmit={event => {
    event.preventDefault();
    if (!enabled(programme.id)) return;
    const payload = applicationPayload(programme, new FormData(event.currentTarget));
    void action.run(async () => {
      const result = await submitPartnerApplication(payload);
      if (result?.received !== true) throw new Error("Submission could not be confirmed. Please try again.");
      setSubmitted(programme.id);
    });
  }}>
    <fieldset disabled={action.busy} className="pl-form-fields">
      <div className="px-field"><label htmlFor="pl-programme">Programme</label>
        <span className="pl-select">
          <select id="pl-programme" value={programme.id} onChange={event => onChoose(event.target.value)}>
            {programmes.map(item => <option value={item.id} key={item.id} disabled={!enabled(item.id)}>{item.name}</option>)}
          </select><ChevronDown size={16} aria-hidden="true" />
        </span>
      </div>
      <div className="pl-form-grid">
        <Field label="Full name"><input name="name" autoComplete="name" required maxLength={120} /></Field>
        <Field label="Work email"><input name="email" type="email" autoComplete="email" required maxLength={254} /></Field>
        <Field label="Organisation name"><input name="organisationName" autoComplete="organization" required maxLength={180} /></Field>
        <div className="px-field"><label htmlFor="pl-country">Country or territory</label>
          <span className="pl-select">
            <select id="pl-country" name="countryCode" autoComplete="country" required defaultValue="">
              <option value="" disabled>Select a country or territory</option>
              {countryOptions.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select><ChevronDown size={16} aria-hidden="true" />
          </span>
        </div>
        <Field label={programme.fieldLabel} key={field}>
          <input name={field} required {...(field === "studentCount" ? { type: "number", min: 1, max: 10000000 } : { maxLength: 500 })} />
        </Field>
        <Field label="Website (optional)"><input name="website" type="url" autoComplete="url" maxLength={300} /></Field>
      </div>
      <Field label="Tell us about your organisation"><textarea name="description" rows={4} required maxLength={1500} /></Field>
      <label hidden>Fax<input name="fax" tabIndex={-1} autoComplete="off" /></label>
      <div className="pl-form-end">
        <button className="pl-button pl-button--primary" type="submit">{action.busy ? "Submitting…" : programme.id === "INSTITUTIONAL" ? "Submit application" : "Register your interest"} <ArrowRight size={16} aria-hidden="true" /></button>
        <p>See how we use your information in our <a href="/legal/privacy-policy">Privacy Policy</a>.</p>
      </div>
    </fieldset>
    <ActionFeedback action={action} />
  </form>;
}

export default function PartnersPage({ portalEnabled = true, commissionEnabled = false } = {}) {
  useLandingMetadata();
  const catalogue = useResource("public-programmes", fetchPartnerProgrammes);
  const [selection, setSelection] = useState(null);
  const [referralSaved, setReferralSaved] = useState(() => Boolean(persistedReferral()));
  const offered = catalogue.data?.programmes;
  const rate = catalogue.data?.referralCommissionBps;
  const ready = Array.isArray(offered) && rate === 3000;
  const enabled = id => offered?.some(item => item.category === id && item.applicationsEnabled === true) ?? false;
  const firstOpen = programmes.find(item => enabled(item.id));
  const programme = (enabled(selection) && programmes.find(item => item.id === selection)) || firstOpen;

  return <div className="partners-landing">
    <a className="pl-skip-link" href="#main-content">Skip to content</a>
    <Header portalEnabled={portalEnabled} catalogueReady={ready} />
    <main id="main-content">
      <Hero portalEnabled={portalEnabled} />
      {ready ? <>
        <ProgrammeList enabled={enabled} onChoose={setSelection} commissionEnabled={commissionEnabled} />
        <ReferralPolicy rate={rate} commissionEnabled={commissionEnabled} />
        <InstitutionalExperience />
        <PayoutProof />
        <Comparison enabled={enabled} />
        <section className="pl-wrap pl-section pl-application" id="apply" aria-labelledby="application-heading">
          <div className="pl-application-copy">
            <p className="pl-kicker">Partnership enquiries</p>
            <h2 id="application-heading">Let’s work together.</h2>
            <p>Apply for an institutional partnership or register your interest in the Affiliate or IB programme.</p>
          </div>
          {programme ? <Application programme={programme} enabled={enabled} onChoose={setSelection} /> : <p role="status">Partnership intake is currently closed.</p>}
        </section>
      </> : <section className="pl-wrap pl-section" id="programmes">
        <Feedback error={catalogue.error} onRetry={catalogue.error && catalogue.error.code !== "PARTNERS_UNAVAILABLE" ? catalogue.reload : undefined}>
          {catalogue.loading ? "Loading partnership programmes…" : "Partnership programmes are currently unavailable."}
        </Feedback>
      </section>}
    </main>
    {referralSaved && <div className="pl-wrap">
      <button className="pl-text-link" type="button" onClick={() => { forgetReferral(); setReferralSaved(false); }}>Clear saved referral on this browser</button>
    </div>}
    <Footer homeHref="/" />
  </div>;
}
