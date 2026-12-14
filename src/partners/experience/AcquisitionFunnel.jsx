import { useCallback, useId, useState } from "react";
import { CircleHelp, TrendingUp } from "lucide-react";
import { DataState, Feedback } from "./components.jsx";
import { PortalEmpty } from "./PortalUI.jsx";
import { useResource } from "./hooks.js";
import { moneyMinor } from "./model.js";
import "./acquisition-funnel.css";

const formatCount = value => new Intl.NumberFormat().format(value);
const formatRate = value => value == null ? "—" : new Intl.NumberFormat(undefined, {
  style: "percent", maximumFractionDigits: 1,
}).format(value / 10_000);
const day = value => value.toISOString().slice(0, 10);
const today = () => day(new Date());

const stages = [
  ["checkout", "Started checkout"],
  ["firstPaid", "Made a first paid purchase", "firstPaidBps"],
  ["repeat", "Made a repeat purchase", "repeatBps"],
];
const paths = [
  ["trials", "Activated a Free Trial"],
  ["institutional", "Activated an institutional Challenge"],
  ["traded", "Completed a first trade"],
];

function initialDates() {
  const prior = new Date();
  prior.setUTCDate(prior.getUTCDate() - 29);
  return { from: day(prior), to: today() };
}

function Cohort({ cohort }) {
  const referral = cohort.source === "REFERRAL";
  const title = referral ? "Referral links" : "Institutional student claims";
  return <article className="paf-cohort">
    <div className="paf-cohort-heading">
      <h4>{title}</h4>
      <p>{referral ? "Cohort starts on the referral visit." : "Cohort starts on the first institutional activation."}</p>
    </div>
    <dl className="paf-stages">
      {referral && <div><dt>Referral visitors</dt><dd>{formatCount(cohort.visitors)}</dd></div>}
      <div><dt>{referral ? "Verified registrations" : "Students acquired"}</dt><dd>{formatCount(cohort.customers)}
        {referral && <span aria-label="Share of referral visitors">{formatRate(cohort.registrationBps)}</span>}</dd></div>
      {stages.map(([key, label, rate]) => <div key={key}>
        <dt>{label}</dt><dd>{formatCount(cohort[key])}{rate && <span aria-label={key === "repeat" ? "Share of first-time purchasers" : "Share of acquired customers"}>{formatRate(cohort[rate])}</span>}</dd>
      </div>)}
    </dl>
    <dl className="paf-paths">
      {paths.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{formatCount(cohort[key])}</dd></div>)}
    </dl>
  </article>;
}

export default function AcquisitionFunnel({ read, compactEmpty = false }) {
  const heading = useId();
  const [dates, setDates] = useState(initialDates);
  const [draft, setDraft] = useState(dates);
  const key = dates.from + ":" + dates.to;
  const load = useCallback(signal => read({ ...dates, signal }), [dates, read]);
  const resource = useResource(key, load);
  return <section className="paf" aria-labelledby={heading}>
    <header className="paf-heading">
      <div>
        <h3 id={heading}><TrendingUp aria-hidden="true" size={19} />Acquisition funnel</h3>
        <p>Follow each acquisition cohort from referral or student claim to purchase.</p>
      </div>
      <form className="paf-filter" onSubmit={event => {
        event.preventDefault();
        if (draft.from !== dates.from || draft.to !== dates.to) setDates(draft);
      }}>
        <label>From <input type="date" required value={draft.from} max={draft.to || today()}
          onChange={event => setDraft(value => ({ ...value, from: event.target.value }))} /></label>
        <label>To <input type="date" required value={draft.to} min={draft.from} max={today()}
          onChange={event => setDraft(value => ({ ...value, to: event.target.value }))} /></label>
        <button className="px-button px-secondary" type="submit">Apply dates</button>
      </form>
    </header>
    <DataState resource={resource} loading="Loading acquisition cohorts…">{data => {
      if (!data?.commerce || !Array.isArray(data.sources)) return <Feedback>Acquisition data is currently unavailable.</Feedback>;
      const { revenueMinor, earnedMinor, currency } = data.commerce;
      const empty = compactEmpty && data.sources.length > 0 &&
        data.sources.every(cohort => cohort.customers === 0 && (cohort.visitors === 0 || cohort.visitors == null));
      return <>
        <dl className="paf-finance" aria-label="Commerce activity in the selected dates">
          <div><dt>Referred revenue</dt><dd>{moneyMinor(revenueMinor, currency)}</dd><span>Confirmed purchase value</span></div>
          <div><dt>Earned commissions</dt><dd>{moneyMinor(earnedMinor, currency)}</dd><span>Net of posted reversals</span></div>
        </dl>
        {empty ? <PortalEmpty title="No acquisition activity in these dates.">Choose another date range to review referred visitors and student activations.</PortalEmpty>
          : <div className="paf-cohorts">{data.sources.map(cohort => <Cohort key={cohort.source} cohort={cohort} />)}</div>}
        <details className="paf-method">
          <summary><CircleHelp size={16} aria-hidden="true" /> How these metrics are counted</summary>
          <p>Dates are in UTC. The selected dates group visits and student activations. Later outcomes appear through today. Referral visitors are counted per consenting browser. Customer milestones count each acquired customer once per cohort. Free Trials, institutional Challenges and first trades are optional paths.</p>
          <p>Registration is measured against referral visitors, first purchases against acquired customers, and repeat purchases against first-time purchasers. Checkout counts a signed-in checkout visit or created order. Revenue and net commission are dated by order confirmation and ledger posting, respectively. Revenue includes {moneyMinor(data.commerce.exclusiveRevenueMinor, currency)} from orders assigned to an exclusive promotion.</p>
        </details>
      </>;
    }}</DataState>
  </section>;
}
