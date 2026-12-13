import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Building2, Network, UsersRound } from "lucide-react";
import { fetchPartnerProgrammes, submitPartnerApplication } from "../api.js";
import { ActionFeedback, Feedback, Field, PartnerHeader } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";
import { applicationPayload, estimateCommission, moneyMinor, programmes } from "./model.js";

const icons = [Building2, UsersRound, Network];

function Application({ programme }) {
  const action = useAction();
  if (action.result?.received) return <Feedback>Thank you. ACG Funded has received your submission.</Feedback>;
  return <form className="px-form" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    void action.run(async () => {
      const receipt = await submitPartnerApplication(applicationPayload(programme, new FormData(form)));
      if (receipt?.received !== true) throw new Error("Submission could not be confirmed. Please try again.");
      return receipt;
    });
  }}>
    <div className="px-grid2">
      <Field label="Full name"><input name="name" autoComplete="name" required maxLength={120} /></Field>
      <Field label="Work email"><input name="email" type="email" autoComplete="email" required maxLength={254} /></Field>
      <Field label="Organisation name"><input name="organisationName" autoComplete="organization" required maxLength={180} /></Field>
      <Field label="Country code (two letters)"><input name="countryCode" autoComplete="country" required pattern="[a-zA-Z]{2}" maxLength={2} placeholder="PT" /></Field>
      <Field label="Website (optional)"><input name="website" type="url" autoComplete="url" maxLength={300} /></Field>
      <Field label={programme.fieldLabel}><input name={programme.field} required {...(programme.field === "studentCount" ? { type: "number", min: 1, max: 10000000 } : { maxLength: 500 })} /></Field>
    </div>
    <Field label="Tell us about your organisation"><textarea name="description" rows={4} required maxLength={1500} /></Field>
    <label hidden>Fax<input name="fax" tabIndex={-1} autoComplete="off" /></label>
    <div><button className="px-button" disabled={action.busy}>{action.busy ? "Submitting…" : "Submit " + (programme.id === "INSTITUTIONAL" ? "application" : "interest")}</button></div>
    <ActionFeedback action={action} />
  </form>;
}

function Calculator({ rate }) {
  const [input, setInput] = useState("");
  const estimate = estimateCommission(input, rate);
  return <section className="px-calculator" id="calculator" aria-labelledby="calc-heading">
    <div><p className="px-kicker">Commission estimate</p><h2 id="calc-heading">What could your referrals earn?</h2>
      <p>Enter eligible referral revenue to estimate commission at the fixed 30% rate.</p></div>
    <div className="px-calculator-form">
      <Field label="Eligible referral revenue (USD)"><input inputMode="decimal" placeholder="0.00" maxLength={15} value={input} onChange={event => setInput(event.target.value)} aria-invalid={Boolean(input && estimate === null)} aria-describedby="estimate-help" /></Field>
      <div id="estimate-help" className="px-small">{input && estimate === null ? "Enter a positive USD amount with up to two decimal places." : "Illustrative estimate based on the amount you enter."}</div>
      <div className="px-result" aria-live="polite"><span>Estimated commission</span><strong>{estimate === null ? "—" : moneyMinor(estimate, "USD")}</strong></div>
    </div>
  </section>;
}

