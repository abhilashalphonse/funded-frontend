import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, Minus, Plus, ShieldCheck, Zap } from 'lucide-react';
import InstantSandboxCheckout from './InstantSandboxCheckout.jsx';
import googlePay from '../../assets/instant-payments/google-pay.png';
import phonePe from '../../assets/instant-payments/phonepe.svg';
import paytm from '../../assets/instant-payments/paytm.png';
import usdt from '../../assets/instant-payments/usdt.png';
import { trackEvent } from '../../utils/analytics.js';
import {
  getInstantLaunchPriceCents,
  getInstantPreview,
  INSTANT_MINIMUM_REWARD_CREDIT,
  INSTANT_PREVIEW_TIERS,
  INSTANT_SCALING_MAX,
} from '../../utils/instantPreview.js';

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: 'stripIfInteger',
});

const quantityLabels = ['1st account', '2nd account', '3rd account'];
const stepButtonClass = 'grid min-h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-md text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white/70 aria-disabled:cursor-default aria-disabled:text-zinc-600 aria-disabled:hover:bg-transparent';
const liveCheckoutEnabled = import.meta.env.VITE_INSTANT_LIVE_ENABLED === 'true';
const sandboxCheckoutEnabled = liveCheckoutEnabled || import.meta.env.VITE_INSTANT_STAGING_CHECKOUT === 'true';
const singleStage = !liveCheckoutEnabled && sandboxCheckoutEnabled && import.meta.env.VITE_INSTANT_STAGING_SINGLE_LAUNCH === 'true' && import.meta.env.VITE_INSTANT_STAGING_FULL_V5 !== 'true';
const offerCatalogUrl = (import.meta.env.VITE_API_URL || '') + '/api/instant/catalog';
const launchTiers = INSTANT_PREVIEW_TIERS.filter(tier => [1_000, 5_000].includes(tier.allocation));

const tradingLimits = [
  { label: 'Trailing drawdown', value: '6%', detail: 'closed balance' },
  { label: 'Daily loss soft pause', value: '3%', detail: 'resets 00:00 UTC' },
  { label: 'Floating loss', value: '3%', detail: 'net loss breach' },
];

const highlights = [
  { Icon: Clock3, label: '24h payouts or +$1,000' },
  { Icon: ShieldCheck, label: 'No consistency rule' },
  { Icon: Zap, label: 'Fastest path to funded' },
];

const ruleTabs = [
  { id: 'rewards', label: 'Rewards & Payouts' },
  { id: 'risk', label: 'Trading & Risk Rules' },
];

const paymentMarks = [
  { name: 'Google Pay', image: googlePay, className: 'h-[23px] w-auto' },
  { name: 'PhonePe', image: phonePe, className: 'h-5 w-auto' },
  { name: 'Paytm', image: paytm, className: 'h-[15px] w-auto' },
];

