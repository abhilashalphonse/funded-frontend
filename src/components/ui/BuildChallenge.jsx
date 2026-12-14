import React, { useState, useMemo, useCallback, useEffect, useId, useRef } from 'react';
import { Minus, Plus, ChevronDown, ChevronLeft, ArrowRight, Check, AlertCircle, Loader2 } from 'lucide-react';

import {
  STEP_TYPES,
  ACCOUNT_SIZE_CONFIG,
  ACCOUNT_SIZE_ANCHORS,
  RECOMMENDED_ACCOUNT_SIZE,
  DEFAULT_RULES,
  DEFAULT_COMMERCIAL_CONFIG,
  RULE_BOUNDS,
  PROFIT_SPLIT_OPTIONS,
  PAYOUT_FREQUENCY_OPTIONS,
} from '../../utils/challengeRules.js';
import { calculatePrice, validateChallengeConfiguration } from '../../utils/pricingEngine.js';
import { CHALLENGE_PRESETS } from '../../utils/challengePresets.js';
import { trackEvent } from '../../utils/analytics.js';
import InstantAccountsSection from './InstantAccountsSection.jsx';
import PurchasePaymentMethods, { usePurchaseUpi } from './PurchasePaymentMethods.jsx';

/* ============================================================================
   HELPERS
   ============================================================================ */

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const formatAccountSize = (value) => `$${Math.round(value).toLocaleString('en-US')}`;
const formatUSD = (amount) => `$${Math.round(amount).toLocaleString('en-US')}`;
const formatSignedUSD = (amount) => {
  const rounded = Math.round(amount);
  if (rounded === 0) return null;
  return rounded > 0 ? `+${formatUSD(rounded)}` : `-${formatUSD(Math.abs(rounded))}`;
};

/* ============================================================================
   PRIMITIVE: SegmentedControl
   ============================================================================ */

function SegmentedControl({ options, value, onChange, size = 'md', ariaLabel }) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-md border border-storefront-control bg-brand-surface p-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-[5px] font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 focus-visible:ring-offset-1 focus-visible:ring-offset-[#0A0C12] ${
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-5 py-2 text-sm'
            } ${active ? 'bg-white text-[#05060A]' : 'text-storefront-secondary hover:text-white hover:bg-white/[0.04]'}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   ChallengeHeader
   ============================================================================ */

function ChallengeHeader({ onBack, instantAvailable, embedded }) {
  const Heading = embedded ? 'h2' : 'h1';
  return (
    <div className={`relative flex flex-col items-center text-center ${onBack ? 'pt-12 sm:pt-0' : ''} ${instantAvailable ? 'mb-5 sm:mb-8' : 'mb-10'}`}>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="absolute left-0 top-0 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm text-storefront-secondary transition hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>
      )}
      <Heading className="text-3xl font-semibold leading-[1.1] tracking-tighter text-white sm:text-5xl">
        {instantAvailable ? 'Choose your account' : 'Build Your Challenge'}
      </Heading>
      {!instantAvailable && (
        <p className="mt-3 max-w-md text-base font-light text-storefront-secondary sm:text-lg">
          You choose the capital, risk and trading conditions. We price the risk.
        </p>
      )}
    </div>
  );
}

function ProductCategorySelector() {
  const categoryId = useId();
  const instantDiscountId = categoryId + '-instant-discount';
  const futuresStatusId = categoryId + '-futures-status';

  return (
    <fieldset className="mx-auto mb-4 grid w-full max-w-lg grid-cols-2 gap-2 sm:mb-6 sm:gap-3">
      <legend className="sr-only">Product category</legend>
      <label className="relative min-w-0 cursor-pointer">
        <input type="radio" name={categoryId} value="cfd" defaultChecked aria-label="CFDs" aria-describedby={instantDiscountId} className="peer sr-only" />
        <span className="flex h-full flex-col items-center justify-center gap-1.5 rounded-xl border border-brand-action/60 bg-brand-action/[0.08] px-2 py-2.5 text-center peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-action sm:px-4 sm:py-3">
          <span className="text-sm font-semibold text-zinc-100 sm:text-base">CFDs</span>
          <span id={instantDiscountId} className="rounded-full bg-brand-action/[0.12] px-2 py-0.5 text-[10px] font-semibold leading-4 text-brand-action sm:text-xs">
            35% OFF<span className="sr-only"> Instant Accounts</span>
          </span>
        </span>
      </label>
      <label className="min-w-0 cursor-not-allowed">
        <input type="radio" name={categoryId} value="futures" disabled aria-label="Futures" aria-describedby={futuresStatusId} className="sr-only" />
        <span className="flex h-full flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-brand-surface px-2 py-2.5 text-center sm:px-4 sm:py-3">
          <span className="text-sm font-semibold text-storefront-secondary sm:text-base">Futures</span>
          <span id={futuresStatusId} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] leading-4 text-storefront-muted sm:text-xs">
            Coming Soon
          </span>
        </span>
      </label>
    </fieldset>
  );
}

