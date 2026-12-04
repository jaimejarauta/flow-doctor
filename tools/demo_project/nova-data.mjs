// The Nova Checkout story: 74 issues for a team rebuilding its checkout. Pure data + analysis, no network.
// Order matters: issues are created in this order (so keys are NOVA-1.. on a fresh project) and "{id}" in a description
// becomes the key of an EARLIER issue. Links are only the ones listed in `blockedBy`; a "{id}" mention without a link is a hidden dependency.
export const PROJECT = 'NOVA';
export const SEED_LABEL = 'nova-seed';
export const PIN_LABEL = 'nova-pinned'; // daily.mjs never touches pinned issues: they hold the demo story. Remove the label to release one.
export const HISTORY_LABEL = 'nova-history';
export const CROSS = '@cross'; // placeholder: an open issue in the existing demo project

export const PERSONAS = {
  aisha: 'Aisha, product manager', marcus: 'Marcus, frontend', priya: 'Priya, payments backend',
  wei: 'Wei, platform', elena: 'Elena, design', tomas: 'Tomas, QA',
};
const P = { cart: 'e1', pay: 'e2', ship: 'e3', conf: 'e4', qual: 'e5' };
const spec = [];
const E = (id, summary, desc) => spec.push({ id, type: 'Epic', summary, desc, who: 'aisha', st: 'doing', epic: null, blockedBy: [], pinned: false, unowned: false });
// i(id, epic, who, status, type, summary, desc, opts) ; opts: by = blockers, pin, none = no assignee
const i = (id, epic, who, st, type, summary, desc, o = {}) =>
  spec.push({ id, type, summary, desc, who, st, epic, blockedBy: o.by ?? [], pinned: !!(o.pin || o.none), unowned: !!o.none });

E('e1', 'Cart and pricing', 'Make the cart clear and trustworthy: honest prices, savings and a cart that survives login.');
E('e2', 'Payments', 'Replace the legacy payment form with the new provider, including wallets, 3D Secure and refunds.');
E('e3', 'Shipping and tax', 'Show correct delivery options, shipping cost and tax before the customer pays.');
E('e4', 'Order confirmation and emails', 'A confirmation page and emails that answer "did it work and what happens next".');
E('e5', 'Quality and launch', 'Performance, accessibility, monitoring and a safe gradual rollout.');

// Cart and pricing
i('c01', P.cart, 'elena', 'done', 'Task', 'Redesign cart summary layout', 'New two-column cart summary with the order total pinned on desktop. Design approved by the product team.');
i('c02', P.cart, 'marcus', 'done', 'Task', 'Show per-item savings in cart', 'Show the crossed-out price and the amount saved on each line item.');
i('c03', P.cart, 'marcus', 'doing', 'Bug', 'Promo code rejected for valid discount', 'Customers enter a promo code from the newsletter and get "invalid code" even though it is active in the pricing admin.');
i('c04', P.cart, 'tomas', 'todo', 'Bug', 'Valid discount promo code rejected at checkout', 'QA found the same problem: an active discount code is rejected on the payment step. Steps: add any item, apply WELCOME10.');
i('c05', P.cart, 'marcus', 'todo', 'Task', 'Cart session merge on login', 'When a guest logs in, merge the guest cart into the saved cart instead of replacing it.', { by: ['c06'], pin: true });
i('c06', P.cart, 'wei', 'todo', 'Task', 'Guest cart persistence', 'Keep the guest cart for 30 days using a signed cookie and a server-side store.', { by: ['c07'], pin: true });
i('c07', P.cart, 'marcus', 'todo', 'Task', 'Return to full basket after login redirect', 'After login the customer returns to the cart with every item still there. Needs the merge logic to be settled first.', { by: ['c05'], pin: true });
i('c08', P.cart, 'elena', 'review', 'Task', 'Quantity stepper accessibility fixes', 'Larger touch targets, visible focus ring and a spoken update when the quantity changes.');
i('c09', P.cart, 'marcus', 'todo', 'Story', 'Save for later from the cart', 'Let customers move an item out of the cart into a saved list.');
i('c10', P.cart, 'aisha', 'todo', 'Task', 'Cart abandonment reminder opt-in', 'Add a clear opt-in checkbox for reminder emails. Legal wording is already agreed.');
i('c11', P.cart, 'marcus', 'done', 'Story', 'Free-shipping progress bar', 'A bar that shows how much more to spend to get free delivery.');
i('c12', P.cart, 'priya', 'doing', 'Bug', 'Price rounding differs between cart and checkout', 'Cart shows 19.99 and checkout charges 20.00 for the same basket when a percentage discount is applied. Round once, on the server.');

