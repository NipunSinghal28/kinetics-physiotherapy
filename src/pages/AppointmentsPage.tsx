
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  CalendarDays,
  Clock,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { APPOINTMENT_SLOTS, getSlotEndTime, formatSlotTime } from "../config/appointments";

type Role = "clinic_admin" | "doctor" | "clinic_staff" | "patient";
type Status = "scheduled" | "confirmed" | "completed" | "cancelled";

type Patient = {
  id: string;
  full_name: string;
  phone: string | null;
};

type Doctor = {
  id: string;
  full_name: string;
  availability_status: string;
  accepting_appointments: boolean;
  doctor_profile_id?: string | null;
};

type Appointment = {
  id: string;
  patient_id: string;
  doctor_id: string | null;
  doctor_record_id: string | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  appointment_type: string | null;
  reason_for_visit: string | null;
  status: string;
  notes: string | null;
  patientName: string;
  doctorName: string;
};

const statusOptions: Status[] = [
  "scheduled",
  "confirmed",
  "completed",
  "cancelled",
];

const statusStyle: Record<string, string> = {
  scheduled: "bg-blue-100 text-blue-700",
  confirmed: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
  cancelled: "bg-red-100 text-red-700",
};

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

export default function AppointmentsPage() {
  const [role, setRole] = useState<Role | null>(null);
  const [userId, setUserId] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");

  const [patientId, setPatientId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState(today());
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [staffSlots, setStaffSlots] = useState<{ time: string; available: boolean; reason?: string }[]>([]);
  const [staffSlotsLoading, setStaffSlotsLoading] = useState(false);
  const [appointmentType, setAppointmentType] = useState("Consultation");
  const [reason, setReason] = useState("");

  const isClinicTeam = role !== null && role !== "patient";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const user = sessionData.session?.user;
      if (!user) throw new Error("Your session has expired. Please log in.");

      setUserId(user.id);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        throw new Error("Unable to load your account role.");
      }

      const currentRole = profile.role as Role;
      setRole(currentRole);

      let patientRows: Patient[] = [];
      let doctorRows: Doctor[] = [];

      if (currentRole === "patient") {
        const { data: patient, error: patientError } = await supabase
          .from("patients")
          .select("id, full_name, phone")
          .eq("auth_user_id", user.id)
          .single();

        if (patientError || !patient) {
          throw new Error("Your patient profile could not be found.");
        }

        patientRows = [patient as Patient];
      } else {
        const [patientsResult, doctorsResult] = await Promise.all([
          supabase
            .from("patients")
            .select("id, full_name, phone")
            .is("archived_at", null)
            .order("full_name"),

          supabase
            .from("doctors")
            .select(
              "id, full_name, availability_status, accepting_appointments, doctor_profile_id"
            )
            .eq("is_active", true)
            .eq("accepting_appointments", true)
            .eq("availability_status", "available")
            .order("display_order"),
        ]);

        if (patientsResult.error) throw patientsResult.error;
        if (doctorsResult.error) throw doctorsResult.error;

        patientRows = (patientsResult.data || []) as Patient[];
        doctorRows = (doctorsResult.data || []) as Doctor[];
      }

      setPatients(patientRows);
      setDoctors(doctorRows);

      let appointmentQuery = supabase
        .from("appointments")
        .select(
          "id, patient_id, doctor_id, doctor_record_id, appointment_date, start_time, end_time, appointment_type, reason_for_visit, status, notes"
        )
        .order("appointment_date", { ascending: false })
        .order("start_time", { ascending: false });

      if (currentRole === "patient") {
        appointmentQuery = appointmentQuery.eq(
          "patient_id",
          patientRows[0].id
        );
      }

      const { data: appointmentRows, error: appointmentError } =
        await appointmentQuery;

      if (appointmentError) throw appointmentError;

      const patientIds = [
        ...new Set((appointmentRows || []).map((a) => a.patient_id)),
      ];

      const doctorRecordIds = [
        ...new Set(
          (appointmentRows || [])
            .map((a) => a.doctor_record_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      const legacyDoctorIds = [
        ...new Set(
          (appointmentRows || [])
            .map((a) => a.doctor_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      const [patientNamesResult, doctorRecordsResult, legacyDoctorsResult] =
        await Promise.all([
          patientIds.length
            ? supabase
                .from("patients")
                .select("id, full_name")
                .in("id", patientIds)
            : Promise.resolve({ data: [], error: null }),

          doctorRecordIds.length
            ? supabase
                .from("doctors")
                .select("id, full_name")
                .in("id", doctorRecordIds)
            : Promise.resolve({ data: [], error: null }),

          legacyDoctorIds.length
            ? supabase
                .from("profiles")
                .select("id, full_name")
                .in("id", legacyDoctorIds)
            : Promise.resolve({ data: [], error: null }),
        ]);

      if (patientNamesResult.error) throw patientNamesResult.error;
      if (doctorRecordsResult.error) throw doctorRecordsResult.error;
      if (legacyDoctorsResult.error) throw legacyDoctorsResult.error;

      const patientNames = new Map(
        (patientNamesResult.data || []).map((p) => [p.id, p.full_name])
      );

      const doctorNames = new Map(
        (doctorRecordsResult.data || []).map((d) => [d.id, d.full_name])
      );

      const legacyDoctorNames = new Map(
        (legacyDoctorsResult.data || []).map((d) => [d.id, d.full_name])
      );

      setAppointments(
        (appointmentRows || []).map((appointment) => ({
          ...appointment,
          patientName: patientNames.get(appointment.patient_id) || "Patient",
          doctorName: appointment.doctor_record_id
            ? doctorNames.get(appointment.doctor_record_id) || "Doctor"
            : appointment.doctor_id
              ? legacyDoctorNames.get(appointment.doctor_id) || "Doctor"
              : "Not assigned",
        })) as Appointment[]
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load appointments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setStaffSlots([]);
    if (!doctorId || !appointmentDate) return;
    let cancelled = false;
    const loadSlots = async () => {
      setStaffSlotsLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke("get-appointment-availability", {
          body: { doctor_record_id: doctorId, preferred_date: appointmentDate },
        });
        if (error) throw error;
        if (!data?.success || !Array.isArray(data.slots)) throw new Error(data?.error || "Availability unavailable.");
        if (!cancelled) setStaffSlots(data.slots);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to check availability.");
      } finally {
        if (!cancelled) setStaffSlotsLoading(false);
      }
    };
    void loadSlots();
    return () => { cancelled = true; };
  }, [doctorId, appointmentDate]);

  async function handleCreateAppointment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!patientId || !doctorId) {
      setError("Please select both a patient and a doctor.");
      return;
    }

    if (!staffSlots.some((slot) => slot.time === startTime && slot.available)) {
      setError("Please select an available appointment slot.");
      return;
    }

    if (appointmentDate < today()) {
      setError("Please select today or a future date.");
      return;
    }

    setSaving(true);

    try {
      // Recheck the doctor's current status in the database.
      const { data: selectedDoctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id, doctor_profile_id")
        .eq("id", doctorId)
        .eq("is_active", true)
        .eq("accepting_appointments", true)
        .eq("availability_status", "available")
        .maybeSingle();

      if (doctorError) throw doctorError;

      if (!selectedDoctor) {
        throw new Error(
          "This doctor is no longer available. Refresh and select another doctor."
        );
      }

      // Check for overlapping appointments.
      const { data: conflict, error: conflictError } = await supabase
        .from("appointments")
        .select("id")
        .eq("doctor_record_id", doctorId)
        .eq("appointment_date", appointmentDate)
        .neq("status", "cancelled")
        .lt("start_time", endTime)
        .gt("end_time", startTime);

      if (conflictError) throw conflictError;

      if (conflict && conflict.length > 0) {
        throw new Error(
          "This doctor already has an overlapping appointment."
        );
      }

      const { error: insertError } = await supabase
        .from("appointments")
        .insert({
          patient_id: patientId,
          doctor_record_id: doctorId,
          doctor_id: selectedDoctor.doctor_profile_id || null,
          appointment_date: appointmentDate,
          start_time: startTime,
          end_time: endTime,
          appointment_type: appointmentType,
          reason_for_visit: reason.trim() || null,
          status: "scheduled",
          created_by: userId,
        });

      if (insertError) throw insertError;

      setSuccess("Appointment created successfully.");
      setShowForm(false);
      setPatientId("");
      setDoctorId("");
      setAppointmentDate(today());
      setStartTime("");
      setEndTime("");
      setAppointmentType("Consultation");
      setReason("");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create appointment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: Status) {
    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("appointments")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      setError(error.message);
      return;
    }

    setAppointments((current) =>
      current.map((appointment) =>
        appointment.id === id ? { ...appointment, status } : appointment
      )
    );

    setSuccess("Appointment status updated.");
  }

  const filteredAppointments = appointments.filter((appointment) => {
    const query = search.toLowerCase();

    const matchesSearch =
      appointment.patientName.toLowerCase().includes(query) ||
      appointment.doctorName.toLowerCase().includes(query) ||
      (appointment.reason_for_visit || "").toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === "all" || appointment.status === statusFilter;

    const matchesDate =
      dateFilter === "all" ||
      (dateFilter === "upcoming" &&
        appointment.appointment_date >= today() &&
        !["completed", "cancelled"].includes(appointment.status)) ||
      (dateFilter === "past" && appointment.appointment_date < today());

    return matchesSearch && matchesStatus && matchesDate;
  });

  const upcomingCount = appointments.filter(
    (a) =>
      a.appointment_date >= today() &&
      !["completed", "cancelled"].includes(a.status)
  ).length;

  const completedCount = appointments.filter(
    (a) => a.status === "completed"
  ).length;

  function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatTime(time: string) {
    return new Date(`2000-01-01T${time}`).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Appointments</h1>
          <p className="mt-1 text-sm text-gray-500">
            Schedule and manage clinic appointments.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void loadData()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          {isClinicTeam && (
            <button
              onClick={() => {
                setError("");
                setSuccess("");
                setShowForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus size={17} />
              New Appointment
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {showForm && isClinicTeam && (
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Create Appointment</h2>
              <p className="text-sm text-gray-500">
                Select a patient, doctor and appointment time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-2 hover:bg-gray-100"
              aria-label="Close form"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleCreateAppointment} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">
                  Patient *
                </label>
                <select
                  required
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                >
                  <option value="">Select patient</option>
                  {patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.full_name}
                      {patient.phone ? ` — ${patient.phone}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Doctor *
                </label>
                <select
                  required
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                >
                  <option value="">Select doctor</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.full_name}
                    </option>
                  ))}
                </select>

                {doctors.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    No doctors are currently available for appointments.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Appointment Date *
                </label>
                <input
                  required
                  type="date"
                  min={today()}
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full rounded-lg border p-3"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Appointment Type
                </label>
                <select
                  value={appointmentType}
                  onChange={(e) => setAppointmentType(e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                >
                  <option>Consultation</option>
                  <option>Follow-up</option>
                  <option>Physiotherapy Session</option>
                  <option>Assessment</option>
                  <option>Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">Available Start Time *</label>
                <select
                  required
                  value={startTime}
                  disabled={!doctorId || staffSlotsLoading}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setEndTime(getSlotEndTime(e.target.value));
                  }}
                  className="w-full rounded-lg border bg-white p-3"
                >
                  <option value="">Select an available slot</option>
                  {APPOINTMENT_SLOTS.map((slotTime) => {
                    const slot = staffSlots.find((item) => item.time === slotTime);
                    const available = Boolean(slot?.available);
                    return <option key={slotTime} value={slotTime} disabled={!available}>
                      {formatSlotTime(slotTime)}{available ? "" : " — Booked"}
                    </option>;
                  })}
                </select>
                {staffSlotsLoading && <small>Checking availability...</small>}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">End Time</label>
                <input readOnly value={endTime.slice(0, 5)} className="w-full rounded-lg border bg-gray-50 p-3" />
                <small>45-minute appointment</small>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium">
                  Reason for Visit
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Briefly describe the reason for the appointment"
                  className="w-full rounded-lg border p-3"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving || doctors.length === 0 || staffSlotsLoading || !staffSlots.some((slot) => slot.time === startTime && slot.available)}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create Appointment"}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border px-5 py-2.5 text-sm hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Total Appointments</p>
          <p className="mt-2 text-3xl font-bold">{appointments.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Upcoming</p>
          <p className="mt-2 text-3xl font-bold text-blue-600">
            {upcomingCount}
          </p>
        </div>
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Completed</p>
          <p className="mt-2 text-3xl font-bold text-green-600">
            {completedCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <h2 className="font-semibold">Appointment List</h2>

          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search appointments..."
                className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm sm:w-52"
              />
            </div>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Dates</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">
            Loading appointments...
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <CalendarDays className="mx-auto mb-2 text-gray-400" size={28} />
            No appointments found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Date & Time</th>
                  {isClinicTeam && (
                    <th className="px-4 py-3 font-medium">Patient</th>
                  )}
                  <th className="px-4 py-3 font-medium">Doctor</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {isClinicTeam && (
                    <th className="px-4 py-3 font-medium">Update</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredAppointments.map((appointment) => (
                  <tr key={appointment.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-4">
                      <div className="font-medium">
                        {formatDate(appointment.appointment_date)}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                        <Clock size={13} />
                        {formatTime(appointment.start_time)} –{" "}
                        {formatTime(appointment.end_time)}
                      </div>
                    </td>

                    {isClinicTeam && (
                      <td className="px-4 py-4 font-medium">
                        {appointment.patientName}
                      </td>
                    )}

                    <td className="px-4 py-4">{appointment.doctorName}</td>
                    <td className="px-4 py-4">
                      {appointment.appointment_type || "—"}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          statusStyle[appointment.status] ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {appointment.status}
                      </span>
                    </td>

                    {isClinicTeam && (
                      <td className="px-4 py-4">
                        <select
                          value={appointment.status}
                          onChange={(e) =>
                            void updateStatus(
                              appointment.id,
                              e.target.value as Status
                            )
                          }
                          className="rounded-lg border bg-white px-2 py-1.5 text-xs"
                        >
                          {statusOptions.map((status) => (
                            <option key={status} value={status}>
                              {status.charAt(0).toUpperCase() +
                                status.slice(1)}
                            </option>
                          ))}
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
