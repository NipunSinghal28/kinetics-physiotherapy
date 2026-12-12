import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const allowedSlots = new Set(["09:00", "09:45", "10:30", "11:15", "12:00", "16:00", "16:45", "17:30", "18:15", "19:00"]);
const indiaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const indiaNowMinutes = () => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  return Number(parts.find((part) => part.type === "hour")?.value ?? "0") * 60
    + Number(parts.find((part) => part.type === "minute")?.value ?? "0");
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
}[character] ?? character));

async function sendEmail(apiKey: string, from: string, to: string, subject: string, html: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}

Deno.serve(async (req: Request) => {
  const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  try {
    const body = await req.json();
    if (typeof body.website === "string" && body.website.trim()) {
      return respond({ error: "Unable to process this request." }, 400);
    }
    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const doctorId = body.doctor_record_id;
    const service = typeof body.service === "string" ? body.service.trim() : "";
    const date = body.preferred_date;
    const time = typeof body.preferred_time === "string" ? body.preferred_time.slice(0, 5) : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!fullName || fullName.length > 100) return respond({ error: "Enter a valid name." }, 400);
    if (!phone || phone.length > 20 || !/^[0-9+\-\s()]{7,20}$/.test(phone)) return respond({ error: "Enter a valid phone number." }, 400);
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return respond({ error: "Enter a valid email address." }, 400);
    if (typeof doctorId !== "string" || !/^[0-9a-f-]{36}$/i.test(doctorId)) return respond({ error: "Select a valid doctor." }, 400);
    if (!service || service.length > 100) return respond({ error: "Select a valid service." }, 400);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < indiaToday()) return respond({ error: "Select today or a future date." }, 400);
    if (!allowedSlots.has(time)) return respond({ error: "Select one of the clinic's available 45-minute slots." }, 400);
    const [slotHour, slotMinute] = time.split(":").map(Number);
    if (date === indiaToday() && slotHour * 60 + slotMinute <= indiaNowMinutes()) {
      return respond({ error: "That appointment time has already passed. Please choose another slot." }, 409);
    }
    if (message.length > 1000) return respond({ error: "Your message is too long." }, 400);

    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, key);

    // Basic per-phone abuse control: limit repeated requests from the same
    // submitted number. Add a CAPTCHA/Turnstile challenge before public launch.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentCount, error: rateLimitError } = await db
      .from("appointment_requests")
      .select("id", { count: "exact", head: true })
      .eq("phone", phone)
      .gte("created_at", since);
    if (rateLimitError) throw rateLimitError;
    if ((recentCount ?? 0) >= 3) {
      return respond({ error: "A maximum of three requests can be submitted from this phone number in 24 hours. Please contact the clinic if you need help." }, 429);
    }

    const { data: doctor, error: doctorError } = await db.from("doctors")
      .select("id, full_name, doctor_profile_id")
      .eq("id", doctorId).eq("is_active", true).eq("accepting_appointments", true)
      .eq("availability_status", "available").maybeSingle();
    if (doctorError) throw doctorError;
    if (!doctor) return respond({ error: "This doctor is no longer accepting appointments. Please refresh and choose another doctor." }, 409);

    const { data: requestRow, error: insertError } = await db.from("appointment_requests").insert({
      full_name: fullName,
      phone,
      email: email || null,
      doctor_record_id: doctorId,
      service,
      preferred_date: date,
      preferred_time: time,
      message: message || null,
      status: "pending",
    }).select("id").single();

    if (insertError) {
      console.error("Appointment request insert rejected:", insertError.message);
      return respond({ error: insertError.message.includes("capacity") || insertError.message.includes("overlap")
        ? "That time slot has just been booked. Please choose another available time."
        : "Unable to submit the request. Please refresh availability and try again." }, 409);
    }

    // Optional email alerts. In-app notifications are created by the database trigger.
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("NOTIFICATION_FROM_EMAIL");
    const clinicEmail = Deno.env.get("CLINIC_NOTIFICATION_EMAIL");
    if (resendKey && from) {
      const html = `<h2>New appointment request</h2><p><b>Patient:</b> ${escapeHtml(fullName)}</p><p><b>Phone:</b> ${escapeHtml(phone)}</p><p><b>Email:</b> ${escapeHtml(email || "Not provided")}</p><p><b>Doctor:</b> ${escapeHtml(doctor.full_name)}</p><p><b>Service:</b> ${escapeHtml(service)}</p><p><b>Preferred date:</b> ${escapeHtml(date)}</p><p><b>Preferred time:</b> ${escapeHtml(time)}</p><p><b>Message:</b> ${escapeHtml(message || "—")}</p><p>Review this request in the clinic dashboard.</p>`;
      if (clinicEmail) {
        try { await sendEmail(resendKey, from, clinicEmail, "New Kinetics appointment request", html); }
        catch (emailError) { console.error("Clinic notification email failed:", emailError); }
      }
      if (email) {
        const patientHtml = `<h2>We received your appointment request</h2><p>Hello ${escapeHtml(fullName)},</p><p>Thank you for contacting Kinetics Physiotherapy. We have received your request for ${escapeHtml(date)} at ${escapeHtml(time)} with ${escapeHtml(doctor.full_name)}.</p><p>This is a request only, not a confirmed appointment. Our clinic team will contact you to confirm the appointment.</p><p>— Kinetics Physiotherapy</p>`;
        try { await sendEmail(resendKey, from, email, "We received your Kinetics appointment request", patientHtml); }
        catch (emailError) { console.error("Patient confirmation email failed:", emailError); }
      }
      if (doctor.doctor_profile_id) {
        const { data: doctorAuth } = await db.auth.admin.getUserById(doctor.doctor_profile_id);
        const doctorEmail = doctorAuth.user?.email;
        if (doctorEmail && doctorEmail !== clinicEmail) {
          try { await sendEmail(resendKey, from, doctorEmail, "Appointment request assigned to you", html); }
          catch (emailError) { console.error("Doctor notification email failed:", emailError); }
        }
      }
    }

    return respond({ success: true, request_id: requestRow.id, message: "Appointment request received. The clinic will contact you to confirm it." });
  } catch (error) {
    console.error("Appointment submission error:", error);
    return respond({ error: "An unexpected error occurred while submitting your request." }, 500);
  }
});
