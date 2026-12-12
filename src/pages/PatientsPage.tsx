
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Patient = {
  id: string;
  auth_user_id: string | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  gender: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  address: string | null;
  created_at: string;
};

type PatientForm = {
  full_name: string;
  phone: string;
  email: string;
  date_of_birth: string;
  gender: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  address: string;
};

const emptyForm: PatientForm = {
  full_name: "",
  phone: "",
  email: "",
  date_of_birth: "",
  gender: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  address: "",
};

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingPatient, setEditingPatient] =
    useState<Patient | null>(null);

  const [form, setForm] = useState<PatientForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadPatients = async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("patients")
      .select(
        "id, auth_user_id, full_name, phone, email, date_of_birth, gender, emergency_contact_name, emergency_contact_phone, address, created_at"
      )
      .is("archived_at", null)
      .order("created_at", { ascending: false });

    if (error) {
      setError("Unable to load patients. " + error.message);
    } else {
      setPatients(data ?? []);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const openAddForm = () => {
    setEditingPatient(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openEditForm = (patient: Patient) => {
    setEditingPatient(patient);

    setForm({
      full_name: patient.full_name,
      phone: patient.phone ?? "",
      email: patient.email ?? "",
      date_of_birth: patient.date_of_birth ?? "",
      gender: patient.gender ?? "",
      emergency_contact_name:
        patient.emergency_contact_name ?? "",
      emergency_contact_phone:
        patient.emergency_contact_phone ?? "",
      address: patient.address ?? "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingPatient(null);
    setForm(emptyForm);
    setError("");
  };

  const handleSavePatient = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const patientData = {
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender.trim() || null,
        emergency_contact_name:
          form.emergency_contact_name.trim() || null,
        emergency_contact_phone:
          form.emergency_contact_phone.trim() || null,
        address: form.address.trim() || null,
      };

      if (editingPatient) {
        const { error } = await supabase
          .from("patients")
          .update({
            ...patientData,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingPatient.id);

        if (error) throw error;

        setSuccess("Patient details updated successfully.");
      } else {
        const { error } = await supabase
          .from("patients")
          .insert({
            ...patientData,
            created_by: userData.user.id,
          });

        if (error) throw error;

        setSuccess("Patient registered successfully.");
      }

      closeForm();
      await loadPatients();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const invitePatient = async (patient: Patient) => {
    if (!patient.email) {
      setError("Add an email address to this patient before sending an invitation.");
      return;
    }
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("invite-patient-account", {
        body: { patient_id: patient.id },
      });
      if (error) {
        let message = error.message;
        try {
          const detail = await error.context?.json();
          if (detail?.error) message = detail.error;
        } catch { /* retain original error */ }
        throw new Error(message);
      }
      if (!data?.success) throw new Error(data?.error || "Unable to invite patient.");
      setSuccess(data.message || "Patient invitation sent.");
      await loadPatients();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to invite patient.");
    } finally {
      setSaving(false);
    }
  };

  const filteredPatients = patients.filter((patient) => {
    const searchText = search.toLowerCase();

    return (
      patient.full_name.toLowerCase().includes(searchText) ||
      (patient.phone ?? "").includes(searchText) ||
      (patient.email ?? "").toLowerCase().includes(searchText)
    );
  });

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px",
    border: "1px solid #ddd",
    borderRadius: "7px",
    boxSizing: "border-box",
    marginTop: "6px",
  };

  const fieldStyle: React.CSSProperties = {
    marginBottom: "16px",
  };

  return (
    <div>
      <h1>Patient Management</h1>
      <p>View and manage registered clinic patients.</p>

      {success && (
        <p style={{ color: "green" }} role="status">
          {success}
        </p>
      )}

      <div className="dashboard-stats">
        <div className="stat-card">
          <h3>Total Patients</h3>
          <p>{patients.length}</p>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          margin: "24px 0",
        }}
      >
        <input
          type="text"
          placeholder="Search by name, phone or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            width: "100%",
            maxWidth: "450px",
            padding: "12px",
            border: "1px solid #ddd",
            borderRadius: "8px",
          }}
        />

        <button
          type="button"
          onClick={openAddForm}
          style={{
            padding: "12px 18px",
            background: "#176b57",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
          }}
        >
          + Register Patient
        </button>
      </div>

      {error && (
        <p style={{ color: "red" }} role="alert">
          {error}
        </p>
      )}

      {showForm && (
        <div
          style={{
            padding: "24px",
            marginBottom: "24px",
            border: "1px solid #ddd",
            borderRadius: "10px",
            background: "#fff",
          }}
        >
          <h2>
            {editingPatient ? "Edit Patient Details" : "Register New Patient"}
          </h2>

          <form onSubmit={handleSavePatient}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px",
              }}
            >
              <div style={fieldStyle}>
                <label>Full Name *</label>
                <input
                  style={inputStyle}
                  type="text"
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                  required
                />
              </div>

              <div style={fieldStyle}>
                <label>Phone Number</label>
                <input
                  style={inputStyle}
                  type="tel"
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value })
                  }
                />
              </div>

              <div style={fieldStyle}>
                <label>Email Address</label>
                <input
                  style={inputStyle}
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                />
              </div>

              <div style={fieldStyle}>
                <label>Date of Birth</label>
                <input
                  style={inputStyle}
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) =>
                    setForm({ ...form, date_of_birth: e.target.value })
                  }
                />
              </div>

              <div style={fieldStyle}>
                <label>Gender</label>
                <input
                  style={inputStyle}
                  type="text"
                  placeholder="Enter gender"
                  value={form.gender}
                  onChange={(e) =>
                    setForm({ ...form, gender: e.target.value })
                  }
                />
              </div>

              <div style={fieldStyle}>
                <label>Emergency Contact Name</label>
                <input
                  style={inputStyle}
                  type="text"
                  value={form.emergency_contact_name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      emergency_contact_name: e.target.value,
                    })
                  }
                />
              </div>

              <div style={fieldStyle}>
                <label>Emergency Contact Phone</label>
                <input
                  style={inputStyle}
                  type="tel"
                  value={form.emergency_contact_phone}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      emergency_contact_phone: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div style={fieldStyle}>
              <label>Residential Address</label>
              <textarea
                style={{
                  ...inputStyle,
                  minHeight: "85px",
                  resize: "vertical",
                }}
                value={form.address}
                onChange={(e) =>
                  setForm({ ...form, address: e.target.value })
                }
              />
            </div>

            <div style={{ display: "flex", gap: "12px" }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  padding: "12px 20px",
                  background: "#176b57",
                  color: "white",
                  border: "none",
                  borderRadius: "7px",
                  cursor: saving ? "not-allowed" : "pointer",
                }}
              >
                {saving
                  ? "Saving..."
                  : editingPatient
                    ? "Update Patient"
                    : "Register Patient"}
              </button>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                style={{
                  padding: "12px 20px",
                  border: "1px solid #ccc",
                  borderRadius: "7px",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <p>Loading patients...</p>
      ) : filteredPatients.length === 0 ? (
        <p>No patients found.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              minWidth: "700px",
            }}
          >
            <thead>
              <tr>
                <th>Patient Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Gender</th>
                <th>Date of Birth</th>
                <th>Portal Access</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredPatients.map((patient) => (
                <tr key={patient.id}>
                  <td>{patient.full_name}</td>
                  <td>{patient.phone || "—"}</td>
                  <td>{patient.email || "—"}</td>
                  <td>{patient.gender || "—"}</td>
                  <td>{patient.date_of_birth || "—"}</td>
                  <td>
                    {patient.auth_user_id ? (
                      <span style={{ color: "#15803d", fontWeight: 600 }}>Active</span>
                    ) : patient.email ? (
                      <button type="button" disabled={saving} onClick={() => void invitePatient(patient)} style={{ border: "1px solid #176b57", color: "#176b57", background: "#fff", borderRadius: "6px", padding: "7px 9px", cursor: "pointer", whiteSpace: "nowrap" }}>
                        Invite patient
                      </button>
                    ) : <span style={{ color: "#64748b" }}>Email needed</span>}
                  </td>
                  <td>
  <div
    style={{
      display: "flex",
      gap: "8px",
      alignItems: "center",
    }}
  >
    <Link
      to={`/dashboard/patients/${patient.id}`}
      style={{
        padding: "7px 12px",
        background: "#176b57",
        color: "#ffffff",
        borderRadius: "6px",
        textDecoration: "none",
        fontSize: "13px",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      View Details
    </Link>

    <button
      type="button"
      onClick={() => openEditForm(patient)}
      style={{
        padding: "7px 12px",
        border: "1px solid #ccc",
        borderRadius: "6px",
        background: "#ffffff",
        cursor: "pointer",
      }}
    >
      Edit
    </button>
  </div>
</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
