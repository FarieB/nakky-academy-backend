# Google Play Billing setup

## Product configuration

Create and activate the products in Google Play Console before testing purchases. Product IDs must match exactly between Play Console and Nakky Academy.

- Candidate verification: a **prepaid one-year subscription base plan** (not auto-renewing). Set `GOOGLE_PLAY_CANDIDATE_PRODUCT_ID`, `GOOGLE_PLAY_CANDIDATE_PRICE_ZAR`, and optionally `GOOGLE_PLAY_CANDIDATE_BASE_PLAN_ID` when the product has multiple base plans.
- Employer monthly and annual plans: auto-renewing subscription base plans. Set `googlePlayProductId`, `googlePlayBasePlanId`, and `billingType: "subscription"` on each `SubscriptionPlan`.
- Employer 120-day plan: one-time in-app product. Set `googlePlayProductId` and `billingType: "one_time"` on its `SubscriptionPlan`. Its Nakky entitlement duration is controlled by `durationDays`.
- Student courses: one-time, non-consumable in-app products. Set each course's `googlePlayProductId`. Course price is R1,420 in Nakky Academy.

## One-time course price migration

After pulling the backend changes and before taking Google Play payments, run this once from the backend project folder:

```bash
npm run migrate:course-price
```

This updates existing course records to the fixed R1,420 price. New and edited courses are already saved at R1,420.

## Server configuration

Set these environment variables on the backend host:

- `GOOGLE_PLAY_PACKAGE_NAME=za.co.nakkyacademy.app`
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: the service-account JSON for an account granted access to the app in Play Console.
- `GOOGLE_PLAY_CANDIDATE_PRODUCT_ID`
- `GOOGLE_PLAY_CANDIDATE_BASE_PLAN_ID` (optional if the candidate product has only one base plan)
- `GOOGLE_PLAY_CANDIDATE_PRICE_ZAR`
- `GOOGLE_PLAY_PUBSUB_AUDIENCE`: the exact audience configured on the Pub/Sub push subscription.
- `GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT_EMAIL`: the email claim of the service account used for authenticated Pub/Sub push.

Do not put service-account credentials in the mobile app or commit them to Git. Keep the private key in the hosting provider's secret manager.

The backend needs the Google Play Developer API enabled for the Google Cloud project and the service account granted the appropriate Play Console app permissions.

## Verification flow

The authenticated mobile app posts `purchaseToken`, `productId`, `purchaseType`, and the related `courseId` or `planId` to `POST /api/payments/google-play/verify`. The backend queries the Google Play Developer API and checks that the purchase belongs to the Nakky Academy package and the expected product before creating a paid payment and granting the entitlement.

The mobile app must call Expo IAP's `finishTransaction` only after the verification endpoint returns success. Use `isConsumable: true` only for the employer 120-day one-time product; courses are non-consumable and subscriptions are finished as non-consumables.

## Important before production

- Configure Real-time Developer Notifications (RTDN) to publish to a Pub/Sub topic and configure an authenticated push subscription targeting `POST /api/payments/google-play/rtdn`. Set the expected OIDC audience and push service-account email above. Verify the push subscription and test renewal/cancellation events before production. The handler fetches the latest subscription state from Google before updating access. One-time product cancellation events are also processed.
- Test with Play Console license testers and an internal testing track on a real Android device.
- In the mobile repository, run `npx expo install expo-iap` and commit the refreshed `package-lock.json`. The backend uses its existing `axios` and `jsonwebtoken` dependencies for Google API authentication.
- Do not deploy until RTDN handling, refund/revocation handling, and end-to-end purchase tests are complete.


## Mapping existing employer plans

Use the admin endpoint after signing in as an admin:

`PATCH /api/subscriptions/plan/:planId/google-play`

Example JSON body:

```json
{
  "googlePlayProductId": "nakky_employer_subscription",
  "googlePlayBasePlanId": "monthly",
  "billingType": "subscription"
}
```

For the 120-day employer package, set `billingType` to `one_time` and omit the base plan ID. For each course, an admin can set `googlePlayProductId` when creating or updating the course.


## Mobile app setup (Expo SDK 57)

The mobile app uses `expo-iap` and must run as a custom native development/release build. It will not work in Expo Go.

On the Windows development machine:

1. Use Node.js 22.13.x for Expo SDK 57.
2. In the mobile project folder, run `npx expo install expo-iap` to align the package and refresh `package-lock.json`.
3. Run `npx expo prebuild --platform android` to generate/update the Android native project. Do not use `--clean` unless you intentionally want to regenerate all native files.
4. Build and install a development build on a real Android device with `npx expo run:android --device`.
5. For a local release APK, run `gradlew.bat assembleRelease` from the generated `android` folder after configuring the release signing credentials.

Expo SDK 57 already uses the Kotlin 2.1.20 toolchain expected by the current Expo IAP setup; do not force a newer Kotlin compiler override. Google Play Billing testing requires a real device and an app uploaded to an internal testing track with products configured in Play Console.
