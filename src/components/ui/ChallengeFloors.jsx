import { useState } from 'react';
import { STEP_TYPES, ACCOUNT_SIZE_CONFIG, DEFAULT_RULES, RULE_BOUNDS } from '../../utils/challengeRules.js';
import { challengeFloors } from '../../utils/tradingLimits.js';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 });
const inputStyle = 'mt-2 block w-full min-w-0 rounded-lg border border-white/20 bg-[#101217] px-3 py-2.5 text-base text-white focus:outline-2 focus:outline-white';
const initial = (step) => ({
  step, size: '100000', opening: '101200',
  dailyLoss: DEFAULT_RULES[step].dailyLoss, maxLoss: DEFAULT_RULES[step].maxLoss,
});

export default function ChallengeFloors() {
  const [values, setValues] = useState(() => initial(STEP_TYPES.ONE_STEP));
  const result = challengeFloors(values);
  const bounds = ACCOUNT_SIZE_CONFIG[values.step];
  function update(key, value) {
    setValues(previous => ({ ...previous, [key]: value }));
  }
  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="text-lg font-semibold text-white">Calculate your equity limits</h3>
        <div className="flex gap-2">
          {Object.values(STEP_TYPES).map(step => (
            <button type="button" key={step} onClick={() => setValues(initial(step))}
              className="rounded-full border border-white/20 px-3 py-2 text-xs font-medium text-white hover:bg-white/10">
              {step === STEP_TYPES.ONE_STEP ? '1-Step' : '2-Step'} example
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm">Showing {values.step === STEP_TYPES.ONE_STEP ? '1-Step' : '2-Step'} limits. Enter your own figures to check a scenario without changing your account.</p>
      <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <label>Initial balance (USD)
          <input className={inputStyle} type="number" min={bounds.min} max={bounds.max} step={bounds.step}
            value={values.size} onChange={event => update('size', event.target.value)} />
        </label>
        <label>Day’s starting equity (USD)
          <input className={inputStyle} type="number" min="0.01" step="0.01"
            value={values.opening} onChange={event => update('opening', event.target.value)} />
        </label>
        {['dailyLoss','maxLoss'].map(key => {
          const { min, max, increment } = RULE_BOUNDS[key];
          return <label key={key}>{key === 'dailyLoss' ? 'Daily loss' : 'Maximum loss'}
            <select className={inputStyle} value={values[key]} onChange={event => update(key, Number(event.target.value))}>
              {Array.from({ length: 1 + (max - min) / increment }, (_, i) => min + i * increment)
                .map(percent => <option value={percent} key={percent}>{percent}%</option>)}
            </select>
          </label>;
        })}
      </div>
      <div role="status" className="mt-6 border-t border-white/10 pt-5">
        {result ? <>
          <div className="grid gap-5 tabular-nums sm:grid-cols-3">
            {[['Daily floor', result.daily], ['Maximum loss floor', result.maximum], ['Equity must stay above', result.threshold]].map(([label, amount], index) =>
              <div key={label}>
                <span className="text-sm">{label}</span>
                <strong className={'mt-1 block break-words text-2xl tracking-tight ' + (index === 2 ? 'text-amber-200' : 'text-white')}>{usd.format(amount)}</strong>
              </div>
            )}
          </div>
          {Number(values.opening) <= result.maximum &&
            <p className="mt-3 text-amber-200">This starting equity already meets or falls below the maximum loss floor.</p>}
        </> : <p className="text-amber-200">For {values.step === STEP_TYPES.ONE_STEP ? '1-Step' : '2-Step'}, enter {usd.format(bounds.min)} to {usd.format(bounds.max)} in {usd.format(bounds.step)} increments and a positive starting equity with up to two decimal places.</p>}
      </div>
    </div>
  );
}
