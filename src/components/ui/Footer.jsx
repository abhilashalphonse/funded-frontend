import logo from '../../assets/ACG.png';

const FOOTER_LINKS = [
  { label: 'Challenges', href: '#challenges' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Trading Rules', href: '/rules' },
  { label: 'Support', href: '#support' },
  { label: 'Email', href: 'mailto:support@acgforex.com' },
  { label: 'Phone', href: 'tel:+420910920310' },
];

const LEGAL_LINKS = [
  { label: 'Funded Account Disclaimer', href: '/legal/funded-account-disclaimer' },
  { label: 'Refund Policy', href: '/legal/refund-policy' },
  { label: 'Complaints Policy', href: '/legal/complaints-policy' },
  { label: 'Terms & Conditions', href: '/legal/terms-and-conditions' },
  { label: 'Privacy Policy', href: '/legal/privacy-policy' },
];

export default function Footer({ showInstantAccounts = false, homeHref = "" }) {
  return (
    <footer className="border-t border-white/[0.08] bg-brand-canvas pb-10 pt-16 landing:pb-8 landing:pt-10 landing:sm:pt-12">
      <div className="mx-auto max-w-[1224px] px-6 landing:storefront-container">
        <div className="mb-14 flex flex-col gap-10 md:flex-row md:items-start md:justify-between landing:mb-8 landing:gap-7 landing:sm:mb-10">
          <div className="space-y-4">
            <a href={homeHref || "#top"} className="inline-flex items-center gap-2" aria-label={homeHref ? "ACG Funded home" : "Back to top"}>
              <img src={logo} width={80} alt="ACG Funded" />
            </a>
            <p className="text-storefront-secondary text-sm max-w-[300px] leading-relaxed">
              Institutional-grade trading infrastructure. Built for clarity, speed, and precision.
            </p>
          </div>

          <nav aria-label="Footer navigation">
            {homeHref && <a className="mb-4 inline-block text-sm font-semibold text-[#d3d5dc] hover:text-white" href={homeHref}>Return to ACG Funded</a>}
            <ul className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
              {showInstantAccounts && (
                <li>
                  <a
                    href={homeHref + "#instant-accounts"}
                    className="text-sm text-storefront-secondary transition-colors duration-200 hover:text-white focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                  >
                    Instant Accounts
                  </a>
                </li>
              )}
              {FOOTER_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href.startsWith("#") ? homeHref + link.href : link.href}
                    className="text-sm text-storefront-secondary hover:text-white transition-colors duration-200"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <section
          aria-labelledby="footer-disclaimer-title"
          className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-5 py-6 sm:px-7 sm:py-7 landing:p-4 landing:sm:p-6"
        >
          <h2
            id="footer-disclaimer-title"
            className="text-[12px] font-semibold tracking-[-0.01em] text-storefront-secondary"
          >
            Disclaimer:
          </h2>

          <div className="mt-4 space-y-4 text-[11px] leading-[1.7] text-storefront-muted sm:text-[12px]">
            <p>
              ACG Funded, operated by ACG TECHNOLOGY SOLUTIONS PRIVATE LIMITED, provides trading evaluation,
              education, technology and simulated funded-account services. Information made
              available through ACG Funded is for general informational purposes only and does
              not constitute investment advice, financial advice, an offer, recommendation or
              solicitation to buy or sell any financial instrument.
            </p>

            <p>
              ACG Funded is not a broker, investment adviser or financial institution and does
              not accept client deposits for investment or trading. Trading decisions are made
              solely by each participant, and participation in an ACG Funded program does not
              create a brokerage, investment-management or advisory relationship.
            </p>

            <p>
              Accounts used in ACG Funded evaluations and funded programs are simulated accounts
              using virtual funds unless expressly stated otherwise. Results generated in a
              simulated environment are hypothetical and have inherent limitations. They may
              differ materially from results that could be achieved in live market conditions
              because simulated trading may not reflect factors such as liquidity, slippage,
              execution latency, market impact, spreads or other real-world trading conditions.
            </p>

            <p>
              Trading leveraged products involves substantial risk. Past or simulated performance
              is not indicative of future results, and no representation is made that any
              participant will achieve profits or avoid losses. ACG Funded services may not be
              available in every jurisdiction, and users are responsible for ensuring that their
              participation is permitted under the laws and regulations applicable to them.
            </p>
          </div>
        </section>

        <nav
          aria-label="Legal"
          className="mt-7 border-b border-white/[0.08] pb-8"
        >
          <ul className="flex flex-wrap gap-x-7 gap-y-3">
            {LEGAL_LINKS.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  className="text-[12px] font-medium text-storefront-muted transition-colors duration-200 hover:text-white"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="pt-8">
          <p className="text-[11px] text-storefront-muted max-w-2xl leading-relaxed">
            © 2026 ACG TECHNOLOGY SOLUTIONS PRIVATE LIMITED. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
