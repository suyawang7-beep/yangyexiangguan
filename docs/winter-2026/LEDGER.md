# Implementation ledger

2026-12-15: Plan accepted; active scope is first independently testable catalog/shop foundation. Branch codex/winter-commerce-backend-20261215, source5adb00e. Runtime361aa95 cannot be fetched; independent repository-object checks found no local copy; current SSH not authenticated. No production access/mutation this run.

Ruling: Enable only with explicit ENABLE_WINTER_COMMERCE=1, off by default; off must add zero winter tables. This protects existing site while latest runtime is reconciled.
Ruling: Preserve old item-name assets and island_items; no automatic legacy conversion. Product assets reference managed souvenir hashes, missing files block publication, empty assets explicitly mark placeholders.
Ruling: Fixed total stock (not remaining stock) and per-offer/user lifetime limit for this first shop slice. Configured ISO dates use inclusive start/exclusive end. Activity-wide limits/event scheduler come later.
Ruling: Tickets are permanent integer consumables with parent-transaction ledger only. No direct administrator grant route; mail claims and gacha spend integration remain pending.

Completed: new catalog/shop/inventory/order/movement schema, private ticket ledger, original ledger debit, versioned drafts/publish, real authenticated API and native admin forms, interface document.
Tests: winter-commerce.mjs four cases; winter-commerce-http.mjs one case; winter-tickets.mjs one case; winter-admin-browser.cjs PASS; original admin-v2-components.mjs and admin-v2-writes.mjs PASS. All temporary/synthetic.
Review: fresh-context static review found no blocking findings in auth/transactions/idempotency/stock/limits/publication/tickets. Did not certify compatibility with production361aa95.
Pending: latest source/schema reconciliation; activity-wide configuration, email ticket claim, gacha/pity/recycling, winter passport/makeup/milestones, full new asset lifecycle and visual integration. No production deployment.