/* ============================================================================
   PathCard + PathSelector — account choices shown above the active form.
   ============================================================================ */

function PathCard({ title, description, detail, note, active, onSelect, compact }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`min-w-0 border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-action ${compact
        ? 'flex min-h-11 items-center justify-center rounded-full px-2 py-2 text-center sm:block sm:rounded-xl sm:p-6 sm:text-left'
        : 'rounded-xl p-5 text-left sm:p-6'
      } ${
        active
          ? 'border-brand-action/70 bg-brand-action/[0.10] text-brand-action'
          : 'border-storefront-control bg-brand-surface text-zinc-300 hover:border-storefront-secondary hover:text-white'
      }`}
    >
      <div className={`flex items-center justify-between gap-2 ${compact ? 'sm:mb-3' : 'mb-3'}`}>
        <div>
          <div className={compact ? 'text-sm font-semibold sm:text-lg' : 'text-lg font-semibold'}>{title}</div>
          <div className={`mt-1 text-xs text-storefront-secondary ${compact ? 'hidden sm:block' : ''}`}>{description}</div>
        </div>
        <span
          aria-hidden="true"
          className={`size-6 shrink-0 items-center justify-center rounded-full border ${compact ? 'hidden sm:flex' : 'flex'} ${
            active
              ? 'border-brand-action bg-brand-action'
              : 'border-storefront-control'
          }`}
        >
          {active && <Check className="size-3.5 text-brand-canvas" strokeWidth={3} />}
        </span>
      </div>
      <div className={`text-xs text-storefront-secondary ${compact ? 'hidden sm:block' : ''}`}>{detail}</div>
      <div className={`mt-4 min-h-4 text-[11px] font-medium uppercase tracking-wider text-storefront-secondary ${compact ? 'hidden sm:block' : ''}`}>{note}</div>
    </button>
  );
}

function PathSelector({ step, onChange, instantAvailable, instantSelected, onSelectInstant }) {
  return (
    <section aria-label={instantAvailable ? 'Account product' : 'Evaluation type'} className={instantAvailable ? 'mb-6 sm:mb-10' : 'mb-12'}>
      {!instantAvailable && <div className="text-center mb-4">
        <div className="text-xs font-medium text-storefront-muted uppercase tracking-wider">
          Choose your evaluation
        </div>
      </div>}

      <div className={`mx-auto grid w-full ${instantAvailable ? 'grid-cols-3 gap-1.5 sm:gap-4' : 'max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2'}`}>
        <PathCard
          title="2-Step"
          description="Standard 2-phase evaluation"
          detail="Two evaluation phases with a verification stage."
          note="Best value"
          compact={instantAvailable}
          active={!instantSelected && step === STEP_TYPES.TWO_STEP}
          onSelect={() => onChange(STEP_TYPES.TWO_STEP)}
        />

        <PathCard
          title="1-Step"
          description="Fast-track single evaluation"
          detail="One evaluation phase for a faster path to funded."
          note="Fast track"
          compact={instantAvailable}
          active={!instantSelected && step === STEP_TYPES.ONE_STEP}
          onSelect={() => onChange(STEP_TYPES.ONE_STEP)}
        />

        {instantAvailable && (
          <PathCard title="Instant" description="No evaluation" detail="Trade right away." compact active={instantSelected} onSelect={onSelectInstant} />
        )}
      </div>
    </section>
  );
}

/* ============================================================================
   PresetSelector — quick starting points; purely populate builder state.
   ============================================================================ */

