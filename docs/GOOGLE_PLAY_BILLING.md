# Google Play Billing setup

## Product configuration

Create and activate the products in Google Play Console before testing purchases. Product IDs must match exactly between Play Console and Nakky Academy.

- Candidate verification: a **prepaid one-year subscription base plan** (not auto-renewing). Set `GOOGLE_PLAY_CANDIDATE_PRODUCT_ID` and `GOOGLE_PLAY_CANDIDATE_PRICE_ZAR`.
- Employer monthly and annual plans: auto-renewing subscription base plans. Set `googlePlayProductId`, `googlePlayBasePlanId`, and `billingType: "subscription"` on each `SubscriptionPlan`.
- Employer 120-day plan: one-time in-app product. Set `googlePlayProductId` and `billingType: "one_time"` on its `SubscriptionPlan`. Its Nakky entitlement duration is controlled by `durationDays`.
- Student courses: one-time, non-consumable in-app products. Set each course's `googlePlayProductId`. Course price is R1,420 in Nakky Academy.

## Server configuration

Set these environment variables on the backend host:

- `GOOGLE_PLAY_PACKAGE_NAME=za.co.nakkyacademy.app`
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: the service-account JSON for an account granted access to the app in Play Console.
- `GOOGLE_PLAY_CANDIDATE_PRODUCT_ID`
- `GOOGLE_PLAY_CANDIDATE_PRICE_ZAR`

Do not put service-account credentials in the mobile app or commit them to Git. Keep the private key in the hosting provider's secret manager.

The backend needs the Google Play Developer API enabled for the Google Cloud project and the service account granted the appropriate Play Console app permissions.

## Verification flow

The authenticated mobile app posts `purchaseToken`, `productId`, `purchaseType`, and the related `courseId` or `planId` to `POST /api/payments/google-play/verify`. The backend queries the Google Play Developer API and checks that the purchase belongs to the Nakky Academy package and the expected product before creating a paid payment and granting the entitlement.

The mobile app must call Expo IAP's `finishTransaction` only after the verification endpoint returns success. Use `isConsumable: true` only for the employer 120-day one-time product; courses are non-consumable and subscriptions are finished as non-consumables.

## Important before production

- Configure Real-time Developer Notifications (RTDN) and a verified Pub/Sub push endpoint so renewals, cancellations, refunds, revocations, grace periods, and expiry are synchronized after the initial purchase.
- Test with Play Console license testers and an internal testing track on a real Android device.
- Run `npm install` in the backend repository to refresh `package-lock.json` after adding `googleapis`.
- Do not deploy until RTDN handling, refund/revocation handling, and end-to-end purchase tests are complete.
