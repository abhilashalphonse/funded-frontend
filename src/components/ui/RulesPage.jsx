import { useEffect } from 'react';
import logo from '../../assets/ACG.png';
import Footer from './Footer';
import ChallengeFloors from './ChallengeFloors';
import {
  STEP_TYPES, ACCOUNT_SIZE_CONFIG, DEFAULT_RULES, RULE_BOUNDS,
  DEFAULT_COMMERCIAL_CONFIG, PROFIT_SPLIT_OPTIONS,
} from '../../utils/challengeRules.js';
import { orderLimits } from '../../utils/tradingLimits.js';

const terms = '/legal/terms-and-conditions';
const links = [
  ['challenges', 'Challenges'], ['loss-limits', 'Loss limits'], ['execution', 'Orders & margin'],
  ['permissions', 'News & weekends'], ['payouts', 'Master payouts'], ['instant', 'Instant V5'],
  ['conduct', 'Trading conduct'],
];
const usd = amount => '$' + amount.toLocaleString('en-US');
const link = 'text-white underline decoration-white/40 underline-offset-4 hover:decoration-white';
const options = DEFAULT_COMMERCIAL_CONFIG;

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-white/10 py-10 sm:py-12">
      <h2 className="mb-5 text-2xl font-semibold leading-tight tracking-tight text-white sm:text-3xl">{title}</h2>
      {children}
    </section>
  );
}

function Rule({ title, children }) {
  return (
    <div className="grid gap-2 py-4 sm:grid-cols-[minmax(160px,1fr)_3fr] sm:gap-8">
      <h3 className="font-semibold text-white">{title}</h3>
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
  );
}

