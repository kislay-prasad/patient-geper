# Sign in with Google or Microsoft (Outlook)

## What it does

A patient clicks **Continue with Google** or **Continue with Microsoft**. If the email address on that account is the
one the hospital has for them, they are signed in without a password.

- It never creates a new account. The hospital still creates patient accounts.
- If the same email is registered at two hospitals, the patient is asked to use their password instead.
- Staff cannot sign in this way.
- The buttons stay hidden until you complete the steps below.

Which accounts work:

| Account | Works? |
|---|---|
| Gmail | Yes |
| Work or college email run by Google | Yes |
| Outlook.com, Hotmail, Live, MSN | Yes |
| Work or college email run by Microsoft | Usually not. Microsoft must also confirm the domain owner verified the address (`xms_edov`), and may not send that to an app that also accepts personal accounts |
| Any other address (Yahoo and so on) | No, use the password |

## Part 1: Google (about 10 minutes, free)

1. Open <https://console.cloud.google.com> and sign in with your Google account.
2. Create a new project. Name it `MY GE FILE`.
3. Search for **Google Auth Platform** and click **Get started**. Enter the app name and your email, and choose
   **External**.
4. Open **Clients** > **Create client** > **Web application**.
5. Under **Authorised redirect URIs**, add exactly:
   `http://localhost:8778/portal/oauth/google/callback`
6. Click **Create**. Copy the **Client ID** and **Client secret** now. The secret is shown only once.
7. Under **Audience**, add your own Gmail as a **test user**. (Before real patients use it, click **Publish app**.)

## Part 2: Microsoft (about 10 minutes, free)

1. Open <https://entra.microsoft.com> and sign in. If it says you have no directory, it will ask you to create a free
   Azure account first.
2. Go to **App registrations** > **New registration**. Name it `MY GE FILE`.
3. Under **Supported account types**, choose the option that includes **personal Microsoft accounts** as well as
   organisations.
4. Under **Redirect URI**, choose **Web** and enter exactly:
   `http://localhost:8778/portal/oauth/microsoft/callback`
5. Click **Register**. Copy the **Application (client) ID**.
6. Open **Certificates & secrets** > **New client secret**. Copy the **Value** (not the Secret ID).

## Part 3: Put the keys on your laptop

Create a file called `.portal_signin.env` in `C:\Users\kisla\` with these five lines, filling in your own values:

```
CLINICAL_PORTAL_PUBLIC_URL=http://localhost:8778
CLINICAL_GOOGLE_CLIENT_ID=
CLINICAL_GOOGLE_CLIENT_SECRET=
CLINICAL_MICROSOFT_CLIENT_ID=
CLINICAL_MICROSOFT_CLIENT_SECRET=
```

You can do Google only, or Microsoft only: leave the other two lines empty.

**Do not paste the secrets into a chat, an email or GitHub.**

Then restart the portal's backend (`scripts/dev-backend/stack.sh api`, with the same settings it was started with).

## To try it

The email must belong to a patient account in the portal. The made-up test patients use `@example.test` addresses,
which no Google or Microsoft account has, so a test patient with your own address has to be added first.

## For the live website

- Set `CLINICAL_PORTAL_PUBLIC_URL` to the site's `https://` address, and add the matching redirect URIs
  (`https://your-address/portal/oauth/google/callback` and `.../microsoft/callback`) in both consoles.
- Give the secrets to the server through its secret store, not a file in the repository.
- The backend must be able to reach `oauth2.googleapis.com` and `login.microsoftonline.com`.
- A patient who still has the temporary password from the hospital is asked to change it after signing in.

## How it is protected

Authorisation-code flow with PKCE, `state` and `nonce`. An email address is accepted only where the provider is the
authority for it, because a Microsoft work tenant can put any address in the `email` field. The code is in the backend:
`clinical/federated_login.py`, tested by `clinical/tests/test_portal_federated_login.py`.

**Not yet tried against the real Google or Microsoft.** The tests use a stand-in for both.

## The emailed code and "Trust this device"

After the password, Google or Microsoft, a patient on a new device gets a 6-digit code by email.

- Tick **Trust this device** and that browser is not asked again for 30 days. The password or Google check is still needed.
- Leave it unticked and a new code is sent every time.
- A code works for 10 minutes, once. Five wrong tries cancel it.

It is off until the portal can send email. For Gmail:

1. Your Google account needs **2-Step Verification** on.
2. Open <https://myaccount.google.com/apppasswords>, create an app password named `MY GE FILE`, and copy the 16 letters.
3. In `.portal_signin.env`:

```
CLINICAL_SMTP_HOST=smtp.gmail.com
CLINICAL_SMTP_PORT=587
CLINICAL_SMTP_USER=your-address@gmail.com
CLINICAL_SMTP_PASSWORD=
```

4. Restart the backend.

For the live website use the hospital's mail service or a proper sending service rather than a personal Gmail, and set
`CLINICAL_DEVICE_TRUST_KEY` to a long random secret. Waiting codes are held in memory, so a site running more than one
API process needs them moved to the database first.

Codes by phone (SMS) are not built: they need a paid SMS service.
