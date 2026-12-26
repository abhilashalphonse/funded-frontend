# Funded frontend release recovery

Cloudflare deployment a5ed344b is the December 22 production baseline. Its original Git commit d31efc1bf547b8ed5970333a2d716296197b04e8 was unavailable in the connected repository. The December 26 pre-recovery Git tree lacks Partners and Instant. Do not treat it as the source for those features.

The default release build checks the Git tree. For the known incomplete tree only, it fetches 158 public baseline files pinned by SHA-256, applies the support component changes and rewrites references in the affected JS import cycle. Original chunks remain available for tabs with old HTML. Keep the baseline deployment. An unavailable or changed artifact must fail the build. For an offline replay run node release/build.mjs PATH_TO_VERIFIED_BASELINE in a disposable checkout.

If application sources change, the build uses Vite and requires the complete feature set. Reconcile the missing source before retiring recovery mode. Avoid building a new feature from partial source and copying it onto the production site. The release guard walks static and lazy imports from the HTML entry and requires reachable partner administration, portal, Instant, admin, customer and support modules. It is a regression check, not a substitute for signed-in acceptance.

Before switching production, verify the preview and CI for the exact commit. Exercise an MFA-enabled Super Admin and a restricted role with test data, the portal, Instant catalog, challenge builder, account sign-in, and support handoff. Confirm the production domain after promotion. On failure roll back only the frontend to the previous verified Pages deployment. Keep the support API and account permissions unchanged.
