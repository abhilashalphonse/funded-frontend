import { integratePartnerManual } from "./partnerManual.mjs";
import { integrateReferralLanding, inviteStyles } from "./referralLanding.mjs";
import { instantBitcoin } from "./instantBitcoin.mjs";
import { referralAccess, updatePartnerAdmin } from "./referralAccess.mjs";
import { integrateMaster } from "./masterRequest.mjs";
// Temporary recovery adapter for Pages a5ed344b. Never apply this to another build.
// Pinned widget and public navigation adapters. Preserve the existing portal,
// focus trapping, mobile layout, auth context, history and polling.
import { createHash } from 'node:crypto';
import { integrateHistory as archivedHistory } from "./historyBaseline.mjs";
import { integrateHistory as approvalBaseline } from "./approvalBaseline.mjs";
import { integrateHistory } from "./payoutHistory.mjs";
import { includePartners, addStyles } from './partners.mjs';
import assert from 'node:assert/strict';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const root = '/assets/AppRoot--OQ5oJRr.js';
export const entry = '/assets/index-DeSxCHZC.js';
export const previous = 'https://a5ed344b.acg-funded-frontend.pages.dev';

function patchWidget(code) {
  const start = code.indexOf('function kS({launchTarget:e})');
  const end = code.indexOf('function AS()', start);
  assert(start > 0 && end > start, 'Unexpected support component boundary');
  let widget = code.slice(start, end);
  function edit(from, to, count = 1) {
    assert.equal(widget.split(from).length - 1, count, 'Widget changed at ' + from.slice(0, 40));
    widget = widget.split(from).join(to);
  }

  edit('help with challenge rules', 'help with Instant and Challenge rules');
  edit('Ask about your challenge, account,', 'Ask about Instant, Challenges, account access,');
  edit('u(``),g(``),c(e=>', 'e==null&&u(``),g(``),c(e=>');
  edit('source:i.data.handler===`HUMAN`?`human`:`ai`', 'source:`ai`');
  edit('async function C(){if(!a||d){c(e=>[...e,{role:`assistant`,content:`Send me a short description first and I’ll attach it to the support handoff.`}]);return}',
    'async function C(){if(d||p==="ESCALATED")return;if(!a||p==="CLOSED")return S("Talk to a person");');
  edit('if(!(await fetch(`${wS}/api/support/conversations/', 'const handoffResponse=await fetch(`${wS}/api/support/conversations/');
  edit('})).ok)throw Error(`Unable to request human support.`);m(`ESCALATED`),c(e=>[...e,{role:`assistant`,content:`This conversation is now flagged for human review. You won’t need to repeat the details already in this chat.`}])',
    '});if(!handoffResponse.ok||(await handoffResponse.json().catch(()=>null))?.data?.status!=="ESCALATED")throw Error("Unable to request human support. Please try again.");m("ESCALATED")');
  edit('function x(){i(!1)', 'const queueLabel=s.slice().reverse().find(item=>item.role==="assistant")?.source==="human"?"Human support":"In the human support queue";function x(){i(!1)');
  edit('p===`ESCALATED`?`Human support active`:', 'p===`ESCALATED`?queueLabel:', 2);
  edit('Human support is handling this conversation. AI auto-replies are paused until support returns the case to AI.',
    'AI replies are paused. The support team can see your chat and any details you add here.');
  return code.slice(0, start) + widget + code.slice(end);
}

