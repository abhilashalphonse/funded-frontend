(async () => {
  const { key, signed, width } = window.landingSafariQA;
  if (!key) return;
  const result = { key, userAgent: navigator.userAgent, viewport: innerWidth, screenWidth: screen.width, checks: {} };
  const sleep = ms => new Promise(done => setTimeout(done, ms));
  const assert = (condition, name) => {
    if (!condition) throw new Error(name);
    result.checks[name] = true;
  };
  const wait = async (test, label) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const value = test();
      if (value) return value;
      await sleep(75);
    }
    throw new Error(label);
  };
  const visible = el => el?.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden';
  const findButton = (root, label) => Array.from(root.querySelectorAll('button')).find(el => visible(el) && (el.getAttribute('aria-label') || el.textContent.trim()) === label);
  try {
    const nav = await wait(() => document.querySelector('nav[aria-label="Primary navigation"]'), 'Landing navigation');
    const main = document.querySelector('main');
    const heading = document.querySelector('h1');
    await document.fonts.ready;
    await sleep(1100);
    assert(heading?.textContent.includes('Prove your edge.') && heading.textContent.includes('Get funded.'), 'Approved hero renders');
    assert(!width || width === innerWidth, 'Requested Safari viewport');
    assert(document.documentElement.scrollWidth === document.documentElement.clientWidth, 'Landing has no horizontal page overflow');
    const mutedHeading = heading.querySelector('.text-storefront-heading');
    assert(mutedHeading && getComputedStyle(mutedHeading).color === 'rgb(178, 180, 190)', 'Hero uses the restored heading tone');
    assert(['#challenges', '#how-it-works', '#free-trial', '#support', 'footer'].every(selector => visible(document.querySelector(selector))), 'Landing sections render');
    const launcher = findButton(nav, 'Open ACG Support');
    assert(launcher && getComputedStyle(launcher).position !== 'fixed', 'Support launcher is docked in navigation');
    const menu = findButton(nav, 'Toggle navigation menu');
    const responsive = () => ({
      inner: innerWidth, client: document.documentElement.clientWidth, desktopQuery: matchMedia('(min-width: 48rem)').matches,
      overflow: document.body.style.overflow, expanded: menu?.getAttribute('aria-expanded'), panel: Boolean(document.querySelector('#landing-mobile-menu')),
    });
    result.responsive = { initial: responsive() };
    if (menu) {
      menu.click();
      await sleep(150);
      result.responsive.opened = responsive();
      const panel = await wait(() => document.querySelector('#landing-mobile-menu'), 'Mobile menu opens');
      assert(visible(panel) && main.inert, 'Mobile menu opens and isolates the main page');
      assert(findButton(panel, signed ? 'Dashboard' : 'Sign In'), 'Expected account state');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await wait(() => menu.getAttribute('aria-expanded') === 'false', 'Escape closes mobile menu');
      assert(document.activeElement === menu && !main.inert, 'Mobile Escape restores focus and content');
    } else {
      assert(findButton(nav, signed ? 'Dashboard' : 'Sign In'), 'Expected account state');
    }
    launcher.click();
    const dialog = await wait(() => document.querySelector('[role="dialog"][aria-label="ACG Support"]'), 'Support opens');
    assert(visible(dialog), 'Support opens in native Safari');
    findButton(dialog, 'Close ACG Support').click();
    await wait(() => !document.querySelector('[role="dialog"][aria-label="ACG Support"]'), 'Support closes');
    assert(document.activeElement === launcher, 'Support restores launcher focus');
    const products = document.querySelector('[aria-label="Account product"]');
    for (const product of ['1-Step', '2-Step', 'Instant']) {
      const option = Array.from(products.querySelectorAll('button')).find(button => button.textContent.trim().startsWith(product));
      option.click();
      await wait(() => option.getAttribute('aria-pressed') === 'true', 'Select ' + product);
      assert(true, product + ' is selectable');
    }
    await wait(() => findButton(main, 'Get Instant Access'), 'Instant checkout CTA');
    assert(document.documentElement.scrollWidth === document.documentElement.clientWidth, 'Instant has no horizontal page overflow');
    const risk = Array.from(main.querySelectorAll('[role=tab]')).find(el => el.textContent.includes('Trading & Risk Rules'));
    risk.click();
    const terms = document.querySelector('#instant-account-terms');
    terms.querySelector('summary').click();
    assert(terms.open, 'Instant offer terms expand');
    const classic = Array.from(products.querySelectorAll('button')).find(button => button.textContent.trim().startsWith('2-Step'));
    classic.click();
    await wait(() => classic.getAttribute('aria-pressed') === 'true', 'Return to 2-Step');
    const advanced = findButton(main, 'Advanced options');
    advanced.click();
    await wait(() => advanced.getAttribute('aria-expanded') === 'true', 'Advanced options expand');
    advanced.click();
    await wait(() => advanced.getAttribute('aria-expanded') === 'false', 'Advanced options collapse');
    assert(true, 'Challenge builder options are interactive');
    result.passed = true;
  } catch (error) {
    result.passed = false;
    result.error = error.message;
  }
  scrollTo(0, 0);
  await fetch('/__qa/result', { method: 'POST', body: JSON.stringify(result) });
})();