// Payments
i('p01', P.pay, 'aisha', 'done', 'Task', 'Choose payment provider and sign contract', 'Provider chosen after the three-way comparison. Contract signed, sandbox keys received.');
i('p02', P.pay, 'aisha', 'todo', 'Task', 'Security review for payment provider', 'The security team must review the provider integration before any card data flows through it. Nobody has picked this up yet. Five payment tasks wait for it.', { none: true });
i('p03', P.pay, 'priya', 'doing', 'Story', 'Tokenised card entry form', 'Hosted fields so card numbers never touch our servers. Started against the sandbox.', { by: ['p02'] });
i('p04', P.pay, 'priya', 'todo', 'Story', '3D Secure challenge flow', 'Handle the bank challenge step, including the cancelled and timed-out cases.', { by: ['p02'] });
i('p05', P.pay, 'marcus', 'todo', 'Story', 'Digital wallet buttons for cart and payment', 'Wallet buttons on the cart and the payment step.', { by: ['p02'] });
i('p06', P.pay, 'priya', 'todo', 'Task', 'Refund endpoint for support team', 'Internal endpoint so support can refund a full or partial amount.', { by: ['p02'] });
i('p07', P.pay, 'wei', 'todo', 'Task', 'Payment webhook handler', 'Receive and verify provider webhooks, with replay protection.', { by: ['p02'] });
i('p08', P.pay, 'marcus', 'todo', 'Bug', 'Apple Pay button missing on Safari', 'The wallet button does not render on Safari 17 even on supported devices.');
i('p09', P.pay, 'tomas', 'todo', 'Bug', 'Missing Apple Pay button in Safari', 'Tested on two iPhones and a MacBook: no wallet button shown in Safari.');
i('p10', P.pay, 'wei', 'todo', 'Task', 'Apple Pay domain verification file on main site', 'The verification file must be served from the main marketing site, which another team owns.', { by: [CROSS], pin: true });
i('p11', P.pay, 'aisha', 'todo', 'Task', 'Fraud rules threshold decision', 'Decide how strict the fraud score cut-off should be. Needs a call between finance and support, not scheduled yet.', { none: true });
i('p12', P.pay, 'priya', 'todo', 'Story', 'Risk scoring on payment attempt', 'Call the fraud service before charging and route high scores to manual review.', { by: ['p11'] });
i('p13', P.pay, 'wei', 'todo', 'Task', 'Block repeated card-testing attempts', 'Rate-limit failed attempts per device and per card fingerprint.', { by: ['p11'] });
i('p14', P.pay, 'elena', 'done', 'Task', 'Payment error messages rewrite', 'Plain-language messages for declined, expired and wrong-code cases.');
i('p15', P.pay, 'priya', 'todo', 'Story', 'Saved cards for returning customers', 'Offer to save a card for next time. Waiting on {p02}: we cannot store tokens until the security review passes.');
i('p16', P.pay, 'priya', 'done', 'Task', 'Idempotency keys for payment requests', 'A double click must never charge twice. Keys are generated per basket.');
i('p17', P.pay, 'priya', 'review', 'Task', 'Retry failed payments once automatically', 'Retry a soft-declined payment one time after ten seconds, before showing an error.', { by: ['p16'] });

