import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const slots = ["09:00", "09:45", "10:30", "11:15", "12:00", "16:00", "16:45", "17:30", "18:15", "19:00"];
const duration = 45;
const capacity = 4;
const minutes = (value: string) => {
  const [h, m] = value.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};
const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && aEnd > bStart;
const indiaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const indiaNowMinutes = () => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
};

Deno.serve(async (req: Request) => {
  const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const { doctor_record_id, preferred_date } = await req.json();
    if (typeof doctor_record_id !== "string" || !/^[0-9a-f-]{36}$/i.test(doctor_record_id)) {
      return respond({ error: "Select a valid doctor." }, 400);
    }
    if (typeof preferred_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(preferred_date)) {
      return respond({ error: "Select a valid appointment date." }, 400);
    }
    const parsedDate = new Date(`${preferred_date}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== preferred_date || preferred_date < indiaToday()) {
      return respond({ error: "Select today or a future date." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, key);
    const { data: doctor, error: doctorError } = await db.from("doctors")
      .select("id, doctor_profile_id, is_active, accepting_appointments, availability_status")
      .eq("id", doctor_record_id).maybeSingle();
    if (doctorError) throw doctorError;
    if (!doctor || !doctor.is_active || !doctor.accepting_appointments || doctor.availability_status !== "available") {
      return respond({ success: true, slots: slots.map((time) => ({ time, available: false, reason: "Doctor is not accepting appointments." })) });
    }

    const [appointmentsResult, requestsResult] = await Promise.all([
      db.from("appointments").select("doctor_id, doctor_record_id, start_time, end_time, status")
        .eq("appointment_date", preferred_date).in("status", ["scheduled", "confirmed"]),
      db.from("appointment_requests").select("doctor_record_id, preferred_time, status")
        .eq("preferred_date", preferred_date).in("status", ["pending", "contacted"]),
    ]);
    if (appointmentsResult.error) throw appointmentsResult.error;
    if (requestsResult.error) throw requestsResult.error;

    const appointments = appointmentsResult.data ?? [];
    const requests = requestsResult.data ?? [];
    const result = slots.map((time) => {
      const start = minutes(time);
      const end = start + duration;
      const overlappingAppointments = appointments.filter((item) => {
        const appointmentStart = minutes(item.start_time);
        // Older appointment rows may have a NULL end_time. Treat those as one
        // standard 45-minute session so they still block the correct slot.
        const appointmentEnd = item.end_time
          ? minutes(item.end_time)
          : appointmentStart + duration;
        return overlaps(start, end, appointmentStart, appointmentEnd);
      });
      const overlappingRequests = requests.filter((item) =>
        overlaps(start, end, minutes(item.preferred_time), minutes(item.preferred_time) + duration)
      );
      const isInPast = preferred_date === indiaToday() && start <= indiaNowMinutes();
      const doctorBusy = overlappingAppointments.some((item) =>
        item.doctor_record_id === doctor.id || (doctor.doctor_profile_id && item.doctor_id === doctor.doctor_profile_id)
      ) || overlappingRequests.some((item) => item.doctor_record_id === doctor.id);
      const clinicCount = overlappingAppointments.length + overlappingRequests.length;
      const available = !isInPast && !doctorBusy && clinicCount < capacity;
      return {
        time,
        available,
        reason: isInPast ? "This time has already passed." : doctorBusy ? "This doctor already has a booking." : clinicCount >= capacity ? "Clinic capacity is full." : undefined,
      };
    });

    return respond({ success: true, slots: result, clinicCapacity: capacity, sessionMinutes: duration });
  } catch (error) {
    console.error("Availability lookup error:", error);
    return respond({ error: "Unable to check appointment availability." }, 500);
  }
});
