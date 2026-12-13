import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Minus, Plus } from 'lucide-react';
import { trackEvent } from '../../utils/analytics.js';
import {
  getInstantLaunchPriceCents,
  getInstantPreview,
  instantCheckoutEnabled,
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
const stepButtonClass = 'grid min-h-11 w-9 shrink-0 cursor-pointer place-items-center rounded-md text-zinc-300 transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white/70 aria-disabled:cursor-default aria-disabled:text-zinc-600 aria-disabled:hover:bg-transparent sm:w-11 lg:min-h-14';
const liveCheckoutEnabled = import.meta.env.VITE_INSTANT_LIVE_ENABLED === 'true';
const singleStage = !liveCheckoutEnabled && instantCheckoutEnabled && import.meta.env.VITE_INSTANT_STAGING_SINGLE_LAUNCH === 'true' && import.meta.env.VITE_INSTANT_STAGING_FULL_V5 !== 'true';
const offerCatalogUrl = (import.meta.env.VITE_API_URL || '') + '/api/instant/catalog';
const launchTiers = INSTANT_PREVIEW_TIERS.filter(tier => [1_000, 5_000].includes(tier.allocation));

const tradingLimits = [
  { label: 'Trailing drawdown', value: '6%', detail: 'closed balance' },
  { label: 'Daily loss soft pause', value: '3%', detail: 'resets 00:00 UTC' },
  { label: 'Floating loss', value: '3%', detail: 'net loss breach' },
];

const ruleTabs = [
  { id: 'rewards', label: 'Rewards & Payouts' },
  { id: 'risk', label: 'Trading & Risk Rules' },
];

function AccountSizeOptions({ selected, onSelect, prices }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-xs font-semibold tracking-wider text-zinc-100 sm:mb-4 sm:text-sm">ACCOUNT SIZE</legend>
      <div className={'grid grid-cols-2 gap-2 lg:gap-4 ' + (singleStage ? '' : 'min-[350px]:grid-cols-3 sm:grid-cols-5')}>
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
              <span className="flex h-full flex-col rounded-2xl border border-transparent px-2.5 py-3 tabular-nums transition-colors hover:bg-white/[0.04] peer-checked:border-[var(--instant-accent)] peer-checked:bg-white/[0.05] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/70 sm:px-3 lg:px-5 lg:py-4">
                <span className="text-[10px] font-semibold leading-4 text-[var(--instant-accent)] lg:text-sm">{discount > 0 ? discount + '% OFF' : 'LAUNCH PRICE'}</span>
                <span className="mt-1.5 text-xl font-semibold leading-tight tracking-tight sm:text-2xl lg:mt-2 lg:text-3xl">{'$' + allocation / 1_000 + 'K'}</span>
                <span id={'instant-tier-price-' + allocation} className="mt-1 flex flex-col">
                  <span className="text-sm font-semibold text-zinc-100 lg:text-lg">
                    <span className="sr-only">Launch price </span>{dollars.format(priceCents / 100)}
                  </span>
                  {discount > 0 && <span className="text-xs text-zinc-400 lg:text-sm">
                    <span className="sr-only">Standard price </span><s>{dollars.format(standardFeeCents / 100)}</s>
                  </span>}
                </span>
              </span>
              {allocation === selected && (
                <span className="pointer-events-none absolute right-1.5 top-2 grid size-4 place-items-center rounded-full bg-[var(--instant-accent)] text-brand-canvas min-[380px]:right-2 lg:right-3 lg:top-3 lg:size-6">
                  <Check aria-hidden="true" className="size-3 lg:size-4" strokeWidth={3} />
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function InstantRules({ quote, children }) {
  const [activeTab, setActiveTab] = useState(0);
  const tabButtons = useRef([]);
  const rows = [
    [
      { label: 'Reward share', value: '80% → 90% after 2 settled cycles' },
      { label: 'On demand', value: '24h at 5% (' + dollars.format(quote.onDemandMinimum) + ')' },
      { label: 'Regular rewards', value: 'Day 7+ at 1% (' + dollars.format(quote.regularMinimum) + ')' },
      { label: 'Cycle cap', value: '6% gross (' + dollars.format(quote.grossCycleCap) + ')' },
      { label: 'Scaling', value: 'Up to ' + dollars.format(INSTANT_SCALING_MAX) + ' per account' },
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
    <div className="mt-5 sm:mt-7">
      <div role="tablist" aria-label="Instant account rules and rewards" className="grid grid-cols-2 gap-0.5 rounded-full border border-white/[0.14] bg-white/[0.02] p-0.5">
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
            className="min-h-10 cursor-pointer rounded-full border border-transparent px-1.5 text-xs font-semibold leading-4 text-zinc-300 lg:min-h-11 lg:text-sm transition-colors hover:bg-white/[0.04] hover:text-white aria-selected:bg-zinc-100 aria-selected:text-brand-canvas aria-selected:hover:bg-zinc-200 aria-selected:hover:text-brand-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:text-xs"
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
          <dl className="divide-y divide-white/[0.05] text-xs leading-5 sm:text-sm">
            {rows[index].map(({ label, value }) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-1.5 lg:py-2">
                <dt className="font-medium text-zinc-400">{label}</dt>
                <dd className="text-right font-medium text-zinc-100">{value}</dd>
              </div>
            ))}
          </dl>
          {id === 'risk' && children}
        </div>
      ))}
    </div>
  );
}

function InstantPaymentMethods() {
  return (
    <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs leading-5 text-zinc-400 sm:text-sm lg:mt-7">
      <span>Pay with</span>
      <ul aria-label="Payment methods" className="flex flex-wrap gap-x-3 gap-y-1 font-medium text-zinc-100 lg:gap-x-5">
        <li>USDT · TRC20</li>
      </ul>
    </div>
  );
}

function QuantityBreakdown({ count, prices, onSelect }) {
  return (
    <div>
      <p id="instant-quantity-label" className="text-xs font-semibold tracking-wider text-zinc-100 sm:text-sm">QUANTITY</p>
      <ul aria-labelledby="instant-quantity-label" className="mt-2 divide-y divide-white/10 border-b border-white/10">
        {prices.map(({ discountPercent, priceCents }, index) => {
          const label = quantityLabels[index];
          const included = index < count;
          return (
            <li key={label}>
              <button
                type="button"
                aria-pressed={included}
                onClick={() => onSelect(index + 1)}
                className={'flex min-h-12 w-full cursor-pointer items-center gap-2 py-2 text-left text-sm font-medium hover:bg-white/[0.04] focus-visible:outline-white/70 sm:gap-3 lg:min-h-14 lg:text-base ' + (included ? 'text-zinc-100' : 'text-zinc-400')}
              >
                <span className="grid size-4 shrink-0 place-items-center" aria-hidden="true">
                  {included && <Check size={16} className="text-zinc-100" />}
                </span>
                <span>{label}</span>
                <span className="sr-only">{included ? 'Included' : 'Available to add'}</span>
                <span className="ml-auto flex shrink-0 items-center gap-2 lg:gap-4">
                  {discountPercent > 0 && (
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 sm:px-2 sm:text-xs">
                      {discountPercent}% OFF
                    </span>
                  )}
                  <span className="min-w-14 text-right font-semibold tabular-nums lg:min-w-20">{dollars.format(priceCents / 100)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function InstantAccountsSection({ onCheckout, resumeAllocation, onResume }) {
  const [allocation, setAllocation] = useState(() => {
    const requested = Number(new URLSearchParams(window.location.search).get("instant"));
    const initial = resumeAllocation?.allocation ?? requested;
    return (singleStage ? launchTiers : INSTANT_PREVIEW_TIERS).some(tier => tier.allocation === initial) ? initial : 5000;
  });
  const [accountCount, setAccountCount] = useState(singleStage ? 1 : (resumeAllocation?.accountCount ?? 1));
  const [approvedPrices, setApprovedPrices] = useState(null);
  useEffect(() => {
    if (resumeAllocation) onResume?.();
  }, [resumeAllocation, onResume]);
  useEffect(() => {
    if (!instantCheckoutEnabled || singleStage) return;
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
      aria-labelledby="instant-selection-heading"
      className="scroll-mt-14 pb-14 text-white [--instant-accent:#E5B500] sm:pb-18"
    >
      <div
        data-instant-configurator
        className="rounded-3xl border border-white/[0.08] bg-[linear-gradient(135deg,#181a20_0%,#101116_46%,#0d0e13_100%)] p-4 shadow-2xl shadow-black/30 sm:p-7 lg:p-10"
      >
        <AccountSizeOptions selected={allocation} onSelect={setAllocation} prices={approvedPrices} />

        <div className="mt-4 grid gap-6 border-t border-white/10 pt-5 sm:mt-6 sm:pt-7 lg:grid-cols-[minmax(0,1.58fr)_minmax(0,1fr)] lg:gap-0">
          <div className="min-w-0 lg:pr-8">
            <div aria-live="polite" aria-atomic="true">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <h2 id="instant-selection-heading" className="text-xl font-semibold leading-tight tracking-tight sm:text-2xl xl:text-[1.75rem]">{title}</h2>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] font-semibold tracking-wide text-zinc-100 sm:text-xs">
                  {launchDiscount > 0 ? launchDiscount + '% OFF · ' : ''}LAUNCH PRICE
                </span>
              </div>
              {hasExtras && <p className="mt-1 text-xs text-zinc-400 sm:text-sm">{combined}</p>}
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 sm:mt-4">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:gap-x-3">
                  <strong className="text-4xl font-semibold leading-none tabular-nums tracking-tight sm:text-5xl xl:text-[3.4rem]">{promoPrice}</strong>
                  {quote.savingsCents > 0 && <s className="text-sm font-medium tabular-nums text-zinc-400 sm:text-lg">{standardPrice}</s>}
                  <span className="text-xs font-medium text-zinc-400 sm:text-sm">one-time total</span>
                </p>
                {quote.savingsCents > 0 && <p className="text-sm font-semibold tabular-nums text-emerald-300 sm:text-base">Save {savings}</p>}
              </div>
              <dl className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.045] px-3 py-2.5 sm:mt-5 sm:px-5 sm:py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <dt className="text-sm font-semibold text-zinc-300 sm:text-base">Avg. Reward</dt>
                  <dd className="tabular-nums">
                    <span className="text-base font-semibold text-[var(--instant-accent)] sm:text-lg">{avgReward}</span>
                    <span className="ml-1.5 text-xs text-zinc-400 sm:text-sm">{hasExtras ? `across ${accountCount} accounts` : 'per account'}</span>
                  </dd>
                </div>
              </dl>
            </div>

            <InstantRules quote={quote}>
              <details id="instant-account-terms" className="mt-3 rounded-lg border border-white/10 bg-white/[0.02] px-3">
                <summary className="cursor-pointer py-2.5 text-xs font-medium text-zinc-200 sm:text-sm">Instant account and offer terms</summary>
                <div className="space-y-2 border-t border-white/10 py-4 text-sm leading-6 text-zinc-300">
                  <p><strong className="font-medium text-white">Trading.</strong> ACG Instant accounts use simulated trading. The trailing drawdown floor follows the closed balance by 6% of the original allocation and locks at the original allocation. Equity at or below the floor breaches the account. The 3% UTC daily loss limit pauses trading until the next UTC day. The 3% net floating loss limit breaches the account. Both are measured against original allocation.</p>
                  <p><strong className="font-medium text-white">News.</strong> Fills within five minutes before or after a qualifying release and positions open at the release count toward the news adjustment. For each settlement batch, 50% of positive net news profit is excluded from rewardable profit. Net losses count in full.</p>
                  <p><strong className="font-medium text-white">Rewards.</strong> Thresholds use net eligible realised profit before the reward share. First-cycle on-demand access runs from hour 24 until day 7. The first regular window opens at day 7 and repeats weekly. The first on-demand and regular windows share one 6% gross cap ({dollars.format(quote.grossCycleCap)} per account at the selected size). The reward share starts at 80% and rises to 90% after ACG Rewards credits settle in two distinct cycles. The cap allows up to {dollars.format(quote.initialRewardMaximum)} in credits at 80% or {dollars.format(quote.advancedRewardMaximum)} at 90%.</p>
                  <p><strong className="font-medium text-white">Wallet credits.</strong> The minimum ACG Rewards credit is {dollars.format(INSTANT_MINIMUM_REWARD_CREDIT)}. Each account qualifies separately. External withdrawals follow separate terms.</p>
                  <p><strong className="font-medium text-white">Launch offer.</strong> You can select one account or a pack of independent accounts at the same starting size. Checkout confirms the price and terms for your selection. The release is capped at 100 accounts and $200,000 in total allocation. Routine Risk review counts toward the 24-hour guarantee. A confirmed violation by the deadline makes the claim ineligible. Any guarantee credit already posted stays in ACG Rewards.</p>
                </div>
              </details>
            </InstantRules>
          </div>

          <section aria-label="Instant checkout" className="min-w-0 border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-2">
            {!singleStage && <QuantityBreakdown count={accountCount} prices={quote.quantityPrices} onSelect={setAccountCount} />}

            <div className={'grid gap-2 sm:gap-3 ' + (singleStage ? 'grid-cols-1' : 'mt-4 grid-cols-[auto_1fr] lg:mt-10')}>
              {!singleStage && <div role="group" aria-label="Change account quantity" className="flex items-center rounded-xl border border-white/[0.14] bg-black/[0.10]">
                <button
                  type="button"
                  aria-label="Remove one account"
                  aria-disabled={accountCount <= 1}
                  onClick={() => setAccountCount(count => Math.max(1, count - 1))}
                  className={stepButtonClass}
                >
                  <Minus aria-hidden="true" size={15} />
                </button>
                <output aria-label="Selected account quantity" className="min-w-4 text-center text-base font-semibold tabular-nums sm:min-w-5">{accountCount}</output>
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
                onClick={() => {
                  void trackEvent('instant_checkout_started', { allocation, accountCount });
                  onCheckout(allocation, accountCount);
                }}
                className="flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--instant-accent)] px-2 py-2 text-center text-xs font-semibold text-brand-canvas transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--instant-accent)] active:scale-[0.99] sm:gap-2 sm:text-sm lg:min-h-14 xl:text-base"
              >
                Get Instant Access <ArrowRight aria-hidden="true" size={17} className="shrink-0" />
              </button>
            </div>
            {instantCheckoutEnabled && <InstantPaymentMethods />}
          </section>
        </div>
      </div>
    </section>
  );
}
