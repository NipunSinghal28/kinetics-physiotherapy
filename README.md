# Kinetics Physiotherapy

React + TypeScript + Vite frontend connected to Supabase. It contains the public clinic website, authentication, clinic dashboard, patient records, treatment and exercise tracking, doctor/staff management, appointments, appointment-request review, analytics and in-app request notifications.

## 1. Run locally

Requirements: Node.js 22 or later and npm.

1. Extract the ZIP.
2. Open the extracted `physiotherapy-clinic-website` folder in VS Code.
3. Copy `.env.example` to `.env`.
4. Add your Supabase Project URL and anon/public key to `.env`.
5. Open a terminal in the project folder and run:

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). To create a production build:

```powershell
npm.cmd run build
```

PowerShell may block `npm.ps1`; use `npm.cmd` as above.

## 2. Supabase setup

The existing project already uses these tables: `profiles`, `patients`, `doctors`, `appointments`, `treatment_records`, `exercise_plans`, `exercise_progress`, and `appointment_requests`.

Before using the new booking workflow, run the SQL file below in Supabase SQL Editor:

`supabase/migrations/202612110001_complete_booking_workflow.sql`

It adds clinic-wide slot capacity protection, an atomic request-approval function, notification records and the request access policies. It updates the role helpers so `clinic_admin` and `doctor` share management permissions while `clinic_staff` remains restricted. It assumes the existing appointment, doctor and patient tables/columns described in the project implementation.

Keep Row Level Security enabled. Do not expose the service-role key in the frontend or `.env`.

## Current deployment alignment

Your existing Supabase project has `create-staff-account`, `register-patient`, and `submit-appointment-request`. The source package includes updated code for `register-patient` (now authorises doctors as well as clinic admins and staff) and `submit-appointment-request` (server-side slot validation). It also includes the three functions the frontend needs but which were not in your deployed list: `get-appointment-availability`, `review-appointment-request`, and `invite-patient-account`. Deploy the missing functions and redeploy the two updated functions.

## 3. Deploy Edge Functions

Deploy each function from the project root (link the Supabase project first if this CLI folder is not linked):

```powershell
npx supabase functions deploy create-staff-account
npx supabase functions deploy register-patient
npx supabase functions deploy get-appointment-availability
npx supabase functions deploy submit-appointment-request
npx supabase functions deploy review-appointment-request
npx supabase functions deploy invite-patient-account
```

Set these Edge Function secrets in Supabase Dashboard → Edge Functions → Secrets, or with the CLI:

```powershell
npx supabase secrets set SITE_URL=https://YOUR-DEPLOYED-SITE-DOMAIN
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions. Never copy the service-role key into the Vite `.env` file.

`SITE_URL` must be the exact site origin, without a trailing slash. Add `https://YOUR-DEPLOYED-SITE-DOMAIN/reset-password` to Supabase Authentication → URL Configuration → Redirect URLs. For local invitation testing, add `http://localhost:5173/reset-password` too and set `SITE_URL` to the local origin while testing. Change it back to the deployed origin before production invitations.

Optional email notifications use Resend. Supabase Auth SMTP handles invitation/recovery emails; it is not a general-purpose email API for appointment alerts. To enable appointment alert emails, verify a sender domain with Resend and set:

```powershell
npx supabase secrets set RESEND_API_KEY=YOUR_RESEND_API_KEY
npx supabase secrets set NOTIFICATION_FROM_EMAIL="Kinetics Physiotherapy <appointments@your-verified-domain>"
npx supabase secrets set CLINIC_NOTIFICATION_EMAIL=YOUR_CLINIC_ADMIN_EMAIL
```

The clinic admin email receives every new request, the patient receives a receipt confirmation when they supplied an email, and the selected doctor receives only their assigned request if linked to a login profile (`doctors.doctor_profile_id`). The patient email clearly states that the appointment is not confirmed yet. Without Resend secrets, in-app notifications still work. Automated SMS/WhatsApp messages are not enabled; they require a messaging provider and approved sender setup. The public website retains a direct WhatsApp contact link.

