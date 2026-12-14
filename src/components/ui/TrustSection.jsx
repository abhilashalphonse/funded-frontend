import React from "react";
import { ArrowDown, ArrowRight, Check, Target, Trophy } from "lucide-react";

const steps = [
  {
    number: "01",
    icon: Target,
    title: "Choose your evaluation",
    description: "Select your account size and choose a 1-Step or 2-Step evaluation.",
  },
  {
    number: "02",
    icon: Check,
    title: "Prove your skills",
    description: "Trade on ACG Trader, reach the objectives and stay within the risk rules.",
  },
  {
    number: "03",
    icon: Trophy,
    title: "Get rewarded",
    description: "Complete the evaluation, progress to a Master Account and become eligible for performance rewards.",
  },
];

const highlights = [
  "Up to $200K",
  "Up to 90% reward",
  "1-Step or 2-Step",
  "Free Trial",
];

export default function TrustSection() {
  return (
    <section className="storefront-section bg-brand-canvas font-sans text-white">
      <div className="storefront-container">
        <div className="max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-storefront-muted">
            How it works
          </p>
          <h2 className="mt-4 text-[2.15rem] font-medium leading-[1.03] tracking-[-0.045em] text-zinc-100 sm:text-5xl">
            Your path to a Master Account.
          </h2>
          <p className="mt-4 max-w-xl text-[15px] leading-7 text-storefront-secondary sm:text-base">
            A straightforward evaluation process built around clear objectives and risk rules.
          </p>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.06] lg:mt-10">
          <div className="grid gap-px lg:grid-cols-3">
            {steps.map(({ number, icon: Icon, title, description }, index) => (
              <div
                key={number}
                className="relative bg-brand-surface p-4 sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-storefront-muted">{number}</span>
                  <span className="grid size-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.025] text-storefront-muted">
                    <Icon size={16} strokeWidth={1.7} />
                  </span>
                </div>

                <h3 className="mt-4 text-[20px] font-semibold tracking-[-0.03em] text-white sm:text-[22px]">
                  {title}
                </h3>
                <p className="mt-2 max-w-sm text-[13px] leading-6 text-storefront-muted sm:text-[14px]">
                  {description}
                </p>

                {index < steps.length - 1 && (
                  <>
                    <ArrowDown
                      size={17}
                      strokeWidth={1.6}
                      className="mx-auto mt-4 text-storefront-icon lg:hidden"
                    />
                    <ArrowRight
                      size={17}
                      strokeWidth={1.6}
                      className="absolute right-[-9px] top-1/2 z-10 hidden -translate-y-1/2 text-storefront-icon lg:block"
                    />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.06] sm:grid-cols-4">
          {highlights.map((item) => (
            <div key={item} className="bg-brand-surface px-3 py-3 text-center">
              <span className="text-[11px] font-medium text-storefront-secondary sm:text-[12px]">
                {item}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
