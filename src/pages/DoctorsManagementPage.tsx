
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./DoctorsManagementPage.css";

type AvailabilityStatus =
  | "available"
  | "unavailable"
  | "on_leave"
  | "fully_booked";

type Doctor = {
  id: string;
  full_name: string;
  designation: string | null;
  qualifications: string | null;
  specializations: string | null;
  experience_years: number | null;
  biography: string | null;
  photo_url: string | null;
  is_active: boolean;
  accepting_appointments: boolean;
  availability_status: AvailabilityStatus;
  display_order: number;
  doctor_profile_id: string | null;
};

type DoctorAccount = { id: string; full_name: string };

type DoctorForm = {
  full_name: string;
  designation: string;
  qualifications: string;
  specializations: string;
  experience_years: string;
  biography: string;
  photo_url: string;
  is_active: boolean;
  accepting_appointments: boolean;
  availability_status: AvailabilityStatus;
  display_order: string;
  doctor_profile_id: string;
};

const emptyForm: DoctorForm = {
  full_name: "",
  designation: "Physiotherapist",
  qualifications: "",
  specializations: "",
  experience_years: "0",
  biography: "",
  photo_url: "",
  is_active: true,
  accepting_appointments: true,
  availability_status: "available",
  display_order: "0",
  doctor_profile_id: "",
};