// Shipping and tax
i('t01', P.ship, 'wei', 'doing', 'Task', 'Provision staging tax-service credentials', 'We need sandbox credentials for the tax service. Requested from the vendor; waiting for their reply.', { pin: true });
i('t02', P.ship, 'priya', 'todo', 'Story', 'Tax calculation client', 'Small client that returns tax per line item for a destination.', { by: ['t01'], pin: true });
i('t03', P.ship, 'priya', 'todo', 'Story', 'Shipping rates and tax in order totals', 'Combine carrier rates and tax into one total the cart can show.', { by: ['t02'], pin: true });
i('t04', P.ship, 'marcus', 'todo', 'Story', 'Summary lines for tax and delivery cost', 'Two new lines in the order summary, with a short explanation on tap.', { by: ['t03'], pin: true });
i('t05', P.ship, 'marcus', 'todo', 'Task', 'Stack promo codes on taxable items', 'Apply a discount before tax and show the right tax on what remains.', { by: ['t04'], pin: true });
i('t06', P.ship, 'tomas', 'todo', 'Task', 'Checkout end-to-end regression suite', 'Automated happy path plus the ten most common failure paths across cart, payment and confirmation.', { by: ['t05'], pin: true });
i('t07', P.ship, 'marcus', 'doing', 'Bug', 'Address autocomplete drops postcode', 'After picking a suggestion the postcode field stays empty for UK addresses.');
i('t08', P.ship, 'tomas', 'todo', 'Bug', 'Address autocomplete loses postcode', 'Choosing an address from the list leaves out the postcode, so the form cannot be submitted.');
i('t09', P.ship, 'wei', 'done', 'Story', 'Delivery date estimates per carrier', 'Estimate a delivery window from the carrier cut-off times and the warehouse calendar.');
i('t10', P.ship, 'marcus', 'doing', 'Story', 'Pickup point selector map', 'Map and list of nearby pickup points. Uses the delivery estimates.', { by: ['t09'] });
i('t11', P.ship, 'tomas', 'todo', 'Bug', 'Guest checkout email validation error', 'Addresses with a plus sign are rejected as invalid in the guest checkout form.');
i('t12', P.ship, 'marcus', 'todo', 'Bug', 'Email validation error in guest checkout', 'A customer could not check out as a guest because the email check said their address was wrong.');
i('t13', P.ship, 'elena', 'review', 'Task', 'International address formats', 'Form layouts for the 12 launch countries, based on local conventions.');
i('t14', P.ship, 'elena', 'done', 'Task', 'Shipping options radio group redesign', 'Clearer cards for standard, express and pickup, with price and date together.');
i('t15', P.ship, 'wei', 'todo', 'Story', 'Remote-area shipping surcharge', 'Add the carrier surcharge for remote postcodes. Waiting on {t01} for the tax credentials, then Priya can finish it.');

// Order confirmation and emails
i('o01', P.conf, 'elena', 'done', 'Task', 'Order confirmation page redesign', 'New confirmation page with order number, delivery date and next steps.');
i('o02', P.conf, 'wei', 'doing', 'Bug', 'Order confirmation email sent twice', 'Some customers get two identical confirmation emails a few seconds apart. Looks like the queue retries after a timeout.');
i('o03', P.conf, 'tomas', 'todo', 'Bug', 'Order confirmation email arrives twice', 'Reported by support: customer received the confirmation email twice for one order.');
i('o04', P.conf, 'marcus', 'todo', 'Story', 'Receipt PDF download', 'A downloadable receipt with VAT details for business customers.');
i('o05', P.conf, 'aisha', 'todo', 'Task', 'Legal copy for refund policy', 'Legal has to approve the refund policy wording. Not assigned to anyone on the legal side yet.', { none: true });
i('o06', P.conf, 'aisha', 'todo', 'Task', 'Show approved refund wording after purchase', 'Show the approved refund policy under the order summary.', { by: ['o05'] });
i('o07', P.conf, 'marcus', 'done', 'Story', 'Track order link in email', 'Add a tracking link to the shipped email once the carrier label exists.');
i('o08', P.conf, 'elena', 'review', 'Task', 'Email templates dark mode', 'Make the confirmation and shipping emails readable in dark mode.');
i('o09', P.conf, 'wei', 'doing', 'Task', 'Order status webhook to warehouse', 'Tell the warehouse system when an order is paid so picking can start.');
i('o10', P.conf, 'aisha', 'todo', 'Task', 'Confirmation page analytics events', 'Track confirmation views and clicks on next steps. We need real payments first, see {p03}.');
i('o11', P.conf, 'wei', 'todo', 'Story', 'Support tool button to resend receipt mail', 'A button in the support tool that resends the email for one order.');

