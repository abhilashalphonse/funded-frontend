import React from 'react';

const Proof = () => {
  return (
    <section className="storefront-section bg-brand-canvas text-neutral-200 font-sans selection:bg-white selection:text-black">
      <div className="storefront-container">
        <div className="mx-auto mb-8 flex max-w-3xl flex-col items-center text-center sm:mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-white/[0.02] mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            <span className="text-xs font-medium tracking-wide text-storefront-secondary">CHALLENGE TRANSPARENCY</span>
          </div>
          <h2 className="mb-5 max-w-2xl text-4xl font-medium leading-[1.06] tracking-[-0.04em] text-white sm:mb-6 sm:text-5xl md:text-6xl">
            Know the rules <span className="text-storefront-heading">before you trade.</span>
          </h2>
          <p className="max-w-xl text-base leading-7 text-storefront-secondary font-light sm:text-lg">
            Review your challenge configuration, risk limits, pricing and trading conditions before activation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            ["Challenge rules", "Profit target, daily loss and maximum loss are shown before you continue."],
            ["Account configuration", "Choose the account size and evaluation path that fit your trading style."],
            ["ACG Trader access", "Activated challenges connect to ACG Trader for the trading experience."],
          ].map(([title, description]) => (
            <div key={title} className="rounded-2xl border border-white/[0.08] bg-brand-surface p-4 sm:p-6">
              <h3 className="text-lg font-medium tracking-tight text-white">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-storefront-muted">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Proof;
