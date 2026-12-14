import React, { useEffect, useRef } from 'react';
import { Menu, X, LayoutDashboard, LogOut, ChevronRight, UserRound } from 'lucide-react';
import logo from '../../assets/ACG.png';
import { useAuth } from '../../AuthContext.jsx';

export default function Navbar({
  onSignIn = () => {},
  onDashboard = () => {},
  onGetStarted = () => {},
  showInstantAccounts = false,
  partnersEnabled = false,
  onSupportTarget,
  mobileMenuOpen,
  setMobileMenuOpen,
}) {
  const toggleRef = useRef(null);
  const firstLinkRef = useRef(null);
  const focusMenuOnOpen = useRef(false);
  const { user, signOut } = useAuth();
  const links = [
    { label: 'Challenges', href: '#challenges' },
    ...(showInstantAccounts ? [{ label: 'Instant Accounts', href: '#instant-accounts' }] : []),
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'Rules', href: '/rules' },
    ...(partnersEnabled ? [{ label: 'Partners', href: '/partners' }] : []),
    { label: 'Support', href: '#support' },
  ];

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (focusMenuOnOpen.current) firstLinkRef.current?.focus();
    focusMenuOnOpen.current = false;
    const desktop = window.matchMedia('(min-width: 48rem)');
    const closeOnDesktop = ({ matches }) => {
      if (matches) setMobileMenuOpen(false);
    };
    const closeOnEscape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setMobileMenuOpen(false);
      toggleRef.current?.focus();
    };
    desktop.addEventListener('change', closeOnDesktop);
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener('change', closeOnDesktop);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileMenuOpen, setMobileMenuOpen]);

  const closeAndRun = (action) => {
    setMobileMenuOpen(false);
    action?.();
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    await signOut();
  };

  return (
    <nav aria-label="Primary navigation" className="sticky top-0 z-50 w-full border-b border-white/[0.08] bg-brand-canvas">
      <div className="storefront-container flex h-14 items-center justify-between gap-3">
        <a href="#top" className="flex items-center gap-2 cursor-pointer group" aria-label="ACG Funded home">
          <img src={logo} width={80} alt="ACG Funded" />
        </a>

        <div className="hidden items-center gap-3 whitespace-nowrap md:flex lg:gap-6">
          {links.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              className="text-[13px] font-medium text-storefront-secondary transition-colors hover:text-white"
            >
              {label}
            </a>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1 md:gap-2">
          <div className="hidden items-center gap-3 whitespace-nowrap md:flex">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={onDashboard}
                  className="text-[13px] font-medium text-storefront-secondary transition-colors hover:text-white"
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full border border-storefront-control bg-white/5 px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-white hover:text-black lg:px-4"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-[13px] font-medium text-storefront-secondary transition-colors hover:text-white"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="rounded-full border border-storefront-control bg-white/5 px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-white hover:text-black lg:px-4"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
          <div ref={onSupportTarget} />
          <button
            ref={toggleRef}
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuOpen ? 'landing-mobile-menu' : undefined}
            className="grid size-11 place-items-center rounded-md text-storefront-secondary transition-colors hover:bg-white/[0.06] hover:text-white md:hidden"
            onClick={event => {
              focusMenuOnOpen.current = !mobileMenuOpen && event.detail === 0;
              setMobileMenuOpen(open => !open);
            }}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div id="landing-mobile-menu" className="fixed inset-x-0 bottom-0 top-14 overflow-y-auto overscroll-contain border-t border-white/[0.08] bg-brand-canvas md:hidden">
          <div className="storefront-container flex flex-col pb-[max(env(safe-area-inset-bottom),20px)] pt-4">
            <div>
              <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-storefront-muted">Explore</p>
              <nav aria-label="Mobile navigation" className="mt-2 divide-y divide-white/[0.06]">
                {links.map(({ label, href }, index) => (
                  <a
                    key={href}
                    ref={index === 0 ? firstLinkRef : undefined}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-11 items-center justify-between px-1 text-[14px] font-semibold text-white transition-colors hover:text-storefront-secondary"
                  >
                    <span>{label}</span>
                    <ChevronRight size={16} strokeWidth={1.8} className="text-storefront-icon" />
                  </a>
                ))}
              </nav>
            </div>

            <div className="mt-4 border-t border-white/[0.08] pt-4">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-storefront-muted">Account</p>

              {user ? (
                <div className="mt-2 divide-y divide-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => closeAndRun(onDashboard)}
                    className="flex min-h-12 w-full items-center justify-between px-1 text-left text-[14px] font-semibold text-white transition-colors hover:text-white/65"
                  >
                    <span className="flex items-center gap-3">
                      <LayoutDashboard size={17} strokeWidth={1.8} className="text-white/55" />
                      Dashboard
                    </span>
                    <ChevronRight size={16} strokeWidth={1.8} className="text-storefront-icon" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex min-h-11 w-full items-center gap-3 px-1 text-left text-[13px] font-medium text-storefront-secondary transition-colors hover:text-white"
                  >
                    <LogOut size={16} strokeWidth={1.8} />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => closeAndRun(onSignIn)}
                  className="mt-2 flex min-h-12 w-full items-center justify-between px-1 text-left text-[14px] font-semibold text-white transition-colors hover:text-white/65"
                >
                  <span className="flex items-center gap-3">
                    <UserRound size={17} strokeWidth={1.8} className="text-white/55" />
                    Sign In
                  </span>
                  <ChevronRight size={16} strokeWidth={1.8} className="text-storefront-icon" />
                </button>
              )}
            </div>

            {!user && (
              <div className="pt-5">
                <button
                  type="button"
                  onClick={() => closeAndRun(onGetStarted)}
                  className="flex min-h-12 w-full items-center justify-center rounded-xl bg-white px-4 text-[14px] font-semibold text-black transition active:scale-[0.99]"
                >
                  Start Your Challenge
                </button>
                <p className="mt-2 text-center text-[11px] text-storefront-muted">Choose your account size and evaluation rules</p>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
