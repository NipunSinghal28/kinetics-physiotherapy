-- Kinetics Physiotherapy: first-time setup
-- Run this AFTER the main migration, in Supabase SQL Editor.
-- This creates/updates the two public doctor records without creating login accounts.

DO $$
DECLARE
  v_ravi_id UUID;
  v_nishath_id UUID;
BEGIN
  SELECT id INTO v_ravi_id
  FROM public.doctors
  WHERE lower(trim(full_name)) IN ('dr ravi', 'dr. ravi')
  ORDER BY created_at NULLS LAST
  LIMIT 1;

  IF v_ravi_id IS NULL THEN
    INSERT INTO public.doctors (
      full_name, designation, experience_years, is_active,
      accepting_appointments, availability_status, display_order, photo_url
    ) VALUES (
      'Dr. Ravi', 'Physiotherapist', 0, TRUE,
      TRUE, 'available', 1, '/images/doctors/dr-ravi.svg'
    ) RETURNING id INTO v_ravi_id;
  ELSE
    UPDATE public.doctors
    SET full_name = 'Dr. Ravi',
        is_active = TRUE,
        accepting_appointments = TRUE,
        availability_status = 'available',
        display_order = 1,
        photo_url = COALESCE(photo_url, '/images/doctors/dr-ravi.svg'),
        updated_at = NOW()
    WHERE id = v_ravi_id;
  END IF;

  SELECT id INTO v_nishath_id
  FROM public.doctors
  WHERE lower(trim(full_name)) IN ('dr nishath', 'dr. nishath')
  ORDER BY created_at NULLS LAST
  LIMIT 1;

  IF v_nishath_id IS NULL THEN
    INSERT INTO public.doctors (
      full_name, designation, experience_years, is_active,
      accepting_appointments, availability_status, display_order, photo_url
    ) VALUES (
      'Dr. Nishath', 'Physiotherapist', 0, TRUE,
      TRUE, 'available', 2, '/images/doctors/dr-nishath.svg'
    ) RETURNING id INTO v_nishath_id;
  ELSE
    UPDATE public.doctors
    SET full_name = 'Dr. Nishath',
        is_active = TRUE,
        accepting_appointments = TRUE,
        availability_status = 'available',
        display_order = 2,
        photo_url = COALESCE(photo_url, '/images/doctors/dr-nishath.svg'),
        updated_at = NOW()
    WHERE id = v_nishath_id;
  END IF;
END;
$$;

-- Verify the two public doctor records:
SELECT id, full_name, designation, is_active,
       accepting_appointments, availability_status, doctor_profile_id
FROM public.doctors
WHERE lower(trim(full_name)) IN ('dr. ravi', 'dr. nishath')
ORDER BY display_order;

-- IMPORTANT: Login accounts must first be created in Supabase Dashboard > Authentication > Users.
-- After creating/inviting the initial administrator, replace the email below and run:
--
-- INSERT INTO public.profiles (id, full_name, role)
-- SELECT id,
--        COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1)),
--        'clinic_admin'
-- FROM auth.users
-- WHERE lower(email) = lower('YOUR_ADMIN_EMAIL@example.com')
-- ON CONFLICT (id) DO UPDATE SET role = 'clinic_admin';
--
-- To create login access for Dr. Ravi and Dr. Nishath:
-- 1. Create/invite each doctor in Authentication > Users.
-- 2. Replace each placeholder email below and run the matching block.
--
-- Dr. Ravi:
-- INSERT INTO public.profiles (id, full_name, role)
-- SELECT u.id, 'Dr. Ravi', 'doctor'
-- FROM auth.users u
-- WHERE lower(u.email) = lower('RAVI_LOGIN_EMAIL@example.com')
-- ON CONFLICT (id) DO UPDATE SET full_name = 'Dr. Ravi', role = 'doctor';
-- UPDATE public.doctors d
-- SET doctor_profile_id = p.id, updated_at = NOW()
-- FROM public.profiles p
-- JOIN auth.users u ON u.id = p.id
-- WHERE lower(u.email) = lower('RAVI_LOGIN_EMAIL@example.com')
--   AND lower(trim(d.full_name)) = 'dr. ravi';
--
-- Dr. Nishath:
-- INSERT INTO public.profiles (id, full_name, role)
-- SELECT u.id, 'Dr. Nishath', 'doctor'
-- FROM auth.users u
-- WHERE lower(u.email) = lower('NISHATH_LOGIN_EMAIL@example.com')
-- ON CONFLICT (id) DO UPDATE SET full_name = 'Dr. Nishath', role = 'doctor';
-- UPDATE public.doctors d
-- SET doctor_profile_id = p.id, updated_at = NOW()
-- FROM public.profiles p
-- JOIN auth.users u ON u.id = p.id
-- WHERE lower(u.email) = lower('NISHATH_LOGIN_EMAIL@example.com')
--   AND lower(trim(d.full_name)) = 'dr. nishath';