function Challenge({ step }) {
  const size = ACCOUNT_SIZE_CONFIG[step];
  const defaults = DEFAULT_RULES[step];
  const two = step === STEP_TYPES.TWO_STEP;
  const rows = [
    ...(two ? [['Phase 1 target', 'phase1ProfitTarget'], ['Phase 2 target', 'phase2ProfitTarget']]
      : [['Profit target', 'profitTarget']]),
    ['Daily loss', 'dailyLoss'], ['Maximum loss', 'maxLoss'], ['Days per phase', 'minTradingDays'],
  ];
  return (
    <article className="rounded-2xl border border-white/[0.12] bg-white/[0.025] p-4 sm:p-6">
      <h3 className="text-xl font-semibold text-white">{two ? '2-Step' : '1-Step'}</h3>
      <p className="mb-5 mt-1 text-sm">{usd(size.min)}–{usd(size.max)} in {usd(size.step)} steps</p>
      <table className="w-full text-left text-[13px] tabular-nums sm:text-sm">
        <caption className="sr-only">{two ? '2-Step' : '1-Step'} Challenge rules</caption>
        <thead className="text-xs text-[#a2aab8]">
          <tr><th scope="col" className="pb-2 font-medium">Objective</th>
            <th scope="col" className="pb-2 text-right font-medium">Default</th>
            <th scope="col" className="pb-2 text-right font-medium">Range</th></tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => {
            const { min, max } = RULE_BOUNDS[key];
            const unit = key === 'minTradingDays' ? '' : '%';
            return <tr className="border-t border-white/10" key={key}>
              <th scope="row" className="py-3 font-normal">{label}</th>
              <td className="py-3 text-right font-semibold text-white">{defaults[key]}{unit}</td>
              <td className="whitespace-nowrap py-3 pl-2 text-right">{min}{unit}–{max}{unit}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </article>
  );
}

export default function RulesPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Rules | ACG Funded';
    const target = document.getElementById(window.location.hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'auto' });
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <div id="top" className="min-h-screen bg-[#05060A] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <a href="/" aria-label="ACG Funded home"><img src={logo} width={82} alt="ACG Funded" /></a>
          <a href={terms} className="text-sm text-[#bdc3cf] hover:text-white">Terms &amp; Conditions ↗</a>
        </div>
      </header>
      <main className="mx-auto max-w-[1080px] px-5 text-[15px] leading-7 text-[#b3bac7] [overflow-wrap:anywhere] sm:px-8">
        <div className="pb-9 pt-12 sm:pt-16">
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#a5aebb]">Updated 22 December 2026</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">Trading rules</h1>
          <p className="mt-5 max-w-3xl text-base leading-7">
            Your checkout confirmation and dashboard show the limits on your simulated account.
            For ACG Instant V5, see the <a className={link} href="#instant">separate Instant rules</a>.
          </p>
          <nav aria-label="Trading rules sections" className="mt-6 flex flex-wrap gap-2">
            {links.map(([id, title]) => <a key={id} href={'#' + id}
              className="rounded-full border border-white/15 px-3.5 py-2 text-sm text-white hover:bg-white/10 focus-visible:outline-2">{title}</a>)}
          </nav>
        </div>

        <Section id="challenges" title="How to pass a Challenge">
          <p className="mb-6 max-w-3xl">Both your balance and equity must reach the phase target. You must also complete the minimum trading days and stay above both loss limits. Paid Challenges have no time limit.</p>
          <div className="mb-4 grid items-start gap-5 md:grid-cols-2">
            <Challenge step={STEP_TYPES.ONE_STEP} />
            <Challenge step={STEP_TYPES.TWO_STEP} />
          </div>
          <div className="divide-y divide-white/10">
            <Rule title="Phase target">
              <p>Add the profit target to your initial balance. With a $100,000 account and a 10% target, both balance and equity must reach $110,000. Open profit alone cannot qualify you.</p>
              <p>When the requirements are met, the platform closes open positions and rechecks the account. Closing costs and price changes can affect the result. A loss breach takes priority over a pass.</p>
            </Rule>
            <Rule title="Trading days">
              <p>Each UTC date on which you open a new position counts once. Days need not be consecutive. A pending order counts when it opens a position. A reversal counts only if it opens new exposure.</p>
              <p>Holding overnight, cancelling an order or closing a position in full or in part adds no day. This includes Stop Loss, Take Profit and liquidation. Opening at 23:59 UTC and opening again at 00:01 UTC counts as two days.</p>
            </Rule>
            <Rule title="After each phase">
              A 2-Step Challenge starts Phase 2 with the original balance and a fresh trading-day count. Passing the final paid phase sends the account for review. Approval is required before you receive a simulated ACG Master account.
            </Rule>
            <Rule title="Free Trials">A trial runs for up to 14 days from its start. Check your trial for its objectives and expiry. Passing ends the trial without a payout or automatic upgrade to a paid account.</Rule>
          </div>
        </Section>

        <Section id="loss-limits" title="Challenge and Master loss limits">
          <p>Equity includes open profit and loss. If equity touches or falls below either floor, the account breaches. The platform blocks new exposure and starts closing positions and cancelling pending orders. A later recovery does not undo a breach.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div><h3 className="mb-1 font-semibold text-white">Daily loss</h3>
              <p>Subtract the daily percentage of the initial balance from the starting equity recorded for that UTC day. The reference resets each UTC day and does not rise with intraday profits.</p></div>
            <div><h3 className="mb-1 font-semibold text-white">Maximum loss</h3>
              <p>Subtract the maximum loss percentage of the initial balance from that same initial balance. This floor stays fixed as you earn profits. The higher of the two floors applies first.</p></div>
          </div>
          <ChallengeFloors />
        </Section>

        <Section id="execution" title="Orders, leverage and margin">
          <p>These are the standard Challenge and Master limits in ACG Trader. Your account or instrument can have tighter restrictions. An order rejected before execution does not by itself count as a loss breach.</p>
          <div className="mt-4 divide-y divide-white/10">
            <Rule title="Open positions">Up to {orderLimits.maxOpenPositions} per account and {orderLimits.maxPositionsPerSymbol} per instrument.</Rule>
            <Rule title="Pending orders">Up to {orderLimits.maxPendingOrders} per account and {orderLimits.maxPendingOrdersPerSymbol} per instrument. The platform checks the order again when it triggers.</Rule>
            <Rule title="Position sizing">When you enter lots directly, Stop Loss and Take Profit are optional under the standard rules. Risk-based sizing requires a Stop Loss. The standard Challenge has no fixed risk percentage per trade. Instrument volume limits and available margin still apply.</Rule>
            <Rule title="Leverage">The standard ceilings are 1:100 for FX, 1:50 for metals, energy and other commodities, 1:20 for indices, 1:10 for equities and 1:2 for crypto. Lower account limits and higher instrument margin requirements apply where relevant. Check the order preview before trading.</Rule>
            <Rule title="Margin stop-out">Margin level is equity divided by used margin, expressed as a percentage. With margin in use, a live margin level of 50% or less can trigger automatic position reductions or closures. This is separate from the two equity floors.</Rule>
          </div>
        </Section>

        <Section id="permissions" title="News trading and weekend holding">
          <p>These Challenge options are {options.newsTrading || options.weekendHolding ? 'set at checkout' : 'off by default'}. Your selections carry over to Phase 2 and ACG Master. Check the permission and enforcement status in ACG Trader for each instrument.</p>
          <div className="mt-4 divide-y divide-white/10">
            <Rule title="News Trading off">
              <p>For an affected instrument, the window runs from five minutes before through five minutes after a relevant high-impact event on the economic calendar. You can hold an earlier position, reduce it or close it. Protective stops and take-profit orders remain active.</p>
              <p>In monitoring mode, the platform records activity without blocking orders under this rule. If enforcement is active, new positions, increases, the opening part of reversals and pending entries are blocked during the window. New exposure may also pause if the calendar cannot be verified.</p>
            </Rule>
            <Rule title="Weekend Holding off">
              <p>Use the instrument’s closing schedule. Aim to be flat five minutes before its weekend close. Automated processing can start earlier, normally ten minutes before the close.</p>
              <p>Where enforced, the platform can block new exposure, cancel pending orders and close positions. A protective weekend close is not itself a breach. Its financial result still counts. Monitoring mode does not close positions for you.</p>
            </Rule>
            <Rule title="When enabled">An enabled option removes that specific restriction. Market sessions, price availability, margin and loss limits still apply.</Rule>
          </div>
          <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6">
            <strong className="text-white">Status on 22 December 2026.</strong> News trading is monitored. Automatic weekend controls are active only for selected accounts. Follow your account’s rules even if an order goes through.
          </p>
        </Section>

        <Section id="payouts" title="Master payout eligibility">
          <p className="mb-5 rounded-xl border border-amber-200/20 bg-amber-200/[0.045] p-4 text-sm leading-6 text-amber-100">
            <strong>22 December 2026 update.</strong> New payout requests are temporarily on hold. Check your dashboard for availability. The schedules below describe eligibility when requests are open.
          </p>
          <div className="divide-y divide-white/10">
            <Rule title="Profit share">You need an active Master account with unrestricted access. The available profit splits are {PROFIT_SPLIT_OPTIONS.map(n => n + '%').join(' / ')} (default {options.profitSplit}%). Your share is calculated on realized profit. Paid amounts and active reservations reduce the available amount. Open profit is excluded.</Rule>
            <Rule title="First eligible date">
              <p>Schedules start at Master approval. Weekly means after 7 days, Biweekly after 14 days and Monthly after one calendar month. On Demand has no additional waiting period. The default is {options.payoutFrequency}.</p>
              <p>Only one request can be in progress at a time. Fixed schedules allow one paid payout per cycle. A positive available amount and the required identity and trading reviews still apply.</p>
            </Rule>
            <Rule title="Trades under a minute">
              <p>Under <a className={link} href={terms + '#section-16'}>section 16 of the Terms</a>, payout eligibility pauses if trades held for less than 60 seconds account for more than 10% of closed trades or more than 10% of positive realized profits.</p>
              <p>You may continue trading. This restriction ends when both percentages are at or below 10%. A trade lasting exactly 60 seconds is outside this calculation. This is a payout review rule, separate from automatic loss breaches. Repeated prohibited trading may lead to suspension or termination.</p>
            </Rule>
          </div>
        </Section>

        <Section id="instant" title="ACG Instant V5">
          <p>Instant is a separate simulated product. It has no evaluation target, minimum trading days, time limit or consistency requirement. Use the Instant terms accepted at checkout for your reward cycle, scaling and settlement rules.</p>
          <div className="mt-4 divide-y divide-white/10">
            <Rule title="Daily pause">A drop in equity from the UTC day’s reference of 3% of the current allocation pauses new exposure until the next UTC day. You can still reduce or close positions. The reference adjusts for settlement debits and scaling credits.</Rule>
            <Rule title="Two hard breaches">
              <p>The drawdown floor trails the highest closed balance by 6% of the allocation and locks when it reaches the allocation. Scaling preserves your remaining drawdown distance. Equity at or below the floor is a breach.</p>
              <p>A net floating loss of 3% of the current allocation or more is also a breach. Either breach blocks new exposure and starts account closure, even during a daily pause.</p>
            </Rule>
            <Rule title="Margin and leverage">Adding exposure must keep used margin at or below 50% of equity. Leverage is capped at 1:50 for FX, 1:15 for metals, commodities, energy and indices, 1:10 for equities and 1:2 for crypto. Lower instrument limits can apply. The usual minimum is 0.01 lot, subject to the instrument’s volume rules.</Rule>
            <Rule title="News and weekends">
              <p>News trading and weekend holding are allowed. A trade qualifies for the news adjustment if it was open at the relevant release or an opening or closing fill occurred within five minutes before or after it.</p>
              <p>For each adjustment batch, 50% of positive net qualifying news profit is excluded from rewardable profit. Qualifying losses count in full.</p>
            </Rule>
            <Rule title="Hedging exception">Instant V5 permits hedging within the same Instant account. Hedging across accounts, with a coordinated group or through an external broker is prohibited.</Rule>
          </div>
        </Section>

        <Section id="conduct" title="Trading conduct and reviews">
          <p>These rules can be reviewed after execution. An accepted order does not confirm that a strategy complies with the agreement.</p>
          <div className="mt-4 divide-y divide-white/10">
            <Rule title="Hedging">On Challenges, Free Trials and Master accounts, do not intentionally offset the same exposure with opposing positions within or across accounts. Do not coordinate opposing trades with others or across firms. The <a className={link} href="#instant">Instant V5 exception</a> is limited to one Instant account.</Rule>
            <Rule title="Execution abuse">Tick scalping, arbitrage and high-frequency strategies that exploit execution speed, delayed prices, errors or rapid automated orders are prohibited. Do not manipulate orders, bypass limits or cycle through accounts with extreme risk to force a pass.</Rule>
            <Rule title="Account access">Trade your own account. Do not share credentials, use passing services, trade for others or coordinate trades to manipulate results.</Rule>
            <Rule title="Automation and copying">Only use automation where the platform supports it and the rules permit it. Copying between accounts you own and control requires explicit program permission. Third-party signals and copying between unrelated users may be restricted or prohibited.</Rule>
          </div>
          <p className="mt-4">Reviews can result in a warning, excluded profits, a failed evaluation, payout rejection or loss of access. See <a className={link} href={terms + '#section-10'}>Terms &amp; Conditions, sections 10–16</a> for the full rules. Where accepted product terms expressly differ, they govern that difference.</p>
          <p className="mt-4"><a className={link} href="mailto:support@acgfunded.com">Contact support</a> about a rule or use the <a className={link} href="/legal/complaints-policy">Complaints Policy</a> to request a review.</p>
        </Section>
      </main>
      <Footer homeHref="/" />
    </div>
  );
}
