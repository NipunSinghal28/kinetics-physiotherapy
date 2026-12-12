FIRST-TIME KINETICS SETUP

1. In Supabase Dashboard > SQL Editor, run:
   supabase/migrations/202612110001_complete_booking_workflow.sql

2. Then run:
   FIRST-TIME-SETUP.sql
   This creates/updates Dr. Ravi and Dr. Nishath as active public doctor records.

3. Create the first clinic administrator login:
   Supabase Dashboard > Authentication > Users > Add user.
   Create/invite the initial admin using the intended admin email. If you choose
   invite, the user must accept the email invitation and set a password.
   Then edit the admin email in the commented SQL block in FIRST-TIME-SETUP.sql,
   uncomment that block, and run it. The profile role becomes clinic_admin.

4. Create doctor logins the same way in Authentication > Users. After each doctor
   user exists, run the matching commented SQL block in FIRST-TIME-SETUP.sql.
   Their profiles get role=doctor and are linked to the public doctor records.

5. Both clinic_admin and doctor have management access in the supplied role helper.
   Do not set the doctor records themselves to clinic_admin: doctor_profile_id
   links a public doctor profile to a login profile; the login role remains doctor.

6. In the frontend project folder, run npm.cmd install then npm.cmd run dev.

EMAIL BUTTON:
The public website's Send an email link now opens a Gmail compose window in a new
browser tab using the configured clinic email address. It does not send mail
silently; the visitor still reviews and presses Send in Gmail. Verify the address
in src/config/clinic.ts before publishing.


WEBSITE IMAGE LIBRARY
All image assets are in public/images/ (clinic/ and doctors/). The included SVGs are labelled placeholders, not real clinic or doctor photographs. Replace them with approved photographs using the same filenames, or update src/config/clinic.ts and doctors.photo_url if you change filenames/extensions. See public/images/README.md.

EDGE FUNCTIONS
The full project uses six Edge Functions:
- create-staff-account (already deployed in your current project)
- register-patient (already deployed; redeploy the updated source so doctors are authorised too)
- submit-appointment-request (already deployed; redeploy the updated source with server-side slot checks)
- get-appointment-availability (NEW: deploy this; the website calls it when a doctor/date is selected)
- review-appointment-request (NEW: deploy this; the dashboard calls it to approve/contact/reject requests)
- invite-patient-account (NEW: deploy this; the patient page calls it to send a portal invitation)

Use the exact names and commands in README.md. Public availability and submission functions have JWT verification disabled; authenticated management functions require a valid session. The frontend function names and deployed function names must match exactly.
