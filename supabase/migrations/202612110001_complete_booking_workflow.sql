-- Kinetics Physiotherapy: public appointment requests, slot capacity,
-- request review, appointment conversion, and in-app notifications.
-- Run in Supabase SQL Editor after confirming the existing table columns.

-- Doctors and clinic admins intentionally share management permissions.
CREATE OR REPLACE FUNCTION public.is_clinic_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role IN ('clinic_admin', 'doctor')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_clinic_team()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role IN ('clinic_admin', 'doctor', 'clinic_staff')
  );
$$;
GRANT EXECUTE ON FUNCTION public.is_clinic_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_clinic_team() TO authenticated;

DROP POLICY IF EXISTS "Clinic admins manage doctors" ON public.doctors;
DROP POLICY IF EXISTS "Privileged users manage doctors" ON public.doctors;
CREATE POLICY "Privileged users manage doctors"
  ON public.doctors FOR ALL TO authenticated
  USING (public.is_clinic_admin()) WITH CHECK (public.is_clinic_admin());

CREATE TABLE IF NOT EXISTS public.appointment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  doctor_record_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  service TEXT NOT NULL,
  preferred_date DATE NOT NULL,
  preferred_time TIME NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'contacted', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointment_requests_status ON public.appointment_requests(status);
CREATE INDEX IF NOT EXISTS idx_appointment_requests_date ON public.appointment_requests(preferred_date);
CREATE INDEX IF NOT EXISTS idx_appointment_requests_doctor ON public.appointment_requests(doctor_record_id);

ALTER TABLE public.appointment_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Clinic team can view appointment requests" ON public.appointment_requests;
DROP POLICY IF EXISTS "Clinic team can update appointment requests" ON public.appointment_requests;
DROP POLICY IF EXISTS "Privileged team can view appointment requests" ON public.appointment_requests;
DROP POLICY IF EXISTS "Privileged team can update appointment requests" ON public.appointment_requests;
CREATE POLICY "Privileged team can view appointment requests"
  ON public.appointment_requests FOR SELECT TO authenticated
  USING (public.is_clinic_admin());
REVOKE ALL ON public.appointment_requests FROM anon;
REVOKE UPDATE ON public.appointment_requests FROM authenticated;
GRANT SELECT ON public.appointment_requests TO authenticated;

-- Public requests may belong to a person who has not created a portal login.
ALTER TABLE public.patients ALTER COLUMN auth_user_id DROP NOT NULL;

-- Clinic-wide in-app notifications. Both doctors and clinic admins receive
-- all request alerts; email routing is handled separately by the Edge Function.
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'appointment_request',
  entity_id UUID,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, created_at DESC) WHERE read_at IS NULL;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
REVOKE ALL ON public.notifications FROM anon;
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_new_appointment_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, notification_type, entity_id)
  SELECT p.id,
         'New appointment request',
         'A new appointment request has been received for ' || NEW.full_name || '.',
         'appointment_request',
         NEW.id
  FROM public.profiles p
  WHERE p.role IN ('clinic_admin', 'doctor');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notify_new_appointment_request_trigger ON public.appointment_requests;
CREATE TRIGGER notify_new_appointment_request_trigger
AFTER INSERT ON public.appointment_requests
FOR EACH ROW EXECUTE FUNCTION public.notify_new_appointment_request();

-- The public clinic schedule: 45-minute slots, 9 AM-1 PM and 4 PM-8 PM.
CREATE OR REPLACE FUNCTION public.is_kinetics_slot(p_time TIME)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_time IN (
    TIME '09:00', TIME '09:45', TIME '10:30', TIME '11:15', TIME '12:00',
    TIME '16:00', TIME '16:45', TIME '17:30', TIME '18:15', TIME '19:00'
  );
$$;

-- Reserve capacity for public requests. This trigger serializes bookings for
-- the same clinic date/slot and prevents a fifth concurrent booking.
CREATE OR REPLACE FUNCTION public.guard_appointment_request_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_end TIME;
  v_doctor_available BOOLEAN;
  v_doctor_profile_id UUID;
  v_doctor_conflict BOOLEAN;
  v_count INTEGER;
