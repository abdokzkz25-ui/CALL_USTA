# ADR-004: Cash on site at launch, no in-app payments

Status: Accepted, owner to confirm (production plan sections 4 and 7)

## Context

Taking card payments in Turkey needs a registered business. iyzico (Pazaryeri, sub-merchant model) needs a sole proprietorship or a limited company. Stripe is believed not to support Turkish merchants, but that page could not be loaded on 2026-12-13, so it is unverified. A payments module adds PCI scope, webhooks, refunds and disputes.

## Decision

At launch the customer pays the usta in cash at the job. The app records the agreed quote but does not move money. The `payments` module and the `/api/payments/webhook` route stay a stub until a company exists. Later, add iyzico Pazaryeri.

## Consequences

- No PCI scope, no payment fees, no webhook security to run at launch.
- The platform cannot take a commission automatically or hold funds, so there is no escrow and no refund path. Disputes are handled by support and reviews.
- Cash gives users no payment evidence, so keep the accepted quote and job status history as the record.
- Any payment code written later must be idempotent on the provider event id and verify the provider HMAC.
