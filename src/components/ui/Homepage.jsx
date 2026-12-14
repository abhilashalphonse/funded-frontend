import React, { useEffect, useState } from 'react';
import Hero from './Hero';
import TrustSection from './TrustSection';
import HowItWorksSection from './HowItWorks';
import Proof from './Proof';
import Support from './Support';
import Navbar from './Navbar';
import Footer from './Footer';
import BuildChallenge from './BuildChallenge';
import FreeTrialSection from './FreeTrialSection';
import { captureAttribution, trackEvent } from '../../utils/analytics.js';

function Homepage({ onSignIn, onDashboard, onGetStarted, onSelectPlan, onFreeTrial, instant, partnersEnabled = false,
  partnerReferral, initialChallenge, referralPreference, onSupportTarget }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => {
    captureAttribution();
    void trackEvent("landing_view");
    if (window.location.hash === "#challenges") document.getElementById("challenges")?.scrollIntoView();
  }, []);

  const startChallenge = (source) => {
    void trackEvent("hero_cta_click", { source, intent: "paid" }, { entryIntent: "paid" });
    onGetStarted?.();
  };

  const startTrial = (source) => {
    void trackEvent("free_trial_click", { source, intent: "trial" }, { entryIntent: "trial" });
    onFreeTrial?.();
  };

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToChallenges = () => {
    document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="funded-landing bg-brand-canvas text-white">
      <Navbar
        onSignIn={onSignIn}
        onDashboard={onDashboard}
        onGetStarted={() => startChallenge("navbar")}
        showInstantAccounts={Boolean(instant)}
        partnersEnabled={partnersEnabled}
        onSupportTarget={onSupportTarget}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />
      <main inert={mobileMenuOpen}>
        <Hero onGetStarted={() => startChallenge("hero")} onFreeTrial={() => startTrial("hero_badge")} onSeeHowItWorks={scrollToHowItWorks} />
        <TrustSection />
        <div id="challenges" className="storefront-anchor">
          <BuildChallenge onSelectPlan={onSelectPlan} instant={instant} followInstantLinks partnerReferral={partnerReferral}
            initialStep={initialChallenge} referralPreference={referralPreference} />
        </div>
        <HowItWorksSection onGetFunded={() => startChallenge("how_it_works")} onLearnMore={scrollToChallenges} />
        <FreeTrialSection
          onStartTrial={() => startTrial("landing_free_trial_section")}
          onViewChallenges={scrollToChallenges}
        />
        <Proof />
        <Support />
      </main>
      <div inert={mobileMenuOpen}>
        <Footer showInstantAccounts={Boolean(instant)} />
      </div>
    </div>
  );
}

export default Homepage;
