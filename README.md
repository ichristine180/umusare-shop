# umusare-shop

A mobile web app for a shop that sells through WhatsApp. Customers order and pay from a link, the owner sees every paid order until it is delivered, and the rider shares a live location.

Built with Next.js, Firebase (Firestore and Auth) and Cloudinary. Colours and font come from `umusare_web`.

| Page | Who | What |
| --- | --- | --- |
| `/s/<shop>` | Customer | Clothes, basket, order, payment. No account. |
| `/o/<secret>` | Customer | Follow the order, see the rider, confirm receipt, leave a review |
| `/r/<secret>` | Rider | Address, call, start trip, live location, delivered. No account. |
| `/dashboard` | Owner | To deliver, orders, clothes, riders, reviews, settings |

## Set up

1. Use Node 24 and run `npm install`.
2. Copy `.env.example` to `.env.local` and fill it in.
3. In the [Firebase console](https://console.firebase.google.com), create a project, a Firestore database in production mode, and turn on **Authentication > Email/Password**. Owners still log in with their phone number; the app turns it into an internal email.
4. Send the rules and indexes to Firebase. Order lists fail without the indexes:
   `npx firebase-tools@16 deploy --only firestore --project <project-id>`
5. Create the shop and the owner's login. It prints a password to give them:
   `npm run create-owner -- --shop "Shop name" --phone 0781234567`
   Run it again with the same details to reset a forgotten password.
6. `npm run dev`, or `npm run build && npm start`.

Location needs `https`, except on `localhost`. Set `APP_URL` to the public address, because it goes into the links people receive.

`npm run seed-demo` creates a demo shop at `/s/demo` with sample clothes and orders (login 0780000001, password `demo-shop-1`). **Never run it in the real project**: that password is public.

## Put it online

The app runs on Firebase App Hosting in the project `abatozadb`. The database and logins stay in `umusare-shop`, and only the **hosting project** needs the Blaze plan. `apphosting.yaml` holds the settings.

1. In the hosting project, open **App Hosting** and create a backend named `shop` in `europe-west4`, connected to this repository, branch `main`. Every push to `main` then goes live.
2. Let the hosting use the database. In `umusare-shop`, open [IAM](https://console.cloud.google.com/iam-admin/iam?project=umusare-shop) and give `firebase-app-hosting-compute@abatozadb.iam.gserviceaccount.com` the roles **Cloud Datastore User** and **Firebase Authentication Admin**. No key file is needed.
3. In `abatozadb`, open **App Hosting > shop > Settings > Environment** and add a secret with the key `CLOUDINARY_API_SECRET`. First give `firebase-app-hosting-compute@abatozadb.iam.gserviceaccount.com` the roles **Secret Manager Secret Accessor** and **Secret Manager Viewer** on that secret, or the build fails. The other settings are in `apphosting.yaml`.
4. If the address differs from `APP_URL` in `apphosting.yaml`, change it there and push.

## WhatsApp alerts

The owner gets a message for every paid order. Alerts are saved with the order and retried if they fail.

1. In [Meta for Developers](https://developers.facebook.com), create an app with WhatsApp. The sender must be a different number from the one that receives the alerts. Meta's free test number works for a trial.
2. Create a message template named `new_paid_order`, category **Utility**, language **English**, with this body:

   > New paid order {{1}} is ready to deliver. Items: {{2}}. Total: {{3}}. Customer: {{4}}, {{5}}. Deliver to: {{6}}. Open your list to give it to a rider.

3. Fill in `WHATSAPP_TOKEN` (use a permanent system user token) and `WHATSAPP_PHONE_NUMBER_ID`.
4. In the app, open **More** and tap **Send a test alert**.

## Payments

Payments are pretend for now: `PAYMENT_PROVIDER=mock` lets anyone mark their own order as paid, so do not take real orders with it.

With `PAYMENT_PROVIDER=paypack`, the customer approves a Mobile Money request on their phone, and the shop's share is sent on by itself:

- Paypack keeps 2.5% of each payment. The customer pays half of it on top of the order, and the rest comes out of the shop's share. The percentages are in `src/lib/fees.ts`.
- The shop's share adds up in `balance` on the shop. Once it is 10,000 RWF or more, all of it is sent to the shop's `payout_phone`. Nothing is sent while `payout_phone` is empty. Only we can set it, in the database.
- Paypack takes its fee for sending from the Paypack account, so keep a little money there. If there is too little, the payout is refused and tried again after an hour.
- If Paypack's answer to a payout is lost, the payout is marked `unsure` in `payments`, and nothing more is sent to that shop. Look it up in the Paypack dashboard. If it was sent, set its `status` to `successful`. If it was not, set it to `failed` and add its amount to the shop's `balance`. In both cases set the shop's `payout_id` to null.

To connect it:

1. In the Paypack dashboard, create an application. Save its id and secret as `PAYPACK_CLIENT_ID` and `PAYPACK_CLIENT_SECRET`.
2. Add a webhook in production mode with the address `<APP_URL>/api/paypack`. Save its secret as `PAYPACK_WEBHOOK_SECRET`. Without it the app still asks Paypack itself, only slower.
3. Set `PAYMENT_PROVIDER` to `paypack`.

## Good to know

- Clothes are held for 15 minutes while the customer pays, then go back on sale.
- A web page cannot read the location while the phone is locked or another app is in front. Sharing pauses and continues when the rider returns to the page. Tracking without gaps needs a phone app.
- The rider's position is erased when the delivery ends.
- Only the server can read the database. `firestore.rules` refuses everyone else.
- Pages that are open during an update keep working, because `next.config.ts` fixes the names of the form actions. If an action was renamed or removed, the page reloads and keeps what was typed (`src/lib/outdated.ts`).

## Tests

- `npm test` runs the order and stock rules against the Firebase emulator (needs Java 25).
- `npm run test:e2e` plays owner, customer and rider in Chrome against a running production build. See the top of `tests/e2e.ts`.
