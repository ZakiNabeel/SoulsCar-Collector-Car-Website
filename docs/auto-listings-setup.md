# Automatic listings: setup

With this switched on, a seller's Sell a Car submission becomes a ready-made
listing. The owner checks it on a private page, edits anything, and taps
Approve; the car is on the site straight away. Nothing goes live without him.

Until the settings below are added, the site behaves exactly as before (the
form emails the listing and photos to soulcarspakistan@gmail.com).

## What happens

1. The seller fills the Sell a Car form. Photos are compressed in the browser
   as before, then uploaded to Cloudinary under `Website Inventory/<car>-<id>`
   and named 1, 2, 3… so photo 1 is the cover.
2. A row is added to the **Pending** tab, laid out like a Cars row (name,
   price as "PKR 1.25 Cr", spec line, location, Cloudinary folder…), plus the
   seller's name, phone, email and notes.
3. The owner gets an email with photo previews and a **Review and approve**
   button that opens `/admin`.
4. On `/admin` (password protected) he edits any field and taps **Approve and
   publish** or **Reject**. Approve copies the row to the **Cars** tab, so the
   car is on the site at once. He can tick "Email the seller" and also gets a
   ready WhatsApp message to send the seller himself.
5. The **On the site** list has a **Mark sold** button: it moves the car's row
   from Cars to a **Sold** tab (kept for records) and takes it off the site.

Spam and duplicates: a hidden bot trap on the form; at most 3 submissions per
phone number per 24 hours (change with DAILY_LIMIT); the same phone + make +
model + year can't be sent twice while the first is still waiting.

If the sheet script is down, the submission falls back to the old email with
photos attached, so no lead is lost.

## Setup (about 15 minutes)

### 1. Add the script to the sheet

1. Open the SoulCars Google Sheet → **Extensions → Apps Script**.
2. Replace the code with `apps-script/SoulCars-Listings.gs` from this repo and save.
3. **Project Settings → Script properties → Add**:
   - `SECRET`: a long random string (for example from a password generator).
   - `PRIVATE_SPREADSHEET_ID` (recommended): the ID of a separate sheet that
     only the owner can open. The Pending and Sold tabs are created there,
     because they hold sellers' phone numbers and emails, and the main sheet
     must stay readable by link for the website. Leave it out to keep them in
     the main sheet.
4. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access:
   **Anyone**. Deploy, approve the Google permissions, and copy the web app URL.

The Pending and Sold tabs are created by themselves on first use.

### 2. Add the settings to the website (Vercel → Settings → Environment Variables)

| Name | Value |
|---|---|
| `LISTINGS_SCRIPT_URL` | the web app URL from step 1.4 |
| `LISTINGS_SCRIPT_SECRET` | the same `SECRET` as in the script |
| `ADMIN_PASSWORD` | the owner's password for /admin (8+ characters) |
| `SITE_URL` | `https://soulcars.pk` (optional, this is the default) |

Cloudinary and Resend use the settings the site already has. For emails to
sellers to arrive, `RESEND_FROM` must be an address on a domain verified in
Resend.

Redeploy. Then open `/admin`, log in, and send a test car through the Sell a
Car form.

### Updating the script later

Edit the code in Apps Script, then **Deploy → Manage deployments → Edit →
Version: New version → Deploy**. The URL stays the same.

## Not included yet

- WhatsApp alerts to the owner: this needs the WhatsApp Business API from the
  inbox project. Until then the owner gets the email.
- Rejected cars keep their photos in Cloudinary; delete the folder by hand if
  it isn't wanted.
