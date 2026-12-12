import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw, Search, XCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./AppointmentRequestsPage.css";

type RequestStatus = "pending" | "contacted" | "approved" | "rejected";
type AppointmentRequest = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  doctor_record_id: string;
  service: string;
  preferred_date: string;
  preferred_time: string;
  message: string | null;
  status: RequestStatus;
  created_at: string;
  doctorName: string;
};

const statusClass: Record<RequestStatus, string> = {
  pending: "request-status pending",
  contacted: "request-status contacted",
  approved: "request-status approved",
  rejected: "request-status rejected",
};

export default function AppointmentRequestsPage() {
  const [requests, setRequests] = useState<AppointmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [{ data, error: requestError }, { data: doctors, error: doctorError }] = await Promise.all([
        supabase.from("appointment_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("doctors").select("id, full_name"),
      ]);
      if (requestError) throw requestError;
      if (doctorError) throw doctorError;
      const doctorNames = new Map((doctors ?? []).map((doctor) => [doctor.id, doctor.full_name]));
      setRequests((data ?? []).map((item) => ({
        ...item,
        doctorName: doctorNames.get(item.doctor_record_id) ?? "Doctor",
      })) as AppointmentRequest[]);

      const { data: session } = await supabase.auth.getSession();
      const userId = session.session?.user.id;
      if (userId) {
        await supabase.from("notifications").update({ read_at: new Date().toISOString() })
          .eq("user_id", userId).is("read_at", null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load appointment requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  async function reviewRequest(id: string, status: Exclude<RequestStatus, "pending">) {
    setBusyId(id);
    setError("");
    setSuccess("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("review-appointment-request", {
        body: { request_id: id, status },
      });
      if (invokeError) {
        let message = invokeError.message;
        try {
          const detail = await invokeError.context?.json();
          if (detail?.error) message = detail.error;
        } catch { /* retain invoke error */ }
        throw new Error(message);
      }
      if (!data?.success) throw new Error(data?.error || "Unable to update this request.");
      setSuccess(data.message || "Request updated.");
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this request.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => requests.filter((item) => {
    const term = search.toLowerCase();
    const matchesSearch = [item.full_name, item.phone, item.email ?? "", item.doctorName, item.service]
      .some((value) => value.toLowerCase().includes(term));
    return matchesSearch && (filter === "all" || item.status === filter);
  }), [requests, search, filter]);

  const pendingCount = requests.filter((item) => item.status === "pending").length;
  const contactedCount = requests.filter((item) => item.status === "contacted").length;

  return (
    <div className="request-page">
      <div className="request-page-heading">
        <div>
          <h1>Appointment Requests</h1>
          <p>Review public booking requests and confirm appointments.</p>
        </div>
        <button className="request-refresh" onClick={() => void loadRequests()} disabled={loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {error && <div className="request-alert error" role="alert">{error}</div>}
      {success && <div className="request-alert success" role="status">{success}</div>}

      <div className="request-stats">
        <div><span>Total requests</span><strong>{requests.length}</strong></div>
        <div><span>Awaiting review</span><strong>{pendingCount}</strong></div>
        <div><span>Contacted</span><strong>{contactedCount}</strong></div>
      </div>

      <div className="request-toolbar">
        <div className="request-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search patient, phone, doctor..." /></div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter requests">
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="contacted">Contacted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading ? <div className="request-empty">Loading appointment requests...</div> : filtered.length === 0 ? (
        <div className="request-empty">No appointment requests found.</div>
      ) : (
        <div className="request-list">
          {filtered.map((item) => (
            <article className="request-card" key={item.id}>
              <div className="request-card-top">
                <div>
                  <h2>{item.full_name}</h2>
                  <p>{item.phone}{item.email ? ` · ${item.email}` : ""}</p>
                </div>
                <span className={statusClass[item.status]}>{item.status}</span>
              </div>
              <div className="request-details-grid">
                <div><span>Doctor</span><strong>{item.doctorName}</strong></div>
                <div><span>Service</span><strong>{item.service}</strong></div>
                <div><span>Preferred date</span><strong>{new Date(`${item.preferred_date}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</strong></div>
                <div><span>Preferred time</span><strong>{new Date(`2000-01-01T${item.preferred_time}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</strong></div>
              </div>
              {item.message && <p className="request-message">{item.message}</p>}
              <div className="request-card-footer">
                <small><Clock3 size={13} /> Received {new Date(item.created_at).toLocaleString("en-IN")}</small>
                {item.status === "pending" || item.status === "contacted" ? (
                  <div className="request-actions">
                    {item.status === "pending" && <button disabled={busyId === item.id} onClick={() => void reviewRequest(item.id, "contacted")}>Mark contacted</button>}
                    <button className="approve" disabled={busyId === item.id} onClick={() => void reviewRequest(item.id, "approved")}><CheckCircle2 size={15} /> Approve & create appointment</button>
                    <button className="reject" disabled={busyId === item.id} onClick={() => void reviewRequest(item.id, "rejected")}><XCircle size={15} /> Reject</button>
                  </div>
                ) : null}
              </div>
              {busyId === item.id && <small className="request-working">Updating request...</small>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
