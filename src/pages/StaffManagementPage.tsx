
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Users,
  UserPlus,
  RefreshCw,
  Search,
  X,
  Stethoscope,
  UserRound,
  CheckCircle,
} from "lucide-react";
import { supabase } from "../lib/supabase";

type StaffMember = {
  id: string;
  full_name: string;
  phone: string | null;
  role: "doctor" | "clinic_staff";
};

type StaffRole = "doctor" | "clinic_staff";

export default function StaffManagementPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("doctor");

  async function loadStaff() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, phone, role")
      .in("role", ["doctor", "clinic_staff"])
      .order("full_name");

    if (error) {
      setError(error.message);
    } else {
      setStaff((data || []) as StaffMember[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadStaff();
  }, []);

  function resetForm() {
    setFullName("");
    setEmail("");
    setPhone("");
    setRole("doctor");
    setShowForm(false);
  }

  async function handleCreateStaff(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "create-staff-account",
        {
          body: {
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            role,
          },
        }
      );

      if (error) {
        let message = error.message;

        try {
          const details = await error.context?.json();
          if (details?.error) message = details.error;
        } catch {
          // Keep the original error message.
        }

        throw new Error(message);
      }

      if (!data?.success) {
        throw new Error(data?.error || "Unable to create staff account.");
      }

      setSuccess(
        `Invitation sent successfully to ${email.trim().toLowerCase()}.`
      );

      resetForm();
      await loadStaff();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const filteredStaff = useMemo(() => {
    return staff.filter((member) => {
      const matchesSearch =
        member.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (member.phone || "").includes(search);

      const matchesRole =
        roleFilter === "all" || member.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [staff, search, roleFilter]);

  const doctorCount = staff.filter(
    (member) => member.role === "doctor"
  ).length;

  const staffCount = staff.filter(
    (member) => member.role === "clinic_staff"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Staff Management
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage doctors and clinic staff.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => void loadStaff()}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={() => {
              setError("");
              setSuccess("");
              setShowForm(true);
            }}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <UserPlus size={16} />
            Add Staff
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle size={18} />
          {success}
        </div>
      )}

      {showForm && (
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Add New Staff</h2>
              <p className="text-sm text-gray-500">
                An invitation email will be sent to the staff member.
              </p>
            </div>

            <button
              onClick={resetForm}
              type="button"
              className="rounded-lg p-2 hover:bg-gray-100"
              aria-label="Close form"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleCreateStaff} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">
                  Full Name *
                </label>
                <input
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Email Address *
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@example.com"
                  className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Phone Number
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">
                  Staff Role *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                  className="w-full rounded-lg border border-gray-300 bg-white p-3 outline-none focus:border-blue-500"
                >
                  <option value="doctor">Doctor</option>
                  <option value="clinic_staff">Clinic Staff</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Sending Invitation..." : "Create & Invite"}
              </button>

              <button
                type="button"
                onClick={resetForm}
                disabled={submitting}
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
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Team Members</p>
            <Users className="text-blue-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold">{staff.length}</p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Doctors</p>
            <Stethoscope className="text-green-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold">{doctorCount}</p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Clinic Staff</p>
            <UserRound className="text-purple-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold">{staffCount}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <h2 className="font-semibold">Clinic Team</h2>

          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff..."
                className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm sm:w-52"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Roles</option>
              <option value="doctor">Doctors</option>
              <option value="clinic_staff">Clinic Staff</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">
            Loading staff members...
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            {staff.length === 0
              ? "No staff accounts found. Add your first staff member."
              : "No staff members match your search."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-5 py-3 font-medium">Staff Member</th>
                  <th className="px-5 py-3 font-medium">Phone</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {filteredStaff.map((member) => (
                  <tr key={member.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-900">
                      {member.full_name}
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      {member.phone || "—"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                          member.role === "doctor"
                            ? "bg-green-100 text-green-700"
                            : "bg-purple-100 text-purple-700"
                        }`}
                      >
                        {member.role === "doctor" ? "Doctor" : "Clinic Staff"}
                      </span>
                    </td>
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