export function integrate(original, pins) {
  assert.equal(Object.keys(pins).length, 158);
  for (const [file, hash] of Object.entries(pins)) {
    assert.equal(digest(original.get(file)), hash, 'Unexpected production asset ' + file);
  }
  const patched = patchWidget(original.get(root).toString());
  const version = digest(patched).slice(0, 12);
  // All four modules participate in a circular import graph. Rename each
  // together, leaving the original graph present for already-open tabs.
  const chunks = [entry, root, '/assets/AcquisitionFunnel-DfCu2csf.js', '/assets/PartnersAdmin-BNW9A3SE.js'];
  const names = new Map(chunks.map(file => [file, file.replace('.js', '-' + version + '.js')]));
  const output = new Map(original);
  for (const file of [...chunks, '/index.html']) {
    let source = file === root ? patched : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8));
    }
    output.set(names.get(file) || file, Buffer.from(source));
  }
  // Keep the entire support release for clients with cached HTML.
  const partners = includePartners(patched);
  // Retain the previous boot graph for tabs open before history was added.
  const priorRevision = digest(partners).slice(0, 12);
  for (const file of chunks) {
    let source = file === root ? partners : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, priorRevision));
    }
    output.set(names.get(file).replace(version, priorRevision), Buffer.from(source));
  }
  // Preserve the last read-only graph for already-open tabs.
  const archived = archivedHistory(partners);
  const oldRevision = digest(archived).slice(0, 12);
  assert.equal(oldRevision, "a43c27530046");
  for (const file of chunks) {
    let source = file === root ? archived : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, oldRevision));
    }
    output.set(names.get(file).replace(version, oldRevision), Buffer.from(source));
  }
  // Keep the first email approval bundle available for existing tabs.
  const approvalOnly = approvalBaseline(partners);
  const approvalRevision = digest(approvalOnly).slice(0, 12);
  assert.equal(approvalRevision, "0b2de6b484a9");
  for (const file of chunks) {
    let source = file === root ? approvalOnly : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, approvalRevision));
    }
    output.set(names.get(file).replace(version, approvalRevision), Buffer.from(source));
  }
  const receipt = integrateHistory(partners);
  const receiptRevision = digest(receipt).slice(0,12);
  assert.equal(receiptRevision,"2caea0599267");
  for (const file of chunks) {
    let source = file === root ? receipt : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, receiptRevision));
    }
    output.set(names.get(file).replace(version, receiptRevision), Buffer.from(source));
  }
  const manual = integrateMaster(receipt);
  const manualRevision = digest(manual).slice(0,12);
  assert.equal(manualRevision,"38deade2ce83");
  for (const file of chunks) {
    let source = file === root ? manual : original.get(file).toString();
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, manualRevision));
    }
    output.set(names.get(file).replace(version, manualRevision), Buffer.from(source));
  }
  const referral = referralAccess(manual);
  const referralRevision = digest(referral).slice(0,12);
  assert.equal(referralRevision,"c6fb87d6aafc");
  for (const file of chunks) {
    let source = file === root ? referral : original.get(file).toString();
    if (file === '/assets/PartnersAdmin-BNW9A3SE.js') source = updatePartnerAdmin(source);
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, referralRevision));
    }
    output.set(names.get(file).replace(version, referralRevision), Buffer.from(source));
  }
  const instant = instantBitcoin(referral);
  const instantRevision = digest(instant).slice(0,12);
  assert.equal(instantRevision,"b26d902182ba");
  for (const file of chunks) {
    let source = file === root ? instant : original.get(file).toString();
    if (file === '/assets/PartnersAdmin-BNW9A3SE.js') source = updatePartnerAdmin(source);
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, instantRevision));
    }
    output.set(names.get(file).replace(version, instantRevision), Buffer.from(source));
  }
  const withdrawals = integratePartnerManual(instant);
  const previousRevision = digest(withdrawals).slice(0, 12);
  assert.equal(previousRevision, "3d5e24f5846f");
  for (const file of chunks) {
    let source = file === root ? withdrawals : original.get(file).toString();
    if (file === '/assets/PartnersAdmin-BNW9A3SE.js') source = updatePartnerAdmin(source);
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, previousRevision));
    }
    output.set(names.get(file).replace(version, previousRevision), Buffer.from(source));
  }
  const updated = integrateReferralLanding(withdrawals);
  const revision = digest(updated + inviteStyles).slice(0, 12);
  for (const file of [...chunks, '/index.html']) {
    let source = file === root ? updated : original.get(file).toString();
    if (file === '/index.html') source = addStyles(source).replace('</head>', '<style>' + inviteStyles + '</style></head>');
    if (file === '/assets/PartnersAdmin-BNW9A3SE.js') source = updatePartnerAdmin(source);
    for (const [before, after] of names) {
      source = source.replaceAll(before.slice(8), after.slice(8).replace(version, revision));
    }
    output.set((names.get(file) || file).replace(version, revision), Buffer.from(source));
  }
  return output;
}