function PresetSelector({ activePresetId, onSelect }) {
  return (
    <div className="flex flex-wrap justify-center gap-2 mb-12">
      {CHALLENGE_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          onClick={() => onSelect(preset)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
            activePresetId === preset.id
              ? 'border-white/40 text-white bg-white/[0.06]'
              : 'border-storefront-control text-storefront-secondary hover:text-white hover:border-storefront-secondary'
          }`}
          title={preset.description}
        >
          {preset.name}
        </button>
      ))}
    </div>
  );
}

/* ============================================================================
   AccountSizeSelector
   ============================================================================ */

function AccountSizeSelector({ step, value, onChange }) {
  const { min, max, step: increment } = ACCOUNT_SIZE_CONFIG[step];
  const anchors = ACCOUNT_SIZE_ANCHORS[step];
  const [draft, setDraft] = useState(formatAccountSize(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(formatAccountSize(value));
  }, [value, editing]);

  const commitDraft = () => {
    const numeric = Number(draft.replace(/[^0-9.]/g, ''));
    if (Number.isNaN(numeric)) {
      setDraft(formatAccountSize(value));
    } else {
      const snapped = Math.round(numeric / increment) * increment;
      onChange(clamp(snapped, min, max));
    }
    setEditing(false);
  };

  const percent = ((value - min) / (max - min)) * 100;

  return (
    <div className="flex flex-col items-center mb-14">
      <div className="text-center mb-4">
  <div className="text-xs font-medium text-storefront-muted uppercase tracking-wider">
    Choose your account size
  </div>
  <div className="text-xs text-storefront-muted mt-1">
    Start with the account size that fits your strategy
  </div>
</div>

      <input
        id="account-size-input"
        aria-label="Account allocation"
        type="text"
        inputMode="numeric"
        value={editing ? draft : formatAccountSize(value)}
        onFocus={() => setEditing(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="mb-6 w-full max-w-xs rounded-md bg-transparent text-center text-4xl font-semibold tabular-nums tracking-tighter text-white transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-action/60 sm:text-6xl"
      />

      <div className="flex flex-wrap justify-center gap-2 mb-8">
        {anchors.map((anchor) => {
          const active = value === anchor;
          const recommended = anchor === RECOMMENDED_ACCOUNT_SIZE;
          return (
            <button
              key={anchor}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(anchor)}
              className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
  active
    ? 'border-brand-action bg-brand-action text-brand-canvas'
    : 'border-storefront-control text-storefront-secondary hover:text-white hover:border-storefront-secondary'
}`}
            >
              {formatAccountSize(anchor)}
              {recommended && (
  <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] text-storefront-muted bg-[#05060A] px-1.5">
    recommended
  </span>
)}
            </button>
          );
        })}
      </div>

      <div className="w-full max-w-md px-1">
        <div className="relative h-6 flex items-center account-slider-wrapper">
          <div className="absolute inset-x-0 h-[3px] rounded-full bg-storefront-control" />
          <div
            className="absolute h-[3px] rounded-full bg-brand-action transition-[width] duration-150 ease-out"
            style={{ width: `${percent}%` }}
          />
          <input
            type="range"
            min={min}
            max={max}
            step={increment}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label="Account size"
            className="account-slider relative w-full appearance-none bg-transparent"
          />
        </div>
        <div className="flex justify-between mt-3 text-xs text-storefront-muted font-mono">
          <span>{formatAccountSize(min)}</span>
          <span>{formatAccountSize(max)}</span>
        </div>
      </div>

      <style>{`
        .account-slider { -webkit-appearance: none; height: 24px; }
        .account-slider::-webkit-slider-thumb {
          -webkit-appearance: none; width: 18px; height: 18px; border-radius: 9999px;
          background: var(--color-brand-action); border: 2px solid #05060A; box-shadow: 0 0 0 1px var(--color-brand-action);
          cursor: pointer; transition: transform 150ms ease; margin-top: 0;
        }
        .account-slider::-webkit-slider-thumb:hover { transform: scale(1.1); }
        .account-slider:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgba(255,255,255,0.35); }
        .account-slider::-moz-range-thumb {
          width: 18px; height: 18px; border-radius: 9999px; background: var(--color-brand-action);
          border: 2px solid #05060A; cursor: pointer; transition: transform 150ms ease;
        }
        .account-slider::-moz-range-track { background: transparent; }
      `}</style>
    </div>
  );
}

/* ============================================================================
   RuleControl
   ============================================================================ */

