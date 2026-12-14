import { motion, useReducedMotion } from "framer-motion";
import { Unlock, LineChart, Wallet, ShieldCheck, ArrowRight } from "lucide-react";

const ICON_STROKE = 1.25;

const STEPS = [
  {
    number: "01",
    icon: Unlock,
    title: "Unlock capital",
    description: "Pass the evaluation and get funded with our capital — no personal risk.",
  },
  {
    number: "02",
    icon: LineChart,
    title: "Trade",
    description: "Trade your strategy on the platform you already know, with real market conditions.",
  },
  {
    number: "03",
    icon: Wallet,
    title: "Earn",
    description: "Withdraw 100% of the profits you generate. No splits, no delays.",
  },
];

export default function HowItWorksSection({ onGetFunded, onLearnMore }) {
  const reduceMotion = useReducedMotion();
  const handleGetFunded = () => onGetFunded?.();
  const handleLearnMore = () => onLearnMore?.();

  return (
    <section id="how-it-works" className="storefront-anchor storefront-section relative bg-brand-canvas font-sans text-zinc-300 selection:bg-white/20">
      <div className="storefront-container relative">
        {/* Eyebrow */}
        <div className="flex items-center gap-2.5 justify-center sm:justify-start">
          <span className="h-1 w-1 rounded-full bg-storefront-icon" />
          <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-storefront-muted">How it works</span>
        </div>

        {/* Headline — restrained weight, precise scale, one deliberate emphasis shift */}
        <h2 className="mt-6 text-center sm:text-left text-[2.5rem] leading-[1.05] sm:text-6xl sm:leading-[1.02] tracking-tight">
          <span className="font-normal text-storefront-heading">Trading revolutionized. </span>
          <span className="font-semibold text-white">Don&apos;t risk your own money.</span>
        </h2>

        <p className="mt-5 text-center sm:text-left text-base text-storefront-muted max-w-lg mx-auto sm:mx-0">
          Trade with our simulated capital and get paid real rewards.
        </p>

        {/* Process — three columns, one hairline rule set, ghost numerals */}
        <div className="relative mt-10 grid grid-cols-1 sm:grid-cols-3 divide-y divide-white/[0.08] sm:divide-y-0 sm:divide-x">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.number}
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ delay: idx * 0.1, duration: 0.4, ease: "easeOut" }}
                className="group relative py-5 first:pt-0 last:pb-0 sm:px-5 sm:py-0 first:sm:pl-0 last:sm:pr-0 lg:px-8"
              >
                <div className="relative">
                  <div className="flex items-center gap-3 text-storefront-icon" aria-hidden="true">
                    <Icon className="size-6" strokeWidth={ICON_STROKE} />
                    <span className="font-mono text-xs text-storefront-muted">{step.number}</span>
                  </div>

                  <h3 className="mt-4 text-lg font-semibold tracking-tight text-white">{step.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-storefront-muted max-w-[26ch]">{step.description}</p>
                </div>

                {/* Flow connector — sits on the divider, desktop only */}
                {idx < STEPS.length - 1 && (
                  <div className="hidden sm:flex absolute top-1/2 -right-[1px] -translate-y-1/2 z-10 h-6 w-6 items-center justify-center rounded-full bg-brand-canvas border border-white/[0.15] text-storefront-icon">
                    <ArrowRight className="h-3 w-3" strokeWidth={2} />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* CTA row — one filled pill, one plain arrow link. Never two boxed buttons. */}
        <div className="mt-8 flex flex-col sm:flex-row items-center gap-4 sm:gap-8 justify-center sm:justify-start">
          <button
            type="button"
            onClick={handleGetFunded}
            className="w-full sm:w-auto rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black transition-all duration-200 active:scale-[0.98] hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
          >
            Get Funded
          </button>

          <button
            type="button"
            onClick={handleLearnMore}
            className="group inline-flex items-center gap-1.5 text-sm font-medium text-storefront-secondary transition-colors duration-200 hover:text-white focus-visible:outline-none"
          >
            Learn more
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
          </button>
        </div>

        {/* Trust line */}
        <div className="mt-6 flex items-center justify-center sm:justify-start gap-2 text-xs text-storefront-muted">
          <ShieldCheck className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} />
          <span>You&apos;re not liable for any losses.</span>
        </div>
      </div>
    </section>
  );
}