BEGIN
  IF NEW.status NOT IN ('pending', 'contacted') THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_kinetics_slot(NEW.preferred_time) THEN
    RAISE EXCEPTION 'Please choose one of the clinic appointment slots.';
  END IF;
  IF NEW.preferred_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
     OR (NEW.preferred_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
         AND NEW.preferred_time <= (NOW() AT TIME ZONE 'Asia/Kolkata')::TIME) THEN
    RAISE EXCEPTION 'Please choose a future appointment time.';
  END IF;

  v_end := NEW.preferred_time + INTERVAL '45 minutes';
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'kinetics:' || NEW.preferred_date::TEXT || ':' || NEW.preferred_time::TEXT, 0
  ));

  SELECT (is_active AND accepting_appointments AND availability_status = 'available'), doctor_profile_id
    INTO v_doctor_available, v_doctor_profile_id
  FROM public.doctors WHERE id = NEW.doctor_record_id;
  IF COALESCE(v_doctor_available, FALSE) = FALSE THEN
    RAISE EXCEPTION 'This doctor is not currently accepting appointments.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE (a.doctor_record_id = NEW.doctor_record_id
        OR (v_doctor_profile_id IS NOT NULL AND a.doctor_id = v_doctor_profile_id))
      AND a.appointment_date = NEW.preferred_date
      AND a.status IN ('scheduled', 'confirmed')
      AND a.start_time < v_end
      AND COALESCE(a.end_time, a.start_time + INTERVAL '45 minutes') > NEW.preferred_time
  ) OR EXISTS (
    SELECT 1 FROM public.appointment_requests r
    WHERE r.doctor_record_id = NEW.doctor_record_id
      AND r.preferred_date = NEW.preferred_date
      AND r.status IN ('pending', 'contacted')
      AND r.id IS DISTINCT FROM NEW.id
      AND r.preferred_time < v_end
      AND r.preferred_time + INTERVAL '45 minutes' > NEW.preferred_time
  ) INTO v_doctor_conflict;

  IF v_doctor_conflict THEN
    RAISE EXCEPTION 'This doctor already has a booking in that time slot.';
  END IF;

  SELECT
    (SELECT COUNT(*) FROM public.appointments a
      WHERE a.appointment_date = NEW.preferred_date
        AND a.status IN ('scheduled', 'confirmed')
        AND a.start_time < v_end AND COALESCE(a.end_time, a.start_time + INTERVAL '45 minutes') > NEW.preferred_time)
    +
    (SELECT COUNT(*) FROM public.appointment_requests r
      WHERE r.preferred_date = NEW.preferred_date
        AND r.status IN ('pending', 'contacted')
        AND r.id IS DISTINCT FROM NEW.id
        AND r.preferred_time < v_end
        AND r.preferred_time + INTERVAL '45 minutes' > NEW.preferred_time)
  INTO v_count;

  IF v_count >= 4 THEN
    RAISE EXCEPTION 'Clinic capacity is full for this time slot.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_appointment_request_capacity_trigger ON public.appointment_requests;
CREATE TRIGGER guard_appointment_request_capacity_trigger
BEFORE INSERT OR UPDATE OF doctor_record_id, preferred_date, preferred_time, status
ON public.appointment_requests
FOR EACH ROW EXECUTE FUNCTION public.guard_appointment_request_capacity();

-- Preserve doctor-level one-patient-at-a-time protection, including legacy
-- appointments that have only doctor_id populated.
CREATE OR REPLACE FUNCTION public.validate_doctor_appointment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doctor_profile_id UUID;
  v_doctor_available BOOLEAN;
  v_has_conflict BOOLEAN;
BEGIN
  IF NEW.doctor_record_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT'
     OR NEW.doctor_record_id IS DISTINCT FROM OLD.doctor_record_id
     OR NEW.appointment_date IS DISTINCT FROM OLD.appointment_date
     OR NEW.start_time IS DISTINCT FROM OLD.start_time
     OR NEW.end_time IS DISTINCT FROM OLD.end_time
     OR (NEW.status IN ('scheduled', 'confirmed') AND NEW.status IS DISTINCT FROM OLD.status) THEN
    SELECT (is_active = TRUE AND accepting_appointments = TRUE AND availability_status = 'available'), doctor_profile_id
      INTO v_doctor_available, v_doctor_profile_id
    FROM public.doctors WHERE id = NEW.doctor_record_id;
    IF COALESCE(v_doctor_available, FALSE) = FALSE THEN
      RAISE EXCEPTION 'This doctor is not currently accepting appointments.';
    END IF;
  ELSE
    SELECT doctor_profile_id INTO v_doctor_profile_id
    FROM public.doctors WHERE id = NEW.doctor_record_id;
  END IF;

  IF NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    NEW.doctor_record_id::TEXT || ':' || NEW.appointment_date::TEXT, 0
  ));

  SELECT EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE (a.doctor_record_id = NEW.doctor_record_id
        OR (v_doctor_profile_id IS NOT NULL AND a.doctor_id = v_doctor_profile_id))
      AND a.appointment_date = NEW.appointment_date
      AND a.status IN ('scheduled', 'confirmed')
      AND a.start_time < NEW.end_time
      AND COALESCE(a.end_time, a.start_time + INTERVAL '45 minutes') > NEW.start_time
      AND a.id IS DISTINCT FROM NEW.id
  ) INTO v_has_conflict;

  IF v_has_conflict THEN
    RAISE EXCEPTION 'This doctor already has an overlapping appointment.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS validate_doctor_appointment_trigger ON public.appointments;
CREATE TRIGGER validate_doctor_appointment_trigger
BEFORE INSERT OR UPDATE ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.validate_doctor_appointment();

