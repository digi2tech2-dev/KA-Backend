# Production hotfix review — 2026-12-05

Compared `9cf0aa4` (`sync-production-hotfixes-20261205`) with `a264891` (`main`).
The hotfix branch was one commit ahead, with changes in eight files.

## Accepted and hardened

- Pending provider orders reaching the retry limit move to `MANUAL_REVIEW` without refunding. A timeout is not evidence that the supplier rejected the sale. Confirmed cancellation and partial-refund paths remain in place. The transition checks the persisted status, refund flag, retry count and provider order ID. A losing concurrent update returns `skipped`; a successful transition retains the retry-limit audit event.
- Provider price-cache cleanup handles both resolved and rejected promises, avoiding an unhandled rejection from a discarded `finally()` promise. Decimal-price normalization remains unchanged.
- Safe mode still disables outbound integrations by default. Exact `true` opt-ins permit order polling (`SAFE_ORDER_POLLING_ENABLED`), WhatsApp (`WHATSAPP_ENABLED`, plus `WHATSAPP_AUTO_INIT` for startup), and verification/OTP mail (`AUTH_EMAIL_ENABLED`). Ordinary email and provider catalog sync remain disabled in safe mode. Opting in to polling can update orders and wallets; these controls are operational configuration, not a read-only database guarantee.
- Corrected startup wording so it does not claim WhatsApp is disabled when a separate explicit opt-in can enable it.

## Rejected security regressions

- Restored `main`'s mandatory MFA policy and login handling. The production change exempted all `CUSTOMER` accounts, including customers who had already enabled MFA, and rejected their MFA challenge exchanges. It also made privileged-role test behavior differ from the established test policy.
- Restored the one-day access-token lifetime. The proposed 30-day customer bearer token increased the exposure window without adding token rotation or refresh-token support. Existing session-version revocation remains intact.

## Validation and isolation

Review used a separate Git worktree without copying application `.env` files. Existing dependencies were reused through a directory junction. A review-only Node preload blocked non-loopback TCP connections. MongoDB tests used a newly created local single-node replica set with a unique data directory and the existing test setup/teardown; no customer database, production service or real notification channel was used.

Regression coverage includes concurrent retry-limit transitions, stale pending results after completion, absence of timeout refunds, retry-limit audits through the service, failed shared catalog fetch and recovery, exact operational opt-ins, SMTP suppression in test mode, mandatory MFA and the one-day token lifetime. Existing financial, pricing, fulfillment, authentication and session suites are also run.

The uncommitted `adapter.factory.js` change in the original checkout is outside this review and is preserved. No deployment, seed/migration command, customer-data correction or secret-file change is part of this merge.

The full run exposed three stale assertions/fixtures already present in `main`: a session test expected 900 seconds although `main` issues one-day access tokens, and two native Google success fixtures omitted the audience, issuer and expiry now required by `main`. Tests were updated to assert the existing one-day policy and supply valid verified claims; runtime authentication checks were not relaxed. The unverified-email fixture now also supplies valid claims so it specifically exercises email verification.

Final validation: **73 suites, 1298 tests passed, zero failed or skipped** on a fresh local MongoDB 7.0.14 replica set. The final targeted regression run also passed 55 tests, and the corrected fixture files passed 14 tests. Jest retains the repository's existing `--forceExit` behavior; some fire-and-forget notification attempts log missing local configuration during tests. Real SMTP, WhatsApp and supplier delivery were not exercised.