// Quality and launch
i('q01', P.qual, 'marcus', 'doing', 'Bug', 'Checkout page slow on mobile', 'The payment step takes about six seconds to become usable on a mid-range phone.');
i('q02', P.qual, 'tomas', 'todo', 'Bug', 'Slow checkout page load on mobile', 'On a 4G connection the checkout page load takes far too long on Android.');
i('q03', P.qual, 'wei', 'done', 'Task', 'Performance budget for checkout bundle', 'Set a script size budget and fail the build when it is exceeded.');
i('q04', P.qual, 'elena', 'done', 'Task', 'Accessibility audit of checkout flow', 'Manual audit with a screen reader and keyboard only. Findings filed as separate issues.');
i('q05', P.qual, 'elena', 'review', 'Bug', 'Fix colour contrast on payment step', 'Grey helper text on the payment step fails the contrast ratio.');
i('q06', P.qual, 'aisha', 'done', 'Task', 'A/B test plan for new checkout', 'Metrics, sample size and the stop rules for the experiment.');
i('q07', P.qual, 'wei', 'done', 'Task', 'Feature flag for gradual rollout', 'Flag to send 5, 25 and 100 percent of traffic to the new checkout.');
i('q08', P.qual, 'wei', 'todo', 'Task', 'Load test checkout at 5x Black Friday traffic', 'Run a load test against staging and write down the limits we find.');
i('q09', P.qual, 'aisha', 'todo', 'Task', 'Launch checklist and rollback plan', 'One page: who flips the flag, what we watch, when we roll back.');
i('q10', P.qual, 'aisha', 'todo', 'Task', 'Training notes for customer service', 'Short guide for support on what changes for customers.');
i('q11', P.qual, 'tomas', 'todo', 'Task', 'Browser support matrix sign-off', 'Agree the browsers and versions we test and fix bugs for.');
i('q12', P.qual, 'wei', 'done', 'Task', 'Error tracking dashboard for checkout', 'Dashboard that groups checkout errors by step and by provider response.');
i('q13', P.qual, 'aisha', 'done', 'Task', 'Checkout funnel dashboard', 'Step-by-step conversion for the old and new checkout side by side.');
i('q14', P.qual, 'marcus', 'todo', 'Task', 'Remove legacy checkout code paths', 'Delete the old checkout once the rollout is at 100 percent. Waiting on {q09} before we delete anything.');

export const SPEC = spec;

// ---------- analysis, mirroring what Flow Doctor will see ----------
const STOP = new Set('the a an and or of to in on for with is are be this that it as at by from not no when after'.split(' '));
const tokens = (s) => new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !STOP.has(w)) ?? []);
export const jaccard = (a, b) => { const x = tokens(a), y = tokens(b), n = [...x].filter((w) => y.has(w)).length; return n / (x.size + y.size - n || 1); };

export function analyze(items = SPEC) {
  const by = new Map(items.map((s) => [s.id, s]));
  const open = (id) => id === CROSS || (by.get(id) && by.get(id).st !== 'done');
  const dups = [];
  const openIssues = items.filter((s) => s.type !== 'Epic' && s.st !== 'done');
  for (let a = 0; a < openIssues.length; a++) for (let b = a + 1; b < openIssues.length; b++) {
    const sc = jaccard(openIssues[a].summary, openIssues[b].summary);
    if (sc >= 0.25) dups.push([openIssues[a].id, openIssues[b].id, +sc.toFixed(2)]);
  }
  // root blockers: open blockers that are not themselves blocked by an open issue; "frees" = issues whose only open blocker is that root
  const frees = {};
  for (const s of items) {
    const ob = s.blockedBy.filter(open);
    if (s.st === 'done' || ob.length !== 1) continue;
    let r = ob[0], seen = new Set();
    while (r !== CROSS && !seen.has(r) && by.get(r).blockedBy.some(open)) { seen.add(r); r = by.get(r).blockedBy.filter(open)[0]; }
    if (!seen.has(r) || r === CROSS) (frees[r] ??= []).push(s.id);
  }
  const depth = (id, path = []) => (id === CROSS || path.includes(id)) ? 0 : 1 + Math.max(0, ...by.get(id).blockedBy.filter(open).map((b) => depth(b, [...path, id])));
  const longest = Math.max(...items.map((s) => depth(s.id)));
  const loops = items.filter((s) => s.blockedBy.length && (function walk(id, seen) { return by.get(id)?.blockedBy.some((b) => b === s.id || (!seen.has(b) && by.has(b) && walk(b, new Set([...seen, b])))); })(s.id, new Set())).map((s) => s.id);
  const mention = items.filter((s) => /\{(\w+)\}/.test(s.desc) && ![...s.desc.matchAll(/\{(\w+)\}/g)].every((m) => s.blockedBy.includes(m[1])));
  const blockerIds = new Set(items.flatMap((s) => s.blockedBy.filter(open)));
  return { dups, frees, longest, loops, hidden: mention.map((s) => s.id),
    unownedBlockers: [...blockerIds].filter((id) => id !== CROSS && by.get(id).unowned), blockerIds: [...blockerIds] };
}
