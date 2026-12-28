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

Optional. The owner can also get a WhatsApp message for every new order. Alerts are saved with the order and retried if they fail.

1. In [Meta for Developers](https://developers.facebook.com), create an app with WhatsApp. The sender must be a different number from the one that receives the alerts. Meta's free test number works for a trial.
2. Create a message template named `new_order`, category **Utility**, language **English**, with this body:

   > New order {{1}}. Items: {{2}}. Total: {{3}}. Customer: {{4}}, {{5}}. Deliver to: {{6}}. Check the payment in the app.

3. Fill in `WHATSAPP_TOKEN` (use a permanent system user token) and `WHATSAPP_PHONE_NUMBER_ID`.
4. In the app, open **More** and tap **Send a test alert**.

## Payments

Customers pay the shop directly with Mobile Money. The order page shows the owner's MoMo number and name from **More**, and the owner taps **Mark as paid** when the money arrives. A customer can say "I have paid", which only asks the owner to check. Automatic payments with Paypack are kept on the branch `claude/paypack-payments`.

## Notifications

The owner's phone gets a notification for every new order and when a customer says they paid. A customer can ask for one when the payment is confirmed. They use the browser's own push service, so there is no account or key to set up. The app makes its keys once and keeps them in the database (`config/push`). Do not delete them, or every phone must turn notifications on again.

On iPhones, notifications only work after the app is added to the Home Screen (iOS 16.4 or newer).

## Good to know

- Clothes are held for 2 hours while the customer pays, then go back on sale. Once the customer says they paid, they are held for 48 hours so the owner can check.
- A web page cannot read the location while the phone is locked or another app is in front. Sharing pauses and continues when the rider returns to the page. Tracking without gaps needs a phone app.
- The rider's position is erased when the delivery ends.
- Only the server can read the database. `firestore.rules` refuses everyone else.
- Pages that are open during an update keep working, because `next.config.ts` fixes the names of the form actions. If an action was renamed or removed, the page reloads and keeps what was typed (`src/lib/outdated.ts`).

## Tests

- `npm test` runs the order and stock rules against the Firebase emulator (needs Java 25).
- `npm run test:e2e` plays owner, customer and rider in Chrome against a running production build. See the top of `tests/e2e.ts`.
