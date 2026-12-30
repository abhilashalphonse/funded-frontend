import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { integrateTwoStep } from './twoStep.mjs';

// The production student monitor and referral changes are newer than Git main.
// Verify all members of the circular module graph before editing any member.
export const deployed = 'https://474fde40.acg-funded-frontend.pages.dev';
export const livePins = {
  "/index.html": "41effe97911602374ebe96db316fe76139a51ee8311478addec07504ca55b1dc",
  "/assets/AcquisitionFunnel-DfCu2csf-6e90bd077ff0.js": "31fdbb9b70b8dc50670de7a4e39607a9d2902b51ae25ba805088eaf77493e2d8",
  "/assets/AppRoot--OQ5oJRr-6e90bd077ff0.js": "f19ea9cf26041a2ca17db27867ad06337028f188e0cd295e80b008d44ef7119a",
  "/assets/PartnersAdmin-BNW9A3SE-6e90bd077ff0.js": "ad2573deee49027924394ba8c30e902d9b4ed8e449861dcba6271cdd9a4ac0ca",
  "/assets/index-DeSxCHZC-6e90bd077ff0.js": "240a37de554ca9dc4176341dbb986272775ffc236b265867e9e5724bfadd6098"
};
const hash = data => createHash('sha256').update(data).digest('hex');
export function extendCurrentRelease(output, current) {
  const prior = '6e90bd077ff0';
  const root = '/assets/AppRoot--OQ5oJRr-' + prior + '.js';
  for (const [file, pin] of Object.entries(livePins)) {
    assert(current.has(file) && hash(current.get(file)) === pin, 'Unexpected live asset ' + file);
    output.set(file, current.get(file));
  }
  const main = integrateTwoStep(current.get(root).toString());
  const revision = hash(main).slice(0,12);
  for (const name of Object.keys(livePins)) {
    const source = name === root ? main : current.get(name).toString();
    assert(source.includes(prior), 'Disconnected production asset ' + name);
    output.set(name.replace(prior,revision),Buffer.from(source.replaceAll(prior,revision)));
  }
  return output;
}