export default function DoctorsManagementPage() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorAccounts, setDoctorAccounts] = useState<DoctorAccount[]>([]);
  const [form, setForm] = useState<DoctorForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void loadDoctors();
  }, []);

  async function loadDoctors() {
    setLoading(true);
    setError("");

    const [{ data, error }, { data: accounts, error: accountsError }] = await Promise.all([
      supabase.from("doctors").select("*").order("display_order", { ascending: true }).order("full_name", { ascending: true }),
      supabase.from("profiles").select("id, full_name").eq("role", "doctor").order("full_name"),
    ]);

    if (error) {
      setError(error.message);
      setDoctors([]);
    } else {
      setDoctors((data ?? []) as Doctor[]);
    }
    if (accountsError) {
      console.error("Unable to load doctor login accounts:", accountsError);
      setDoctorAccounts([]);
    } else {
      setDoctorAccounts((accounts ?? []) as DoctorAccount[]);
    }

    setLoading(false);
  }

  function updateForm<K extends keyof DoctorForm>(
    key: K,
    value: DoctorForm[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function startEditing(doctor: Doctor) {
    setEditingId(doctor.id);
    setForm({
      full_name: doctor.full_name ?? "",
      designation: doctor.designation ?? "",
      qualifications: doctor.qualifications ?? "",
      specializations: doctor.specializations ?? "",
      experience_years: String(doctor.experience_years ?? 0),
      biography: doctor.biography ?? "",
      photo_url: doctor.photo_url ?? "",
      is_active: doctor.is_active,
      accepting_appointments: doctor.accepting_appointments,
      availability_status: doctor.availability_status,
      display_order: String(doctor.display_order ?? 0),
      doctor_profile_id: doctor.doctor_profile_id ?? "",
    });

    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEditing() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setMessage("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const experience = Number(form.experience_years);
    const displayOrder = Number(form.display_order);

    if (
      !form.full_name.trim() ||
      !Number.isInteger(experience) ||
      experience < 0 ||
      !Number.isInteger(displayOrder) ||
      displayOrder < 0
    ) {
      setError("Enter a name and valid non-negative whole numbers for experience and display order.");
      setSaving(false);
      return;
    }

    const doctorData = {
      full_name: form.full_name.trim(),
      designation: form.designation.trim() || null,
      qualifications: form.qualifications.trim() || null,
      specializations: form.specializations.trim() || null,
      experience_years: experience,
      biography: form.biography.trim() || null,
      photo_url: form.photo_url.trim() || null,
      is_active: form.is_active,
      accepting_appointments: form.accepting_appointments,
      availability_status: form.availability_status,
      display_order: displayOrder,
      doctor_profile_id: form.doctor_profile_id || null,
    };

    const result = editingId
      ? await supabase
          .from("doctors")
          .update(doctorData)
          .eq("id", editingId)
      : await supabase.from("doctors").insert(doctorData);

    if (result.error) {
      setError(result.error.message);
    } else {
      setMessage(
        editingId
          ? "Doctor profile updated successfully."
          : "Doctor profile added successfully."
      );
      setEditingId(null);
      setForm(emptyForm);
      await loadDoctors();
    }

    setSaving(false);
  }

  async function toggleActive(doctor: Doctor) {
    const action = doctor.is_active ? "deactivate" : "activate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${doctor.full_name}'s profile?`
      )
    ) {
      return;
    }

    const { error } = await supabase
      .from("doctors")
      .update({ is_active: !doctor.is_active })
      .eq("id", doctor.id);

    if (error) {
      setError(error.message);
    } else {
      setMessage(
        `${doctor.full_name}'s profile has been ${action}d.`
      );
      await loadDoctors();
    }
  }

  async function updateAvailability(
    doctor: Doctor,
    status: AvailabilityStatus
  ) {
    const { error } = await supabase
      .from("doctors")
      .update({ availability_status: status })
      .eq("id", doctor.id);

    if (error) {
      setError(error.message);
    } else {
      await loadDoctors();
    }
  }

  async function toggleAppointments(doctor: Doctor) {
    const { error } = await supabase
      .from("doctors")
      .update({
        accepting_appointments: !doctor.accepting_appointments,
      })
      .eq("id", doctor.id);

    if (error) {
      setError(error.message);
    } else {
      await loadDoctors();
    }
  }

  const activeCount = doctors.filter((doctor) => doctor.is_active).length;
  const acceptingCount = doctors.filter(
    (doctor) => doctor.is_active && doctor.accepting_appointments
  ).length;

  return (
    <div className="doctors-management">
      <div className="doctors-page-heading">
        <div>
          <span className="doctors-eyebrow">WEBSITE MANAGEMENT</span>
          <h1>Doctors</h1>
          <p>Manage doctor profiles, website visibility and appointment availability.</p>
        </div>
        <button
          type="button"
          className="doctor-refresh-button"
          onClick={() => void loadDoctors()}
        >
          Refresh
        </button>
      </div>

      <div className="doctor-summary-grid">
        <div className="doctor-summary-card">
          <span>Total Doctors</span>
          <strong>{doctors.length}</strong>
        </div>
        <div className="doctor-summary-card">
          <span>Active Profiles</span>
          <strong>{activeCount}</strong>
        </div>
        <div className="doctor-summary-card">
          <span>Accepting Appointments</span>
          <strong>{acceptingCount}</strong>
        </div>
      </div>

      {error && <div className="doctor-alert doctor-alert-error">{error}</div>}
      {message && <div className="doctor-alert doctor-alert-success">{message}</div>}

      <section className="doctor-form-card">
        <div className="doctor-section-heading">
          <div>
            <h2>{editingId ? "Edit Doctor Profile" : "Add Doctor"}</h2>
            <p>
              {editingId
                ? "Update the doctor's website and appointment details."
                : "Create a profile for a doctor at Kinetics Physiotherapy."}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="doctor-form-grid">
            <label>
              Full Name *
              <input
                value={form.full_name}
                onChange={(e) => updateForm("full_name", e.target.value)}
                placeholder="e.g. Dr. Ravi"
                required
              />
            </label>

            <label>
              Designation
              <input
                value={form.designation}
                onChange={(e) => updateForm("designation", e.target.value)}
                placeholder="e.g. Senior Physiotherapist"
              />
            </label>

            <label>
              Qualifications
              <input
                value={form.qualifications}
                onChange={(e) => updateForm("qualifications", e.target.value)}
                placeholder="e.g. BPT, MPT"
              />
            </label>

            <label>
              Specialisations
              <input
                value={form.specializations}
                onChange={(e) => updateForm("specializations", e.target.value)}
                placeholder="e.g. Sports rehabilitation, Orthopaedics"
              />
            </label>

            <label>
              Years of Experience
              <input
                type="number"
                min="0"
                step="1"
                value={form.experience_years}
                onChange={(e) => updateForm("experience_years", e.target.value)}
              />
            </label>

            <label>
              Display Order
              <input
                type="number"
                min="0"
                step="1"
                value={form.display_order}
                onChange={(e) => updateForm("display_order", e.target.value)}
              />
            </label>

            <label>
              Linked Doctor Login (optional)
              <select
                value={form.doctor_profile_id}
                onChange={(e) => updateForm("doctor_profile_id", e.target.value)}
              >
                <option value="">No linked login account</option>
                {doctorAccounts.map((account) => (
                  <option key={account.id} value={account.id}>{account.full_name}</option>
                ))}
              </select>
              <small>Link the doctor's staff login to this public profile for assigned email alerts and appointment history.</small>
            </label>

            <label className="doctor-full-width">
              Profile Photo URL
              <input
                type="url"
                value={form.photo_url}
                onChange={(e) => updateForm("photo_url", e.target.value)}
                placeholder="https://..."
              />
              <small>Photo upload will be connected through Supabase Storage in the next step.</small>
            </label>

            <label className="doctor-full-width">
              Biography
              <textarea
                rows={4}
                value={form.biography}
                onChange={(e) => updateForm("biography", e.target.value)}
                placeholder="Write a short professional biography..."
              />
            </label>

            <label>
              Availability Status
              <select
                value={form.availability_status}
                onChange={(e) =>
                  updateForm(
                    "availability_status",
                    e.target.value as AvailabilityStatus
                  )
                }
              >
                <option value="available">Available</option>
                <option value="unavailable">Unavailable</option>
                <option value="on_leave">On Leave</option>
                <option value="fully_booked">Fully Booked</option>
              </select>
            </label>

            <div className="doctor-checkbox-group">
              <label>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => updateForm("is_active", e.target.checked)}
                />
                Show profile on website
              </label>

              <label>
                <input
                  type="checkbox"
                  checked={form.accepting_appointments}
                  onChange={(e) =>
                    updateForm("accepting_appointments", e.target.checked)
                  }
                />
                Accept appointment requests
              </label>
            </div>
          </div>

          <div className="doctor-form-actions">
            <button type="submit" disabled={saving}>
              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Add Doctor"}
            </button>

            {editingId && (
              <button
                type="button"
                className="doctor-cancel-button"
                onClick={cancelEditing}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="doctor-list-section">
        <div className="doctor-section-heading">
          <div>
            <h2>Doctor Profiles</h2>
            <p>Control which doctors appear on the website and accept bookings.</p>
          </div>
        </div>

        {loading ? (
          <p className="doctor-empty-state">Loading doctors...</p>
        ) : doctors.length === 0 ? (
          <p className="doctor-empty-state">No doctor profiles found.</p>
        ) : (
          <div className="doctor-table-wrapper">
            <table className="doctor-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Experience</th>
                  <th>Website Profile</th>
                  <th>Appointments</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((doctor) => (
                  <tr key={doctor.id}>
                    <td>
                      <div className="doctor-table-person">
                        {doctor.photo_url ? (
                          <img src={doctor.photo_url} alt={doctor.full_name} />
                        ) : (
                          <div className="doctor-avatar">
                            {doctor.full_name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <strong>{doctor.full_name}</strong>
                          <span>{doctor.designation || "Physiotherapist"}</span>
                        </div>
                      </div>
                    </td>
                    <td>{doctor.experience_years ?? 0} years</td>
                    <td>
                      <span
                        className={`doctor-status ${
                          doctor.is_active ? "status-active" : "status-inactive"
                        }`}
                      >
                        {doctor.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`doctor-inline-toggle ${
                          doctor.accepting_appointments ? "toggle-on" : "toggle-off"
                        }`}
                        onClick={() => void toggleAppointments(doctor)}
                      >
                        {doctor.accepting_appointments ? "Accepting" : "Paused"}
                      </button>
                    </td>
                    <td>
                      <select
                        className="doctor-availability-select"
                        value={doctor.availability_status}
                        onChange={(e) =>
                          void updateAvailability(
                            doctor,
                            e.target.value as AvailabilityStatus
                          )
                        }
                      >
                        <option value="available">Available</option>
                        <option value="unavailable">Unavailable</option>
                        <option value="on_leave">On Leave</option>
                        <option value="fully_booked">Fully Booked</option>
                      </select>
                    </td>
                    <td>
                      <div className="doctor-row-actions">
                        <button
                          type="button"
                          onClick={() => startEditing(doctor)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={doctor.is_active ? "deactivate-action" : "activate-action"}
                          onClick={() => void toggleActive(doctor)}
                        >
                          {doctor.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