You may set `ALLOWED_ORIGIN` to your deployed site origin to restrict browser CORS. The default in the Edge Function source is `*`; configure the secret before production.

## 4. Booking rules

- Clinic sessions: 9:00 AM–1:00 PM and 4:00 PM–8:00 PM.
- Appointment length: 45 minutes.
- Public requests show only the ten configured start times.
- Unavailable times are disabled and visually muted.
- A doctor cannot receive overlapping appointments (the existing doctor-level database trigger remains in place).
- Clinic-wide concurrent capacity is capped at four. With only two doctors and the existing one-appointment-per-doctor rule, the effective available capacity may be lower than four until additional clinicians or a different supervision model is configured.
- Public requests are not confirmed appointments until an authorised doctor/admin approves them in the dashboard. Approval creates/links a patient record and creates the appointment in one database transaction.
- Clinic staff can invite a patient to portal access from Patient Management when the patient has an email address. The invitation links the login to that patient's own record; the patient can then view their own appointments, treatment history and exercise progress.
- Both `clinic_admin` and `doctor` can manage doctors, staff, analytics and appointment requests. `clinic_staff` retains restricted clinic-team access and cannot create treatment records or manage staff/website settings.

## 5. Clinic address and contact details

Edit one file:

`src/config/clinic.ts`

Update `address`, `phoneDisplay`, `phoneDial`, `whatsappNumber`, and `email`. The current values are carried over from the project draft; verify them with the clinic before publishing. The address is currently a locality-level placeholder, not a complete postal address.

## 6. Replacing temporary images with real clinic photos

All temporary public-site images are centralised in:

`src/config/clinic.ts` → `clinicImages`

Replace each image URL with a URL for the corresponding clinic-owned photo. Recommended: upload photos to a public bucket in Supabase Storage (for example, a `clinic-website` bucket) and copy each file's public URL. Keep patient-identifiable information out of public photos unless the clinic has explicit consent.

Doctor profile photos are managed separately in Dashboard → Website Management. Upload the doctor's approved portrait to Supabase Storage, then paste its public URL into the doctor's Photo URL field. The website reads the active doctor records directly from the `doctors` table.

For a local-file approach, place images in `public/images/` and set values such as `/images/clinic-reception.jpg` in `clinicImages`. Use compressed WebP/JPEG images, ideally around 150–300 KB each, with consistent crop ratios.

## 7. Important before launch

- Replace the locality-only address and verify phone, WhatsApp and clinic email.
- Replace temporary stock imagery and complete doctor biographies/qualifications.
- Configure the deployed domain in Supabase Auth Redirect URLs and `SITE_URL`.
- Deploy the four Edge Functions and run the SQL migration.
- Configure Resend if appointment email alerts are required.
- Test staff and patient invitation acceptance, password recovery, public booking, slot conflicts, request approval, patient portal access, appointment cancellation, RLS for each role, and mobile layouts.
- The public form includes a honeypot and a basic limit of three requests per phone number per 24 hours. Add Cloudflare Turnstile or another CAPTCHA before public launch for stronger abuse protection.
- Confirm the existing `validate_doctor_appointment` trigger is still enabled. The SQL migration adds clinic-wide capacity enforcement but does not replace that trigger.

## 8. Source layout

- `src/App.tsx` — public website and password setup/recovery screen
- `src/config/clinic.ts` — clinic contact details and temporary image URLs
- `src/config/appointments.ts` — clinic slot schedule and 45-minute duration
- `src/auth/` — login and password recovery entry
- `src/dashboard/` — role-based dashboard shell and routes
- `src/pages/` — appointments, appointment requests, patients, treatments, exercise tracking, doctors/staff and analytics
- `supabase/functions/` — deployable Edge Function source, including patient portal invitations
- `supabase/migrations/` — database migration for the completed booking workflow


## Website image library

All public website imagery is centralised under `public/images/`. See `public/images/README.md` for the image inventory and replacement instructions. Doctor placeholders are set by `FIRST-TIME-SETUP.sql`; clinic/gallery paths are set in `src/config/clinic.ts`. Replace the labelled placeholders with actual clinic-owned photos before launch.