function AccountSizeOptions({ selected, onSelect, prices }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[11px] font-medium tracking-wider text-zinc-400">ACCOUNT SIZE</legend>
      <div className={'grid grid-cols-2 gap-2 ' + (singleStage ? '' : 'min-[350px]:grid-cols-3 sm:grid-cols-5')}>
        {(singleStage ? launchTiers : INSTANT_PREVIEW_TIERS).map(({ allocation, standardFeeCents }) => {
          const priceCents = prices?.[allocation]?.[0] ?? getInstantLaunchPriceCents(standardFeeCents);
          const discount = Math.max(0, Math.round(100 * (standardFeeCents - priceCents) / standardFeeCents));
          return (
          <label key={allocation} className="relative min-w-0 cursor-pointer">
            <input
              type="radio"
              name="instant-allocation"
              value={allocation}
              checked={allocation === selected}
              aria-label={dollars.format(allocation)}
              aria-describedby={'instant-tier-price-' + allocation}
              onChange={() => onSelect(allocation)}
              className="peer sr-only"
            />
            <span className="flex h-full flex-col rounded-lg border border-white/[0.1] bg-white/[0.02] px-1.5 py-2.5 tabular-nums transition-colors hover:border-white/25 hover:bg-white/[0.04] peer-checked:border-white/60 peer-checked:bg-white/[0.06] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/70 xl:px-2.5">
              <span className="text-[10px] font-semibold leading-4 text-brand-gold">{discount > 0 ? discount + '% OFF' : 'LAUNCH PRICE'}</span>
              <span className="mt-1 text-[10px] leading-4 tracking-tight text-zinc-400">Instant account</span>
              <span className="mt-0.5 text-xl font-medium leading-tight tracking-tight text-white">{"$" + allocation / 1_000 + "K"}</span>
              <span id={'instant-tier-price-' + allocation} className="mt-1.5 flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-zinc-100">
                  <span className="sr-only">Launch price </span>{dollars.format(priceCents / 100)}
                </span>
                {discount > 0 && <span className="text-[10px] text-zinc-400">
                  <span className="sr-only">Standard price </span><s>{dollars.format(standardFeeCents / 100)}</s>
                </span>}
              </span>
            </span>
          </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function InstantRules({ quote }) {
  const [activeTab, setActiveTab] = useState(0);
  const tabButtons = useRef([]);
  const rows = [
    [
      { label: 'Reward share', value: '80% → 90% after 2 settled cycles' },
      { label: 'On demand', value: '24h at 5% (' + dollars.format(quote.onDemandMinimum) + ')' },
      { label: 'Regular rewards', value: 'Day 7+ at 1% (' + dollars.format(quote.regularMinimum) + ')' },
      { label: 'Cycle cap', value: '6% gross (' + dollars.format(quote.grossCycleCap) + ')' },
      { label: 'Planned scaling', value: 'Up to ' + dollars.format(INSTANT_SCALING_MAX) + ' per account' },
    ],
    [
      ...tradingLimits.map(({ label, value, detail }) => ({ label, value: value + ' · ' + detail })),
      { label: 'News trading', value: 'Allowed · profit adjusted' },
      { label: 'Weekend holding', value: 'Allowed' },
      { label: 'Consistency rule', value: 'None' },
    ],
  ];

  function navigateTabs(event, index) {
    let next;
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + ruleTabs.length - 1) % ruleTabs.length;
        break;
      case 'ArrowRight':
        next = (index + 1) % ruleTabs.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = ruleTabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveTab(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <div className="mt-4">
      <div role="tablist" aria-label="Instant account rules and rewards" className="grid grid-cols-2 gap-0.5 rounded-full border border-white/[0.08] bg-brand-canvas p-0.5">
        {ruleTabs.map(({ id, label }, index) => (
          <button
            key={id}
            id={'instant-tab-' + id}
            ref={(element) => { tabButtons.current[index] = element; }}
            type="button"
            role="tab"
            aria-selected={activeTab === index}
            aria-controls={'instant-panel-' + id}
            tabIndex={activeTab === index ? 0 : -1}
            onClick={() => setActiveTab(index)}
            onKeyDown={(event) => navigateTabs(event, index)}
            className="min-h-9 cursor-pointer rounded-full border border-transparent px-1 text-[11px] font-medium leading-4 text-zinc-400 transition-colors hover:bg-white/[0.04] hover:text-white aria-selected:bg-white aria-selected:text-brand-canvas aria-selected:hover:bg-zinc-200 aria-selected:hover:text-brand-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:text-xs"
          >
            {label}
          </button>
        ))}
      </div>
      {ruleTabs.map(({ id }, index) => (
        <div
          key={id}
          id={'instant-panel-' + id}
          role="tabpanel"
          aria-labelledby={'instant-tab-' + id}
          tabIndex={0}
          hidden={activeTab !== index}
          className="mt-2 rounded-md px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:px-1"
        >
          <dl className="text-[11px] leading-4 sm:text-xs">
            {rows[index].map(({ label, value }) => (
              <div key={label} className="flex items-baseline justify-between gap-2 py-1.5">
                <dt className="font-medium text-zinc-400">{label}</dt>
                <dd className="text-right font-medium text-zinc-100">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

function InstantPaymentMarks() {
  return (
    <ul aria-label="Payment method icons" className="mt-3 flex flex-wrap items-center gap-1.5">
      {!singleStage && paymentMarks.map(({ name, image, className }) => (
        <li key={name} className="flex h-8 items-center justify-center rounded-md bg-zinc-100 px-1.5">
          <img alt={name} src={image} className={className} />
        </li>
      ))}
      <li className="flex h-8 items-center gap-0.5 rounded-md border border-white/10 bg-white/[0.04] py-0.5 pr-1.5 pl-0.5 text-[10px] font-semibold text-zinc-200">
        <img alt="" src={usdt} className="size-6" />
        USDT
      </li>
    </ul>
  );
}

function QuantityBreakdown({ count, prices, onSelect }) {
  return (
    <div className="mt-3 border-t border-white/10 pt-3">
      <p id="instant-quantity-label" className="text-[11px] font-medium tracking-wider text-zinc-400">QUANTITY</p>
      <ul aria-labelledby="instant-quantity-label" className="mt-1 divide-y divide-white/[0.07]">
        {prices.map(({ discountPercent, priceCents }, index) => {
          const label = quantityLabels[index];
          const included = index < count;
          return (
            <li key={label}>
              <button type="button" aria-pressed={included} onClick={() => onSelect(index + 1)} className={'flex w-full min-h-8 cursor-pointer items-center text-left hover:bg-white/[0.04] focus-visible:outline-white/70 items-center gap-2 py-1.5 text-xs font-medium sm:text-sm ' + (included ? 'text-zinc-100' : 'text-zinc-400')}>
              <span className="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                {included ? <Check size={14} className="text-zinc-200" /> : <Minus size={12} className="text-zinc-500" />}
              </span>
              <span>{label}</span>
              <span className="sr-only">{included ? 'Included' : 'Available to add'}</span>
              <span className="ml-auto flex items-center gap-2">
                {discountPercent > 0 && (
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                    {discountPercent}% OFF
                  </span>
                )}
                <span className="min-w-[4rem] text-right font-semibold tabular-nums">{dollars.format(priceCents / 100)}</span>
              </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function InstantAccountsSection({ onSignIn, onOpenAccount, resumeAllocation, onResume }) {
  const [allocation, setAllocation] = useState(() => {
    const requested = Number(new URLSearchParams(window.location.search).get("instant"));
    const initial = resumeAllocation?.allocation ?? requested;
    return (singleStage ? launchTiers : INSTANT_PREVIEW_TIERS).some(tier => tier.allocation === initial) ? initial : 5000;
  });
  const [accountCount, setAccountCount] = useState(singleStage ? 1 : (resumeAllocation?.accountCount ?? 1));
  const [approvedPrices, setApprovedPrices] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(Boolean(resumeAllocation));
  const review = useRef(null);
  const terms = useRef(null);
  const stage = useRef(null);
  const [lastResume] = useState(resumeAllocation);
  useEffect(() => {
    if (lastResume) {
      if (!review.current?.open) review.current?.showModal();
    } else if (window.location.hash === "#instant-accounts" || new URLSearchParams(window.location.search).has("instant")) {
      stage.current?.scrollIntoView();
      void trackEvent("instant_landing_view");
    }
  }, [lastResume]);
  useEffect(() => {
    if (resumeAllocation) onResume?.();
  }, [resumeAllocation, onResume]);
  useEffect(() => {
    if (!sandboxCheckoutEnabled || singleStage) return;
    const controller = new AbortController();
    fetch(offerCatalogUrl, { signal: controller.signal }).then(response => response.ok ? response.json() : null)
      .then(result => {
        if (result?.data?.checkoutAvailable && !controller.signal.aborted) setApprovedPrices(result.data.accountPricesUsdCents ?? null);
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  const quote = getInstantPreview(allocation, accountCount, approvedPrices?.[allocation]);
  const launchDiscount = Math.max(0, Math.round(100 * (quote.standardTotalCents / accountCount - quote.quantityPrices[0].priceCents) / (quote.standardTotalCents / accountCount)));
  const accountSize = dollars.format(allocation);
  const hasExtras = accountCount > 1;
  const title = hasExtras ? accountCount + ' × ' + accountSize + ' Instant Accounts' : accountSize + ' Instant Account';
  const combined = dollars.format(quote.combinedAllocation) + ' across ' + accountCount + ' independent accounts';
  const promoPrice = dollars.format(quote.promoTotalCents / 100);
  const standardPrice = dollars.format(quote.standardTotalCents / 100);
  const savings = dollars.format(quote.savingsCents / 100);
  const avgReward = dollars.format(quote.avgRewardUsdCents * accountCount / 100);

  return (
    <section
      id="instant-accounts"
      ref={stage}
      aria-labelledby="instant-accounts-heading"
      tabIndex={-1}
      className="scroll-mt-14 border-t border-white/[0.08] bg-brand-canvas px-4 py-14 text-white sm:px-8 sm:py-18"
    >
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-8 lg:min-h-[calc(100svh-10rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] lg:items-start lg:gap-12 xl:gap-16" data-instant-configurator>
          <div className="max-w-xl lg:pt-14 xl:pt-20">
            <p className="flex items-center gap-2.5 text-[10px] font-semibold tracking-[0.22em] text-zinc-400">
              <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-white" />
              ACG INSTANT · NO CONSISTENCY RULE
            </p>
            <h2
              id="instant-accounts-heading"
              className="mt-4 text-[clamp(2rem,8vw,3rem)] font-medium leading-[1.06] tracking-[-0.055em] text-white sm:text-5xl lg:text-[clamp(2rem,3.55vw,3.25rem)]"
            >
              <span className="block">Trade right away.</span>
              <span className="block bg-gradient-to-r from-zinc-300 to-zinc-500 bg-clip-text text-transparent lg:whitespace-nowrap">Withdraw what you earn.</span>
            </h2>
            <p className="mt-5 max-w-lg text-[15px] leading-7 text-zinc-400 sm:text-base">
              Popular among news traders—trade major market releases and keep your weekend trades open,
              with your first payout available in as little as 24 hours.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {highlights.map(({ Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-zinc-300">
                  <Icon aria-hidden="true" size={14} className="text-zinc-400" />
                  {label}
                </li>
              ))}
            </ul>
            {sandboxCheckoutEnabled && <p className="mt-3 max-w-lg text-xs leading-5 text-zinc-400">Receive $1,000 in ACG Rewards once per account if the full quoted USDT payment is not recorded on-chain within 24 hours of accepting your first complete eligible reward claim.</p>}

            <div className="mt-7 border-t border-white/10 pt-4 sm:mt-9">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium text-zinc-200">Trading limits</h3>
                <a
                  href="#instant-account-terms"
                  onClick={() => { terms.current.open = true; }}
                  className="text-xs text-zinc-300 underline underline-offset-2 hover:text-white"
                >
                  View terms
                </a>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-x-2 sm:gap-x-5">
                {tradingLimits.map(({ label, value }) => (
                  <div key={label} className="flex flex-col-reverse justify-end gap-1">
                    <dt className="text-[11px] leading-4 text-zinc-400 sm:text-xs">{label}</dt>
                    <dd className="text-2xl font-medium tabular-nums tracking-tight">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <section
            aria-labelledby="instant-selection-heading"
            className="min-w-0 rounded-2xl border border-white/[0.08] bg-brand-surface p-4 shadow-2xl shadow-black/50 sm:p-6"
          >
            <AccountSizeOptions selected={allocation} onSelect={setAllocation} prices={approvedPrices} />

            <div aria-live="polite" aria-atomic="true" className="mt-4 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <h3 id="instant-selection-heading" className="text-lg font-medium leading-tight tracking-tight sm:text-xl">{title}</h3>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium tracking-wide text-zinc-200">
                  {launchDiscount > 0 ? `${launchDiscount}% OFF · ` : ''}{approvedPrices || singleStage ? 'LAUNCH PRICE' : 'LAUNCH CODE'}
                </span>
              </div>
              {hasExtras && <p className="mt-1 text-xs text-zinc-300">{combined}</p>}
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <strong className="text-[2rem] font-medium leading-none tabular-nums tracking-tight">{promoPrice}</strong>
                  {quote.savingsCents > 0 && <s className="text-sm tabular-nums text-zinc-400">{standardPrice}</s>}
                  <span className="text-xs text-zinc-400">one-time total</span>
                </p>
                {quote.savingsCents > 0 && <p className="text-xs font-medium tabular-nums text-emerald-300">Save {savings}</p>}
              </div>
              <dl className="mt-3 rounded-lg border border-brand-gold/20 bg-brand-gold/[0.05] px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <dt className="text-xs font-medium text-zinc-200">Avg. Reward</dt>
                  <dd className="tabular-nums">
                    <span className="text-sm font-semibold text-brand-gold">{avgReward}</span>
                    <span className="ml-1 text-xs text-zinc-400">{hasExtras ? `across ${accountCount} accounts` : "per account"}</span>
                  </dd>
                </div>
              </dl>
            </div>

            <InstantRules quote={quote} />
            {!singleStage && <QuantityBreakdown count={accountCount} prices={quote.quantityPrices} onSelect={setAccountCount} />}

            <div className={'mt-3 grid gap-2 sm:gap-3 ' + (singleStage ? 'grid-cols-1' : 'grid-cols-[auto_1fr]')}>
              {!singleStage && <div role="group" aria-label="Change account quantity" className="flex items-center rounded-lg border border-white/[0.12] bg-brand-canvas">
                <button
                  type="button"
                  aria-label="Remove one account"
                  aria-disabled={accountCount <= 1}
                  onClick={() => setAccountCount(count => Math.max(1, count - 1))}
                  className={stepButtonClass}
                >
                  <Minus aria-hidden="true" size={15} />
                </button>
                <output aria-label="Selected account quantity" className="min-w-4 text-center text-sm font-semibold tabular-nums">{accountCount}</output>
                <button
                  type="button"
                  aria-label="Add one account"
                  aria-disabled={accountCount >= quote.quantityPrices.length}
                  onClick={() => setAccountCount(count => Math.min(quote.quantityPrices.length, count + 1))}
                  className={stepButtonClass}
                >
                  <Plus aria-hidden="true" size={15} />
                </button>
              </div>}
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  void trackEvent("instant_checkout_started", { allocation, accountCount });
                  setReviewOpen(true);
                  review.current?.showModal();
                }}
                className="flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-white px-1.5 py-2 text-center text-xs font-semibold text-brand-canvas transition hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/70 active:scale-[0.99] sm:gap-2 sm:text-sm"
              >
                Get Instant Access <ArrowRight aria-hidden="true" size={16} className="shrink-0" />
              </button>
            </div>
            <InstantPaymentMarks />
          </section>
        </div>

        <div className="pt-14 sm:pt-20">
          <details ref={terms} id="instant-account-terms" className="scroll-mt-20 rounded-xl border border-white/10 bg-white/[0.02] px-4 sm:px-6">
            <summary className="cursor-pointer py-3.5 text-sm font-medium text-zinc-200">Instant account and offer terms</summary>
            <div className="space-y-2 border-t border-white/10 py-4 text-sm leading-6 text-zinc-300">
              <p><strong className="font-medium text-white">Trading.</strong> ACG Instant accounts use simulated trading. The trailing drawdown floor follows the closed balance by 6% of the original allocation and locks at the original allocation. Equity at or below the floor breaches the account. The 3% UTC daily loss limit pauses trading until the next UTC day. The 3% net floating loss limit breaches the account. Both are measured against original allocation.</p>
              <p><strong className="font-medium text-white">News.</strong> Fills within five minutes before or after a qualifying release and positions open at the release count toward the news adjustment. For each settlement batch, 50% of positive net news profit is excluded from rewardable profit. Net losses count in full.</p>
              <p><strong className="font-medium text-white">Rewards.</strong> Thresholds use net eligible realised profit before the reward share. First-cycle on-demand access runs from hour 24 until day 7. The first regular window opens at day 7 and repeats weekly. The first on-demand and regular windows share one 6% gross cap ({dollars.format(quote.grossCycleCap)} per account at the selected size). The reward share starts at 80% and rises to 90% after ACG Rewards credits settle in two distinct cycles. The cap allows up to {dollars.format(quote.initialRewardMaximum)} in credits at 80% or {dollars.format(quote.advancedRewardMaximum)} at 90%.</p>
              <p><strong className="font-medium text-white">Wallet credits.</strong> The minimum ACG Rewards credit is {dollars.format(INSTANT_MINIMUM_REWARD_CREDIT)}. Each account qualifies separately. External withdrawals follow separate terms.</p>
              <p><strong className="font-medium text-white">Launch offer.</strong> You can select one account or a pack of independent accounts at the same starting size. Checkout confirms the price and terms for your selection. The release is capped at 100 accounts and $200,000 in total allocation. Routine Risk review counts toward the 24-hour guarantee. A confirmed violation by the deadline makes the claim ineligible. Any guarantee credit already posted stays in ACG Rewards.</p>
            </div>
          </details>
        </div>
      </div>

      <dialog
        ref={review}
        onClose={() => setReviewOpen(false)}
        aria-labelledby="instant-review-heading"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-white/15 bg-brand-surface p-5 text-zinc-100 shadow-2xl backdrop:bg-black/70 sm:p-7"
      >
        <h3 id="instant-review-heading" className="text-xl font-medium tracking-tight">Review your Instant selection</h3>
        <p className="mt-4 font-medium">{title}</p>
        {hasExtras && <p className="mt-1 text-sm text-zinc-300">{combined}</p>}
        {sandboxCheckoutEnabled ? reviewOpen && (
          <InstantSandboxCheckout
            allocation={allocation}
            accountCount={accountCount}
            onOpenAccount={onOpenAccount}
            onSignIn={onSignIn && (() => {
              review.current?.close();
              onSignIn(allocation, accountCount);
            })}
          />
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-300">{promoPrice} one-time total · Save {savings}</p>
            <p className="mt-4 border-t border-white/10 pt-4 text-sm leading-6 text-zinc-300">Checkout opens when Instant launches.</p>
          </>
        )}
        <form method="dialog" className="mt-5">
          <button className="min-h-11 w-full cursor-pointer rounded-lg border border-white/20 px-4 py-2 text-sm font-medium hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70">
            Back to configuration
          </button>
        </form>
      </dialog>
    </section>
  );
}