export default function PartnersPage({ portalEnabled = true, commissionEnabled = false } = {}) {
  const catalogue = useResource("public-programmes", fetchPartnerProgrammes);
  const [selection, setSelected] = useState(null);
  const offered = catalogue.data?.programmes ?? [];
  const enabled = id => offered.some(item => item.category === id && item.applicationsEnabled === true);
  const selected = selection ?? programmes.find(item => enabled(item.id))?.id ?? programmes[0].id;
  const programme = programmes.find(item => item.id === selected);
  const rate = catalogue.data?.referralCommissionBps;
  const ready = Array.isArray(catalogue.data?.programmes) && rate === 3000;
  const choose = id => setSelected(id);
  return <div className="px-app px-public">
    <PartnerHeader>{portalEnabled && <a href="/partners/portal">Partner Sign In <ArrowUpRight size={15} /></a>}</PartnerHeader>
    {!ready ? <main className="px-wrap px-journey">
      <h1>ACG Partners</h1>
      <Feedback error={catalogue.error} onRetry={catalogue.error && catalogue.error.code !== "PARTNERS_UNAVAILABLE" ? catalogue.reload : undefined}>{catalogue.loading ? "Loading partnership programmes…" : "Partnership programmes are currently unavailable."}</Feedback>
      <a className="px-button px-secondary" href="/">Explore ACG Funded</a>
    </main> : <main>
      <section className="px-hero">
        <div className="px-wrap px-hero-inner">
          <div className="px-hero-content">
            <p className="px-kicker">ACG Funded / Partners</p>
            <h1>Partner with<br />ACG Funded.</h1>
            <p className="px-lede">Give your students or community a path to simulated trading. {commissionEnabled ? "Earn a fixed 30% commission on eligible referral revenue." : "Referral purchases and commission earnings are currently paused."}</p>
            <div className="px-actions">
              <a className="px-button" href="#programmes">Explore programmes <ArrowDown size={16} /></a>
              {portalEnabled && <a className="px-button px-secondary" href="/partners/portal">Partner Sign In <ArrowRight size={16} /></a>}
            </div>
          </div>
          <div className="px-hero-rate"><strong>30<span>%</span></strong><span>{commissionEnabled ? "Fixed referral commission" : "Approved rate when earnings open"}</span></div>
        </div>
      </section>
      <div className="px-wrap">
        <section className="px-section" id="programmes">
          <p className="px-kicker">Partnership programmes</p><h2>Find your programme.</h2>
          <div className="px-programmes">
            {programmes.map((item, index) => {
              const Icon = icons[index];
              return <article key={item.id}>
                <span className="px-programme-icon"><Icon size={22} strokeWidth={1.5} /></span>
                <h3>{item.name}</h3><div className="px-audience">{item.audience}</div>
                <p>{item.description}</p>
                {enabled(item.id) ? <a href="#apply" onClick={() => choose(item.id)}>{item.action} <ArrowRight size={16} /></a> : <span className="px-muted">Intake currently closed</span>}
              </article>;
            })}
          </div>
          <div className="px-table-scroll" tabIndex={0} role="region" aria-label="Programme comparison">
            <table className="px-table"><caption>Compare programmes</caption><thead><tr><th scope="col">Programme</th><th scope="col">Benefit</th><th scope="col">Referral rate</th><th scope="col">Availability</th></tr></thead>
              <tbody>{programmes.map(item => <tr key={item.id}><th scope="row">{item.name}</th><td>{item.benefit}</td><td>{commissionEnabled && item.id === "INSTITUTIONAL" ? "30%" : "30% policy · earnings paused"}</td><td>{item.id === "INSTITUTIONAL" ? "Portal access by invitation" : "Operations deferred"}{enabled(item.id) && <span className="px-muted px-cell-line">{item.id === "INSTITUTIONAL" ? "Applications open" : "Interest registration open"}</span>}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
        {commissionEnabled && <Calculator rate={rate} />}
        {offered.some(item => enabled(item.category)) && <section className="px-section px-apply" id="apply">
          <div><p className="px-kicker">Partner applications</p><h2>Tell us about your business.</h2><p>Choose a programme to submit your details for review.</p></div>
          <div>
            <Field label="Programme"><select value={selected} onChange={event => choose(event.target.value)}>{programmes.map(item => <option value={item.id} key={item.id} disabled={!enabled(item.id)}>{item.name}</option>)}</select></Field>
            {enabled(selected) ? <Application key={selected} programme={programme} /> : <Feedback>Select an open programme to continue.</Feedback>}
          </div>
        </section>}
      </div>
    </main>}
    <footer className="px-footer"><div className="px-wrap"><span>ACG Funded</span><a href="/">Back to ACG Funded <ArrowUpRight size={14} /></a></div></footer>
  </div>;
}