function RuleControl({ label, value, unit = '%', bounds, onChange, helpText, error }) {
  const { min, max, increment } = bounds;
  const round = (n) => Math.round(n * 100) / 100;
  const dec = () => onChange(clamp(round(value - increment), min, max));
  const inc = () => onChange(clamp(round(value + increment), min, max));

  return (
    <div className="py-4 border-b border-white/[0.06] last:border-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-medium text-gray-200">{label}</div>
          {helpText && <div className="text-xs text-storefront-muted mt-0.5">{helpText}</div>}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-md border border-storefront-control bg-brand-surface sm:justify-start">
          <button
            type="button"
            onClick={dec}
            disabled={value <= min}
            aria-label={`Decrease ${label}`}
            className="h-11 w-11 sm:h-9 sm:w-9 flex items-center justify-center text-storefront-secondary hover:text-white hover:bg-white/[0.04] disabled:opacity-30 disabled:hover:bg-transparent transition-colors rounded-l-md focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
          >
            <Minus className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
          <span className="min-w-[3.5rem] text-center text-sm font-mono text-white tabular-nums">
            {value}
            {unit}
          </span>
          <button
            type="button"
            onClick={inc}
            disabled={value >= max}
            aria-label={`Increase ${label}`}
            className="h-11 w-11 sm:h-9 sm:w-9 flex items-center justify-center text-storefront-secondary hover:text-white hover:bg-white/[0.04] disabled:opacity-30 disabled:hover:bg-transparent transition-colors rounded-r-md focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
      {error && (
        <div className="flex items-center gap-1.5 mt-2 text-xs text-red-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   PhaseTargets — 2-Step phase 1 / phase 2 target pair
   ============================================================================ */

function PhaseTargets({ rules, onRuleChange }) {
  return (
    <div className="grid grid-cols-1 gap-3 mb-1 sm:grid-cols-2">
      {[
        { key: 'phase1ProfitTarget', label: 'Phase 1' },
        { key: 'phase2ProfitTarget', label: 'Phase 2' },
      ].map(({ key, label }) => {
        const bounds = RULE_BOUNDS[key];
        return (
          <div key={key} className="rounded-lg border border-white/[0.08] bg-brand-surface p-3 sm:p-4">
            <div className="text-[11px] font-medium text-storefront-muted uppercase tracking-wider mb-2">{label} Target</div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-2xl font-medium tracking-tight text-white">{rules[key]}%</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onRuleChange(key, clamp(rules[key] - bounds.increment, bounds.min, bounds.max))}
                  disabled={rules[key] <= bounds.min}
                  aria-label={`Decrease ${label} target`}
                  className="h-10 w-10 sm:h-7 sm:w-7 flex items-center justify-center rounded-md text-storefront-secondary hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRuleChange(key, clamp(rules[key] + bounds.increment, bounds.min, bounds.max))}
                  disabled={rules[key] >= bounds.max}
                  aria-label={`Increase ${label} target`}
                  className="h-10 w-10 sm:h-7 sm:w-7 flex items-center justify-center rounded-md text-storefront-secondary hover:text-white hover:bg-white/[0.06] disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ============================================================================
   RuleConfigurator
   ============================================================================ */

function RuleConfigurator({ step, rules, onRuleChange, fieldErrors }) {
  return (
    <section className="mb-4 rounded-xl border border-white/[0.08] bg-brand-surface p-4 sm:mb-6 sm:p-6">
      <h2 className="text-sm font-medium text-white mb-1">Challenge rules</h2>
      <p className="text-xs text-storefront-muted mb-5">Adjust the parameters that define your challenge.</p>

      {step === STEP_TYPES.TWO_STEP && <PhaseTargets rules={rules} onRuleChange={onRuleChange} />}

      <div>
        {step === STEP_TYPES.ONE_STEP && (
          <RuleControl
            label="Profit Target"
            value={rules.profitTarget}
            bounds={RULE_BOUNDS.profitTarget}
            onChange={(v) => onRuleChange('profitTarget', v)}
            error={fieldErrors.profitTarget}
          />
        )}
        <RuleControl
          label="Daily Loss"
          value={rules.dailyLoss}
          bounds={RULE_BOUNDS.dailyLoss}
          onChange={(v) => onRuleChange('dailyLoss', v)}
          helpText="Maximum drawdown allowed in a single day"
          error={fieldErrors.dailyLoss}
        />
        <RuleControl
          label="Maximum Loss"
          value={rules.maxLoss}
          bounds={RULE_BOUNDS.maxLoss}
          onChange={(v) => onRuleChange('maxLoss', v)}
          helpText="Maximum drawdown allowed overall"
          error={fieldErrors.maxLoss}
        />
        <RuleControl
          label="Minimum Trading Days"
          value={rules.minTradingDays}
          unit=""
          bounds={RULE_BOUNDS.minTradingDays}
          onChange={(v) => onRuleChange('minTradingDays', v)}
          helpText={step === STEP_TYPES.TWO_STEP
            ? "Per phase. A day counts when you open at least one new position during a UTC calendar day."
            : "A day counts when you open at least one new position during a UTC calendar day."}
          error={fieldErrors.minTradingDays}
        />
      </div>
    </section>
  );
}

/* ============================================================================
   AdvancedOptions
   ============================================================================ */

function ToggleRow({ label, value, onChange, helpText }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-sm font-medium text-gray-200">{label}</div>
        {helpText && <div className="text-xs text-storefront-muted mt-0.5">{helpText}</div>}
      </div>
      <SegmentedControl
        size="sm"
        ariaLabel={label}
        value={value}
        onChange={onChange}
        options={[
          { value: false, label: 'No' },
          { value: true, label: 'Yes' },
        ]}
      />
    </div>
  );
}

function AdvancedOptions({ advanced, onAdvancedChange }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-white/[0.08] bg-brand-surface sm:mb-6">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-4 text-left [--storefront-focus-offset:-4px] sm:px-6"
      >
        <span className="text-sm font-medium text-white">Advanced options</span>
        <ChevronDown className={`w-4 h-4 text-storefront-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div inert={!open} className="overflow-hidden">
          <div className="space-y-5 px-4 pb-4 pt-1 sm:px-6 sm:pb-6 border-t border-white/[0.06]">
            <ToggleRow
              label="News Trading"
              helpText="Trade through high-impact news events"
              value={advanced.newsTrading}
              onChange={(v) => onAdvancedChange('newsTrading', v)}
            />
            <ToggleRow
              label="Weekend Holding"
              helpText="Keep positions open over the weekend"
              value={advanced.weekendHolding}
              onChange={(v) => onAdvancedChange('weekendHolding', v)}
            />

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm font-medium text-gray-200">Profit Split</span>
              <SegmentedControl
                size="sm"
                ariaLabel="Profit split"
                value={advanced.profitSplit}
                onChange={(v) => onAdvancedChange('profitSplit', v)}
                options={PROFIT_SPLIT_OPTIONS.map((p) => ({ value: p, label: `${p}%` }))}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm font-medium text-gray-200">Payout Frequency</span>
              <SegmentedControl
                size="sm"
                ariaLabel="Payout frequency"
                value={advanced.payoutFrequency}
                onChange={(v) => onAdvancedChange('payoutFrequency', v)}
                options={PAYOUT_FREQUENCY_OPTIONS.map((f) => ({ value: f, label: f }))}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   PriceBreakdown
   Shows Base / Customization / Promotion / Total only — never the internal
   per-rule modifier percentages (spec section 15).
   ============================================================================ */

function PriceBreakdown({ pricing }) {
  const [open, setOpen] = useState(false);
  const customizationLabel = formatSignedUSD(pricing.customizationPrice);

  return (
    <div className="mb-6 -mt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1 text-xs text-storefront-muted hover:text-gray-300 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded"
      >
        Price breakdown
        <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div inert={!open} className="overflow-hidden">
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-storefront-muted">Base Challenge</span>
              <span className="text-gray-300 font-mono">{formatUSD(pricing.basePrice)}</span>
            </div>
            {customizationLabel && (
              <div className="flex items-center justify-between">
                <span className="text-storefront-muted">Custom Conditions</span>
                <span className="text-gray-300 font-mono">{customizationLabel}</span>
              </div>
            )}
            {pricing.promotionDiscount > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-storefront-muted">Promotion</span>
                <span className="text-gray-300 font-mono">-{formatUSD(pricing.promotionDiscount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
              <span className="text-storefront-secondary">Total</span>
              <span className="text-white font-mono">{formatUSD(pricing.finalPrice)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   ChallengeSummary — checkout-preview sidebar
   ============================================================================ */

function ChallengeSummary({ step, accountSize, rules, advanced, pricing, isValid, validationErrors, onStart, actionLabel, actionLoading, notice, upiAvailable }) {
  const stepLabel = step === STEP_TYPES.ONE_STEP ? '1-Step' : '2-Step';
  const isFreeTrial = actionLabel === 'Start Free Trial';

  return (
    <aside className="h-fit rounded-xl border border-white/[0.08] bg-brand-surface p-4 shadow-2xl shadow-black sm:p-6 lg:sticky lg:top-20">
      <h2 className="text-sm font-medium text-white mb-5">Your Challenge</h2>

      <div className="flex items-baseline justify-between mb-1">
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-white">{formatAccountSize(accountSize)}</span>
        <span className="rounded-full border border-brand-action/20 bg-brand-action/[0.07] px-2 py-1 text-xs font-medium text-brand-action">
          {stepLabel}
        </span>
      </div>
      <p className="text-xs text-storefront-muted mb-5">Account</p>

      <ul className="space-y-2.5 mb-6">
        {step === STEP_TYPES.ONE_STEP ? (
          <SummaryLine label="Profit Target" value={`${rules.profitTarget}%`} />
        ) : (
          <>
            <SummaryLine label="Phase 1 Target" value={`${rules.phase1ProfitTarget}%`} />
            <SummaryLine label="Phase 2 Target" value={`${rules.phase2ProfitTarget}%`} />
          </>
        )}
        <SummaryLine label="Daily Loss" value={`${rules.dailyLoss}%`} />
        <SummaryLine label="Maximum Loss" value={`${rules.maxLoss}%`} />
        <SummaryLine
          label="Minimum Trading Days"
          value={step === STEP_TYPES.TWO_STEP ? `${rules.minTradingDays} / phase` : String(rules.minTradingDays)}
        />
        <SummaryLine label="Profit Split" value={`${advanced.profitSplit}%`} />
        <SummaryLine label="Payout" value={advanced.payoutFrequency} />
      </ul>

      <div className="mb-3 rounded-xl border border-brand-action/20 bg-brand-action/[0.05] px-4 py-4">
        <div className="text-4xl font-semibold leading-none tabular-nums tracking-tight text-white sm:text-5xl">
          {isFreeTrial ? "Free" : pricing ? formatUSD(pricing.finalPrice) : "—"}
        </div>
        <div className="mt-1.5 text-xs text-storefront-secondary">
          {isFreeTrial ? "No payment required" : "One-time fee"}
        </div>
      </div>

      {!isFreeTrial && pricing && <PriceBreakdown pricing={pricing} />}

      {!isValid && (
        <div className="flex items-start gap-2 mb-4 px-3 py-2.5 rounded-md border border-red-500/20 bg-red-500/[0.06] text-xs text-red-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{validationErrors[0]?.message ?? 'Fix the highlighted rules to continue.'}</span>
        </div>
      )}

      {notice && (
        <div className="mb-3 rounded-md border border-red-500/20 bg-red-500/[0.06] px-3 py-2.5 text-xs text-red-300">
          {notice}
        </div>
      )}

      <button
        type="button"
        onClick={onStart}
        disabled={!isValid || actionLoading}
        className="purchase-cta"
      >
        {actionLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating trial...</> : <>
          {actionLabel || "Start Your Challenge"}
          <ArrowRight className="w-4 h-4 opacity-70" strokeWidth={2} />
        </>}
      </button>
      {!isFreeTrial && isValid && <PurchasePaymentMethods upiAvailable={upiAvailable} />}
    </aside>
  );
}

function SummaryLine({ label, value }) {
  return (
    <li className="flex items-center justify-between text-sm">
      <span className="text-storefront-muted">{label}</span>
      <span className="text-gray-200 font-mono">{value}</span>
    </li>
  );
}

/* ============================================================================
   BuildChallenge — top-level component

   Owns three cleanly separated pieces of state (mirrors the contract the
   backend will eventually use, section 22):
     - challengeDefinition  { step, accountSize, rules }
     - commercialConfig     { profitSplit, payoutFrequency, newsTrading, weekendHolding }
     - pricing               derived, recomputed via useMemo

   Trading Execution Configuration (broker/server/leverage/symbols) is
   intentionally out of scope for this component.
   ============================================================================ */

export default function BuildChallenge({
  onSelectPlan, onBack, actionLabel = "Start Your Challenge", actionLoading = false, notice = "", instant, followInstantLinks = false, partnerReferral,
  initialStep, referralPreference,
}) {
  const startingStep = initialStep === STEP_TYPES.ONE_STEP ? STEP_TYPES.ONE_STEP : STEP_TYPES.TWO_STEP;
  const [step, setStep] = useState(startingStep);
  const [accountSize, setAccountSize] = useState(RECOMMENDED_ACCOUNT_SIZE);
  const [rules, setRules] = useState(DEFAULT_RULES[startingStep]);
  const [advanced, setAdvanced] = useState(DEFAULT_COMMERCIAL_CONFIG);
  const [activePresetId, setActivePresetId] = useState(startingStep === STEP_TYPES.ONE_STEP ? 'fast-track' : 'balanced');
  const instantAvailable = Boolean(instant);
  const hasInstantResume = Boolean(instant?.resumeAllocation);
  const [accountPanel, setAccountPanel] = useState(() => (
    instant && (hasInstantResume || (followInstantLinks && (
      window.location.hash === '#instant-accounts' || new URLSearchParams(window.location.search).has('instant')
    ))) ? 'instant' : null
  ));
  const instantSelected = instantAvailable && accountPanel === 'instant';

  const builderRoot = useRef(null);
  const selectorRef = useRef(null);
  useEffect(() => {
    if (!instantAvailable || !followInstantLinks) return undefined;
    let frame;
    const showSelector = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => selectorRef.current?.scrollIntoView());
    };
    function openFromHash() {
      if (window.location.hash !== '#instant-accounts') return;
      setAccountPanel('instant');
      showSelector();
    }
    const startsAtInstant = window.location.hash === '#instant-accounts'
      || new URLSearchParams(window.location.search).has('instant');
    if (startsAtInstant) showSelector();
    window.addEventListener('hashchange', openFromHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', openFromHash);
    };
  }, [instantAvailable, followInstantLinks]);

  useEffect(() => {
    if (instantSelected) void trackEvent('instant_landing_view');
  }, [instantSelected]);
  const measuredEngagement = useRef(false);
  useEffect(() => {
    if (actionLabel === "Start Free Trial" || measuredEngagement.current) return undefined;
    const root = builderRoot.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.35)) return;
      if (measuredEngagement.current) return;
      measuredEngagement.current = true;
      void trackEvent("challenge_builder_viewed", { mode: "paid" }, { entryIntent: "paid" });
      observer.disconnect();
    }, { threshold: [0.35] });
    observer.observe(root);
    return () => observer.disconnect();
  }, [actionLabel]);

  const handleStepChange = useCallback((nextStep) => {
    if (instantSelected) {
      setAccountPanel('evaluation');
      if (followInstantLinks && window.location.hash === '#instant-accounts') {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      }
    }
    if (nextStep === step) return;
    setStep(nextStep);
    setRules(DEFAULT_RULES[nextStep]);
    setActivePresetId(nextStep === STEP_TYPES.TWO_STEP ? 'balanced' : 'fast-track');

    const { min, max } = ACCOUNT_SIZE_CONFIG[nextStep];
    setAccountSize((current) => clamp(current, min, max));
  }, [followInstantLinks, instantSelected, step]);

  const handlePresetSelect = useCallback((preset) => {
    setStep(preset.step);
    setRules(preset.rules);
    setAdvanced(preset.commercial);
    setActivePresetId(preset.id);
    setAccountSize((current) => clamp(current, ACCOUNT_SIZE_CONFIG[preset.step].min, ACCOUNT_SIZE_CONFIG[preset.step].max));
  }, []);

  const handleAccountSizeChange = useCallback((value) => {
    setAccountSize(value);
    setActivePresetId(null);
  }, []);

  const handleRuleChange = useCallback((key, value) => {
    setRules((prev) => ({ ...prev, [key]: value }));
    setActivePresetId(null);
  }, []);

  const handleAdvancedChange = useCallback((key, value) => {
    setAdvanced((prev) => ({ ...prev, [key]: value }));
    setActivePresetId(null);
  }, []);

  const validation = useMemo(
  () =>
    validateChallengeConfiguration({
      step,
      accountSize,
      rules,
      commercial: advanced,
    }),
  [
    step,
    accountSize,
    rules.profitTarget,
    rules.phase1ProfitTarget,
    rules.phase2ProfitTarget,
    rules.dailyLoss,
    rules.maxLoss,
    rules.minTradingDays,
    advanced.profitSplit,
    advanced.payoutFrequency,
    advanced.newsTrading,
    advanced.weekendHolding,
  ]
);

  const fieldErrors = useMemo(() => {
    const map = {};
    validation.errors.forEach((e) => {
      if (!map[e.field]) map[e.field] = e.message;
    });
    return map;
  }, [validation]);

  const pricing = useMemo(() => {
  if (!validation.valid) {
    return null;
  }

  const challengeDefinition = {
    step,
    accountSize,
    rules: {
      profitTarget: rules.profitTarget,
      phase1ProfitTarget: rules.phase1ProfitTarget,
      phase2ProfitTarget: rules.phase2ProfitTarget,
      dailyLoss: rules.dailyLoss,
      maxLoss: rules.maxLoss,
      minTradingDays: rules.minTradingDays,
    },
  };

  const commercialConfig = {
    profitSplit: advanced.profitSplit,
    payoutFrequency: advanced.payoutFrequency,
    newsTrading: advanced.newsTrading,
    weekendHolding: advanced.weekendHolding,
  };

  return calculatePrice(
    challengeDefinition,
    commercialConfig
  );
}, [
  validation.valid,
  step,
  accountSize,
  rules.profitTarget,
  rules.phase1ProfitTarget,
  rules.phase2ProfitTarget,
  rules.dailyLoss,
  rules.maxLoss,
  rules.minTradingDays,
  advanced.profitSplit,
  advanced.payoutFrequency,
  advanced.newsTrading,
  advanced.weekendHolding,
]);

  const upiAvailable = usePurchaseUpi('challenge', {
    productType: 'CHALLENGE',
    challengeDefinition: { step, accountSize, rules },
    commercialConfig: advanced,
  }, !instantSelected && validation.valid && actionLabel !== 'Start Free Trial');

  const handleStart = () => {
  if (!validation.valid) return;

  const challenge = {
    challengeDefinition: {
      step,
      accountSize,
      rules,
    },
    commercialConfig: advanced,
    pricingPreview: pricing,
    ...(partnerReferral && actionLabel !== "Start Free Trial" && { partnerReferral }),
  };

  const funnelProperties = {
    mode: actionLabel === "Start Free Trial" ? "trial" : "paid",
    step,
    accountSize,
    profitSplit: advanced.profitSplit,
    payoutFrequency: advanced.payoutFrequency,
    price: pricing?.finalPrice ?? 0,
  };

  void trackEvent("challenge_configured", funnelProperties, {
    entryIntent: actionLabel === "Start Free Trial" ? "trial" : "paid",
  });
  void trackEvent("challenge_selected", funnelProperties, {
    entryIntent: actionLabel === "Start Free Trial" ? "trial" : "paid",
  });

  if (actionLabel !== "Start Free Trial") {
    void trackEvent("checkout_started", {
      step,
      accountSize,
      profitSplit: advanced.profitSplit,
      price: pricing?.finalPrice ?? 0,
    }, { entryIntent: "paid" });
  }

  onSelectPlan(challenge);
};

  return (
    <div className="relative bg-brand-canvas text-white font-sans selection:bg-white/20 selection:text-white">
      <div
        className="absolute inset-0 z-0 opacity-40 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, #000 60%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, #000 60%, transparent 100%)',
        }}
      />

      <div className="storefront-container storefront-section relative z-10">
        <div ref={builderRoot}><ChallengeHeader onBack={onBack} instantAvailable={instantAvailable} embedded={followInstantLinks} /></div>
        <div ref={selectorRef} className="scroll-mt-20">
          {instantAvailable && <ProductCategorySelector />}
          <PathSelector
            step={step}
            onChange={handleStepChange}
            instantAvailable={instantAvailable}
            instantSelected={instantSelected}
            onSelectInstant={() => setAccountPanel('instant')}
          />
        </div>
        {referralPreference}
        <div hidden={instantSelected}>
          {partnerReferral?.campaignId && <p className="mb-5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-300">
            Institutional offer selected. Sign in at checkout to confirm eligibility and see your price.
          </p>}
          <AccountSizeSelector step={step} value={accountSize} onChange={handleAccountSizeChange} />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
            <div>
              <RuleConfigurator step={step} rules={rules} onRuleChange={handleRuleChange} fieldErrors={fieldErrors} />
              <AdvancedOptions advanced={advanced} onAdvancedChange={handleAdvancedChange} />
            </div>

            <div className="hidden lg:block">
              <ChallengeSummary
                step={step}
                accountSize={accountSize}
                rules={rules}
                advanced={advanced}
                pricing={pricing}
                isValid={validation.valid}
                validationErrors={validation.errors}
                onStart={handleStart}
                actionLabel={actionLabel}
                actionLoading={actionLoading}
                notice={notice}
                upiAvailable={upiAvailable}
              />
            </div>
          </div>

          <div className="mt-4 lg:hidden">
            <ChallengeSummary
              step={step}
              accountSize={accountSize}
              rules={rules}
              advanced={advanced}
              pricing={pricing}
              isValid={validation.valid}
              validationErrors={validation.errors}
              onStart={handleStart}
              actionLabel={actionLabel}
              actionLoading={actionLoading}
              notice={notice}
              upiAvailable={upiAvailable}
            />
          </div>
        </div>
        {instantAvailable && accountPanel !== null && (
          <div hidden={!instantSelected}>
            <InstantAccountsSection {...instant} active={instantSelected} />
          </div>
        )}
      </div>
    </div>
  );
}