-- Apply the same clinic-wide capacity limit to appointments created by staff.
CREATE OR REPLACE FUNCTION public.guard_clinic_appointment_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
  v_end TIME;
BEGIN
  IF NEW.status NOT IN ('scheduled', 'confirmed') THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_kinetics_slot(NEW.start_time)
     OR NEW.end_time IS NULL
     OR NEW.end_time IS DISTINCT FROM (NEW.start_time + INTERVAL '45 minutes')::TIME THEN
    RAISE EXCEPTION 'Appointments must use a clinic 45-minute slot.';
  END IF;
  IF NEW.appointment_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
     OR (NEW.appointment_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
         AND NEW.start_time <= (NOW() AT TIME ZONE 'Asia/Kolkata')::TIME) THEN
    RAISE EXCEPTION 'Please choose a future appointment time.';
  END IF;

  v_end := NEW.end_time;
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'kinetics:' || NEW.appointment_date::TEXT || ':' || NEW.start_time::TEXT, 0
  ));

  SELECT
    (SELECT COUNT(*) FROM public.appointments a
      WHERE a.appointment_date = NEW.appointment_date
        AND a.status IN ('scheduled', 'confirmed')
        AND a.id IS DISTINCT FROM NEW.id
        AND a.start_time < v_end AND COALESCE(a.end_time, a.start_time + INTERVAL '45 minutes') > NEW.start_time)
    +
    (SELECT COUNT(*) FROM public.appointment_requests r
      WHERE r.preferred_date = NEW.appointment_date
        AND r.status IN ('pending', 'contacted')
        AND r.preferred_time < v_end
        AND r.preferred_time + INTERVAL '45 minutes' > NEW.start_time)
  INTO v_count;

  IF v_count >= 4 THEN
    RAISE EXCEPTION 'Clinic capacity is full for this time slot.';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_clinic_appointment_capacity_trigger ON public.appointments;
CREATE TRIGGER guard_clinic_appointment_capacity_trigger
BEFORE INSERT OR UPDATE OF appointment_date, start_time, end_time, status
ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.guard_clinic_appointment_capacity();

-- Convert a public request into a patient record and a real appointment in
-- one database transaction. The request is marked approved before insertion;
-- the transaction-level slot lock prevents the reservation being lost.
CREATE OR REPLACE FUNCTION public.approve_appointment_request(
  p_request_id UUID,
  p_reviewer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.appointment_requests%ROWTYPE;
  v_doctor public.doctors%ROWTYPE;
  v_patient_id UUID;
  v_appointment_id UUID;
  v_end TIME;
  v_role TEXT;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = p_reviewer_id;
  IF v_role IS NULL OR v_role NOT IN ('clinic_admin', 'doctor') THEN
    RAISE EXCEPTION 'Only doctors and clinic admins can approve requests.';
  END IF;

  SELECT * INTO v_request FROM public.appointment_requests
  WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appointment request not found.'; END IF;
  IF v_request.status NOT IN ('pending', 'contacted') THEN
    RAISE EXCEPTION 'This request has already been reviewed.';
  END IF;

  v_end := v_request.preferred_time + INTERVAL '45 minutes';
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'kinetics:' || v_request.preferred_date::TEXT || ':' || v_request.preferred_time::TEXT, 0
  ));

  SELECT * INTO v_doctor FROM public.doctors
  WHERE id = v_request.doctor_record_id FOR SHARE;
  IF NOT FOUND OR NOT v_doctor.is_active OR NOT v_doctor.accepting_appointments
     OR v_doctor.availability_status <> 'available' THEN
    RAISE EXCEPTION 'The selected doctor is no longer available.';
  END IF;

  UPDATE public.appointment_requests
  SET status = 'approved', reviewed_by = p_reviewer_id, reviewed_at = NOW()
  WHERE id = p_request_id;

  SELECT id INTO v_patient_id FROM public.patients
  WHERE phone = v_request.phone
     OR (v_request.email IS NOT NULL AND LOWER(email) = LOWER(v_request.email))
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    INSERT INTO public.patients (auth_user_id, full_name, phone, email, created_by)
    VALUES (NULL, v_request.full_name, v_request.phone, v_request.email, p_reviewer_id)
    RETURNING id INTO v_patient_id;
  END IF;

  INSERT INTO public.appointments (
    patient_id, doctor_id, doctor_record_id, appointment_date,
    start_time, end_time, appointment_type, reason_for_visit,
    status, created_by
  ) VALUES (
    v_patient_id, v_doctor.doctor_profile_id, v_doctor.id,
    v_request.preferred_date, v_request.preferred_time, v_end,
    v_request.service, v_request.message, 'scheduled', p_reviewer_id
  ) RETURNING id INTO v_appointment_id;

  RETURN jsonb_build_object(
    'request_id', p_request_id,
    'patient_id', v_patient_id,
    'appointment_id', v_appointment_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.approve_appointment_request(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_appointment_request(UUID, UUID) TO service_role;
