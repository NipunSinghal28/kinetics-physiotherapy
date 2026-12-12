
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "./lib/supabase";
import { clinicDetails, clinicImages } from "./config/clinic";
import { APPOINTMENT_SLOTS, formatSlotTime } from "./config/appointments";
import {
  ArrowRight,
  Menu,
  X,
  Activity,
  HeartPulse,
  Bone,
  Dumbbell,
  CheckCircle2,
  Clock3,
  Phone,
  Star,
  MoveUpRight,
} from "lucide-react";
import "./App.css";

type AvailableDoctor = {
  id: string;
  full_name: string;
  designation: string | null;
  qualifications: string | null;
  accepting_appointments: boolean;
  availability_status: string;
};

type AppointmentSlot = {
  time: string;
  available: boolean;
  reason?: string;
};

type DoctorProfile = {
  id: string;
  full_name: string;
  designation: string | null;
  qualifications: string | null;
  specializations: string | null;
  experience_years: number | null;
  biography: string | null;
  photo_url: string | null;
  display_order: number;
  is_active: boolean;
};

const services = [
  {
    icon: <Activity />,
    title: "Sports Physiotherapy",
    description:
      "Rehabilitation and recovery support for sports-related injuries and physical activity.",
  },
  {
    icon: <Bone />,
    title: "Orthopaedic Physiotherapy",
    description:
      "Personalised care for joint pain, muscle injuries and post-operative rehabilitation.",
  },
  {
    icon: <HeartPulse />,
    title: "Pain Management",
    description:
      "Treatment approaches designed to help manage back, neck, shoulder and other pain.",
  },
  {
    icon: <Dumbbell />,
    title: "Strength & Rehabilitation",
    description:
      "Guided exercises to improve mobility, strength, balance and everyday movement.",
  },
];

const benefits = [
  "Individualised treatment plans",
  "Patient-focused approach",
  "Guided rehabilitation exercises",
  "Focus on long-term mobility",
];

function App() {
  // Doctor profiles for the public Our Team section
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState("");

  // Doctors currently accepting appointment requests
  const [availableDoctors, setAvailableDoctors] = useState<AvailableDoctor[]>([]);
  const [availableDoctorsLoading, setAvailableDoctorsLoading] = useState(true);
  const [appointmentSlots, setAppointmentSlots] = useState<AppointmentSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");

  // Appointment submission states
  const [appointmentSubmitting, setAppointmentSubmitting] = useState(false);
  const [appointmentError, setAppointmentError] = useState("");
  const [appointmentSubmitted, setAppointmentSubmitted] = useState(false);

  // Detect password reset URL
  const authLinkType =
  new URLSearchParams(window.location.hash.slice(1)).get("type") ||
  new URLSearchParams(window.location.search).get("type");

const isResetPasswordPage =
  window.location.pathname === "/reset-password" ||
  authLinkType === "invite" ||
  authLinkType === "recovery";

  // Password recovery states
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  // Homepage states
  const [menuOpen, setMenuOpen] = useState(false);

  // Appointment form data
  const [appointmentData, setAppointmentData] = useState({
    name: "",
    doctorId: "",
    phone: "",
    email: "",
    service: "",
    date: "",
    time: "",
    message: "",
  });

  // Listen for Supabase password recovery event
  // Handle invitation acceptance and password recovery
useEffect(() => {
  const isPasswordSetupRoute =
    window.location.pathname === "/reset-password";

  const linkType =
    new URLSearchParams(window.location.hash.slice(1)).get("type") ||
    new URLSearchParams(window.location.search).get("type");

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event) => {
    if (
      event === "PASSWORD_RECOVERY" ||
      (
        event === "SIGNED_IN" &&
        (
          linkType === "invite" ||
          linkType === "recovery" ||
          isPasswordSetupRoute
        )
      )
    ) {
      setRecoveryReady(true);
    }
  });

  // Also handle links whose session was established before this
  // component subscribed to the authentication event.
  supabase.auth.getSession().then(({ data, error }) => {
    if (!error && data.session) {
      if (
        linkType === "invite" ||
        linkType === "recovery" ||
        isPasswordSetupRoute
      ) {
        setRecoveryReady(true);
      }
    }
  });

  return () => {
    subscription.unsubscribe();
  };
}, []);

  // Fetch active doctor profiles for the Our Team section
  useEffect(() => {
    const fetchDoctors = async () => {
      try {
        setDoctorsLoading(true);
        setDoctorsError("");

        const { data, error } = await supabase
          .from("doctors")
          .select(`
            id,
            full_name,
            designation,
            qualifications,
            specializations,
            experience_years,
            biography,
            photo_url,
            display_order,
            is_active
          `)
          .eq("is_active", true)
          .order("display_order", { ascending: true });

        if (error) {
          console.error("Error loading doctor profiles:", error);
          setDoctorsError("Unable to load doctor profiles at the moment.");
          return;
        }

        setDoctors(data ?? []);
      } catch (error) {
        console.error("Unexpected error loading doctors:", error);
        setDoctorsError("Unable to load doctor profiles at the moment.");
      } finally {
        setDoctorsLoading(false);
      }
    };

    fetchDoctors();
  }, []);

  // Fetch doctors currently accepting appointment requests
  useEffect(() => {
    const fetchAvailableDoctors = async () => {
      try {
        setAvailableDoctorsLoading(true);

        const { data, error } = await supabase
          .from("doctors")
          .select(`
            id,
            full_name,
            designation,
            qualifications,
            accepting_appointments,
            availability_status
          `)
          .eq("is_active", true)
          .eq("accepting_appointments", true)
          .eq("availability_status", "available")
          .order("display_order", { ascending: true });

        if (error) {
          console.error("Error loading available doctors:", error);
          return;
        }

        setAvailableDoctors(data ?? []);
      } catch (error) {
        console.error("Unexpected error loading available doctors:", error);
      } finally {
        setAvailableDoctorsLoading(false);
      }
    };

    fetchAvailableDoctors();
  }, []);

  // Load doctor-specific and clinic-wide availability for the selected date.
  useEffect(() => {
    const { doctorId, date } = appointmentData;
    setAppointmentData((current) => ({ ...current, time: "" }));
    setAppointmentSlots([]);
    setSlotsError("");

    if (!doctorId || !date) return;

    let cancelled = false;
    const loadSlots = async () => {
      setSlotsLoading(true);
      try {
        const { data, error } = await supabase.functions.invoke(
          "get-appointment-availability",
          { body: { doctor_record_id: doctorId, preferred_date: date } }
        );
        if (error) throw error;
        if (!data?.success || !Array.isArray(data.slots)) {
          throw new Error(data?.error || "Unable to load appointment slots.");
        }
        if (!cancelled) setAppointmentSlots(data.slots as AppointmentSlot[]);
      } catch (error) {
        if (!cancelled) {
          setSlotsError(error instanceof Error ? error.message : "Unable to load appointment slots.");
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    };

    void loadSlots();
    return () => { cancelled = true; };
  // appointmentData.time is intentionally excluded: selecting a slot must not reload availability.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentData.doctorId, appointmentData.date]);

  // Update the user's password
  const handlePasswordUpdate = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setPasswordStatus("");

    if (newPassword.length < 8) {
      setPasswordStatus("Password must contain at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordStatus("Passwords do not match.");
      return;
    }

    setIsUpdatingPassword(true);
    setPasswordStatus("Updating your password...");

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPasswordStatus("Password update failed: " + error.message);
      } else {
        setPasswordUpdated(true);
        setPasswordStatus("Your password has been updated successfully.");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (error) {
      console.error("Password update error:", error);
      setPasswordStatus("An unexpected error occurred. Please try again.");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Submit a public appointment request securely through the Edge Function
  
// Submit a public appointment request securely through the Edge Function
const handleAppointmentSubmit = async (
  event: FormEvent<HTMLFormElement>
) => {
  console.log("APPOINTMENT SUBMIT HANDLER TRIGGERED");

  event.preventDefault();

  const formData = new FormData(event.currentTarget);

  if (String(formData.get("company_fax") || "").trim()) {
  console.warn("Appointment submission blocked by honeypot.");
  return;
}

  setAppointmentError("");
  setAppointmentSubmitted(false);

  if (
    !appointmentSlots.some(
      (slot) =>
        slot.time === appointmentData.time && slot.available
    )
  ) {
    setAppointmentError("Please select an available appointment slot.");
    return;
  }

  setAppointmentSubmitting(true);

  try {
    const requestBody = {
      full_name: appointmentData.name.trim(),
      phone: appointmentData.phone.trim(),
      email: appointmentData.email.trim(),
      doctor_record_id: appointmentData.doctorId,
      service: appointmentData.service,
      preferred_date: appointmentData.date,
      preferred_time: appointmentData.time,
      message: appointmentData.message.trim(),
    };

    console.log("Sending appointment request to Supabase...");
    console.log("Appointment request details:", requestBody);

    const { data, error } = await supabase.functions.invoke(
      "submit-appointment-request",
      {
        body: requestBody,
      }
    );

    console.log("Supabase response:", { data, error });

    if (error) {
      console.error("Supabase Edge Function error:", error);
      throw error;
    }

    if (!data?.success) {
      console.error("Appointment request rejected:", data);

      throw new Error(
        data?.error || "Unable to submit your appointment request."
      );
    }

    console.log("Appointment request submitted successfully.");

    setAppointmentSubmitted(true);

    setAppointmentData({
      name: "",
      doctorId: "",
      phone: "",
      email: "",
      service: "",
      date: "",
      time: "",
      message: "",
    });

    setAppointmentSlots([]);
    setSlotsError("");

  } catch (error) {
    console.error("Appointment submission failed:", error);

    setAppointmentError(
      error instanceof Error
        ? error.message
        : "Unable to submit your request. Please try again."
    );

  } finally {
    setAppointmentSubmitting(false);
  }
};

  const closeMenu = () => setMenuOpen(false);

  // Password reset page
  if (isResetPasswordPage) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "#f4f7fb",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "440px",
            padding: "40px",
            borderRadius: "18px",
            background: "#ffffff",
            boxShadow: "0 12px 40px rgba(0,0,0,0.08)",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "28px" }}>
            <div
              style={{
                width: "58px",
                height: "58px",
                margin: "0 auto 16px",
                borderRadius: "16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#e8f4f1",
                color: "#168b70",
              }}
            >
              <Activity size={30} />
            </div>

            <h1 style={{ fontSize: "26px", marginBottom: "10px" }}>
  Set Up Your Password
</h1>

            <p style={{ color: "#64748b", lineHeight: 1.6 }}>
  Create a secure password to access your Kinetics Physiotherapy account.
</p>
          </div>

          {passwordUpdated ? (
            <div style={{ textAlign: "center" }}>
              <CheckCircle2
                size={48}
                color="#16803c"
                style={{ marginBottom: "16px" }}
              />

              <h2 style={{ marginBottom: "12px" }}>
                Password Updated!
              </h2>

              <p style={{ color: "#64748b", lineHeight: 1.6 }}>
                Your password has been changed successfully. You can now use
                your new password to sign in.
              </p>

              <a
                href="/login"
                style={{
                  display: "inline-block",
                  marginTop: "24px",
                  padding: "13px 24px",
                  borderRadius: "8px",
                  background: "#168b70",
                  color: "#ffffff",
                  textDecoration: "none",
                  fontWeight: 600,
                }}
              >
                Continue to Login
              </a>
            </div>
          ) : !recoveryReady ? (
            <div style={{ textAlign: "center" }}>
              <p style={{ color: "#64748b", lineHeight: 1.7 }}>
                Verifying your password recovery link...
              </p>

              <p
                style={{
                  marginTop: "18px",
                  color: "#b45309",
                  fontSize: "14px",
                }}
              >
                If verification does not complete, your recovery link may have
                expired or may already have been used. Request a new recovery
                email and try again.
              </p>

              <a
                href="/"
                style={{
                  display: "inline-block",
                  marginTop: "18px",
                  color: "#168b70",
                  fontWeight: 600,
                }}
              >
                Return to Homepage
              </a>
            </div>
          ) : (
            <form onSubmit={handlePasswordUpdate}>
              <div style={{ marginBottom: "20px" }}>
                <label
                  htmlFor="new-password"
                  style={{
                    display: "block",
                    marginBottom: "8px",
                    fontWeight: 600,
                  }}
                >
                  New Password
                </label>

                <input
                  id="new-password"
                  type="password"
                  placeholder="Enter your new password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={8}
                  autoComplete="new-password"
                  required
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "13px",
                    border: "1px solid #dbe2ea",
                    borderRadius: "8px",
                    fontSize: "15px",
                  }}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label
                  htmlFor="confirm-password"
                  style={{
                    display: "block",
                    marginBottom: "8px",
                    fontWeight: 600,
                  }}
                >
                  Confirm New Password
                </label>

                <input
                  id="confirm-password"
                  type="password"
                  placeholder="Enter your password again"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  minLength={8}
                  autoComplete="new-password"
                  required
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "13px",
                    border: "1px solid #dbe2ea",
                    borderRadius: "8px",
                    fontSize: "15px",
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={isUpdatingPassword}
                style={{
                  width: "100%",
                  padding: "14px",
                  border: "none",
                  borderRadius: "8px",
                  background: "#168b70",
                  color: "#ffffff",
                  fontSize: "16px",
                  fontWeight: 600,
                  cursor: isUpdatingPassword ? "not-allowed" : "pointer",
                  opacity: isUpdatingPassword ? 0.7 : 1,
                }}
              >
                {isUpdatingPassword ? "Updating..." : "Update Password"}
              </button>

              {passwordStatus && (
                <p
                  role="status"
                  style={{
                    marginTop: "18px",
                    textAlign: "center",
                    fontSize: "14px",
                    lineHeight: 1.5,
                    color: passwordStatus.includes("successfully")
                      ? "#16803c"
                      : passwordStatus.includes("Updating")
                        ? "#334155"
                        : "#dc2626",
                  }}
                >
                  {passwordStatus}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="website">
      {/* TOP STRIP */}
      <div className="top-strip">
        <div className="container top-strip-inner">
          <span>
            <Clock3 size={14} /> Your journey towards better movement starts
            here
          </span>

          <span className="top-contact">
            <Phone size={14} /> Contact the clinic for appointments
          </span>
        </div>
      </div>

      {/* HEADER */}
      <header className="header">
        <div className="container nav-container">
          <a className="brand" href="#home" onClick={closeMenu}>
            <span className="brand-icon">
              <Activity size={25} />
            </span>

            <span>
              <strong>Kinetics Physiotherapy</strong>
              <small>PHYSIOTHERAPY & REHABILITATION</small>
            </span>
          </a>

          <button
            className="mobile-menu-button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle navigation"
          >
            {menuOpen ? <X /> : <Menu />}
          </button>

          <nav className={menuOpen ? "nav-links open" : "nav-links"}>
            <a href="#home" onClick={closeMenu}>Home</a>
            <a href="#about" onClick={closeMenu}>About</a>
            <a href="#services" onClick={closeMenu}>Services</a>
            <a href="#gallery" onClick={closeMenu}>Gallery</a>
            <a href="#doctors" onClick={closeMenu}>Our Team</a>
            <a href="#contact" onClick={closeMenu}>Contact</a>
            <a href="/login" onClick={closeMenu}>Login</a>
            <a className="nav-cta" href="#appointment" onClick={closeMenu}>
              Book Appointment <ArrowRight size={16} />
            </a>
          </nav>
        </div>
      </header>

      <main>
        {/* HERO SECTION */}
        <section className="hero" id="home">
          <div className="container hero-grid">
            <div className="hero-content">
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                PHYSIOTHERAPY · RECOVERY · WELLNESS
              </div>

              <h1>
                Move Better.
                <br />
                <span>Live Better.</span>
              </h1>

              <p className="hero-description">
                Helping you move with confidence through personalised
                physiotherapy, guided rehabilitation and patient-focused care.
              </p>

              <div className="hero-actions">
                <a className="button-primary" href="#appointment">
                  Book an Appointment <ArrowRight size={18} />
                </a>

                <a className="button-secondary" href="#services">
                  Explore Services <MoveUpRight size={17} />
                </a>
              </div>

              <div className="hero-points">
                <span>
                  <CheckCircle2 size={17} /> Personalised care
                </span>
                <span>
                  <CheckCircle2 size={17} /> Guided recovery
                </span>
              </div>
            </div>

            <div className="hero-visual">
              <div className="hero-image">
                <img
                  src={clinicImages.hero}
                  alt="Healthcare professional in a clinical setting"
                />
              </div>

              <div className="floating-card">
                <span className="floating-icon">
                  <HeartPulse size={23} />
                </span>

                <div>
                  <strong>Your recovery matters</strong>
                  <small>Care that focuses on you</small>
                </div>
              </div>

              <div className="hero-decoration" />
            </div>
          </div>
        </section>

        {/* TRUST BAR */}
        <section className="trust-bar">
          <div className="container trust-grid">
            <div><strong>Personalised</strong><span>Care plans</span></div>
            <div><strong>Patient-first</strong><span>Approach</span></div>
            <div><strong>Guided</strong><span>Rehabilitation</span></div>
            <div><strong>Holistic</strong><span>Well-being</span></div>
          </div>
        </section>

        {/* ABOUT SECTION */}
        <section className="section about-section" id="about">
          <div className="container about-grid">
            <div className="about-visual">
              <img
                src={clinicImages.about}
                alt="Physiotherapy and healthcare environment"
              />

              <div className="about-note">
                <Activity size={24} />
                <span>Movement is a part of living well.</span>
              </div>
            </div>

            <div className="section-content">
              <div className="eyebrow">ABOUT OUR CLINIC</div>
              <h2>Helping you get back to what you love.</h2>

              <p>
                We believe that better movement can make everyday life better.
                Our approach focuses on understanding your needs and supporting
                your recovery with appropriate physiotherapy and rehabilitation.
              </p>

              <p>
                Whether you are managing pain, recovering from an injury or
                working to improve mobility, our aim is to support you at every
                step of your journey.
              </p>

              <ul className="benefit-list">
                {benefits.map((benefit) => (
                  <li key={benefit}>
                    <CheckCircle2 size={19} /> {benefit}
                  </li>
                ))}
              </ul>

              <a className="text-link" href="#contact">
                Get to know us <ArrowRight size={17} />
              </a>
            </div>
          </div>
        </section>

        {/* SERVICES SECTION */}
        <section className="section services-section" id="services">
          <div className="container">
            <div className="section-heading">
              <div className="eyebrow">WHAT WE OFFER</div>
              <h2>Care designed around your needs.</h2>
              <p>
                Explore our physiotherapy and rehabilitation services.
                Treatment suitability is assessed individually.
              </p>
            </div>

            <div className="services-grid">
              {services.map((service) => (
                <article className="service-card" key={service.title}>
                  <div className="service-icon">{service.icon}</div>
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>

                  <a href="#appointment" aria-label={`Enquire about ${service.title}`}>
                    Enquire now <ArrowRight size={16} />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* APPROACH SECTION */}
        <section className="approach-section">
          <div className="container approach-grid">
            <div>
              <div className="eyebrow light-eyebrow">OUR APPROACH</div>
              <h2>Every recovery journey is different.</h2>

              <p>
                We focus on understanding your concerns, setting realistic
                goals and helping you work towards better everyday movement.
              </p>

              <a className="button-light" href="#appointment">
                Start your journey <ArrowRight size={17} />
              </a>
            </div>

            <div className="approach-items">
              <div>
                <span>01</span>
                <strong>Understand</strong>
                <p>Discuss your needs and movement goals.</p>
              </div>

              <div>
                <span>02</span>
                <strong>Plan</strong>
                <p>Build an approach suited to your condition.</p>
              </div>

              <div>
                <span>03</span>
                <strong>Progress</strong>
                <p>Work towards your goals with guided support.</p>
              </div>
            </div>
          </div>
        </section>

        {/* GALLERY SECTION */}
        <section className="section gallery-section" id="gallery">
          <div className="container">
            <div className="section-heading">
              <div className="eyebrow">INSIDE OUR CLINIC</div>
              <h2>A space dedicated to better movement.</h2>

              <p>
                Explore our clinic environment and the spaces where your
                rehabilitation journey takes shape.
              </p>
            </div>

            <div className="gallery-grid">
              <div className="gallery-item gallery-large">
                <img
                  src={clinicImages.galleryClinic}
                  alt="Modern healthcare clinic interior"
                />
                <div className="gallery-caption">
                  <strong>Our Clinic</strong>
                  <span>A welcoming healthcare environment</span>
                </div>
              </div>

              <div className="gallery-item">
                <img
                  src={clinicImages.galleryCare}
                  alt="Healthcare professional providing care"
                />
                <div className="gallery-caption">
                  <strong>Patient Care</strong>
                  <span>Individual attention and support</span>
                </div>
              </div>

              <div className="gallery-item">
                <img
                  src={clinicImages.galleryRehab}
                  alt="Exercise and physical training"
                />
                <div className="gallery-caption">
                  <strong>Rehabilitation</strong>
                  <span>Movement and exercise</span>
                </div>
              </div>

              <div className="gallery-item">
                <img
                  src={clinicImages.galleryMobility}
                  alt="Fitness and mobility exercises"
                />
                <div className="gallery-caption">
                  <strong>Mobility & Fitness</strong>
                  <span>Supporting active lifestyles</span>
                </div>
              </div>

              <div className="gallery-item">
                <img
                  src={clinicImages.galleryEquipment}
                  alt="Fitness and rehabilitation equipment"
                />
                <div className="gallery-caption">
                  <strong>Exercise Space</strong>
                  <span>Supporting guided movement</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TEAM / DOCTORS SECTION */}
        <section className="section team-section" id="doctors">
          <div className="container">
            <div className="section-heading">
              <div className="eyebrow">MEET OUR DOCTORS</div>
              <h2>Care you can trust. People who care.</h2>
              <p>
                Get to know the professionals dedicated to supporting
                your movement, rehabilitation and well-being.
              </p>
            </div>

            {doctorsLoading ? (
              <div className="doctors-loading">
                Loading our doctors...
              </div>
            ) : doctorsError ? (
              <div className="doctors-empty" role="status">
                {doctorsError}
              </div>
            ) : doctors.length === 0 ? (
              <div className="doctors-empty">
                Doctor profiles will be available soon.
              </div>
            ) : (
              <div className="doctors-grid">
                {doctors.map((doctor) => (
                  <article className="doctor-card" key={doctor.id}>
                    <div className="doctor-photo">
                      <img
                        src={
                          doctor.photo_url ||
                          (doctor.full_name.toLowerCase().includes("nishath")
                            ? clinicImages.doctorNishath
                            : clinicImages.doctorRavi)
                        }
                        alt={doctor.full_name}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = doctor.full_name.toLowerCase().includes("nishath")
                            ? clinicImages.doctorNishath
                            : clinicImages.doctorRavi;
                        }}
                      />
                    </div>

                    <div className="doctor-content">
                      <div className="doctor-designation">
                        {doctor.designation || "Physiotherapist"}
                      </div>

                      <h3>{doctor.full_name}</h3>

                      {doctor.biography && (
                        <p className="doctor-biography">
                          {doctor.biography}
                        </p>
                      )}

                      <div className="doctor-details">
                        <div className="doctor-detail">
                          <strong>Qualifications</strong>
                          <p>
                            {doctor.qualifications || "Details to be updated"}
                          </p>
                        </div>

                        <div className="doctor-detail">
                          <strong>Specializations</strong>
                          <p>
                            {doctor.specializations || "Details to be updated"}
                          </p>
                        </div>

                        <div className="doctor-detail">
                          <strong>Experience</strong>
                          <p>
                            {doctor.experience_years !== null &&
                            doctor.experience_years > 0
                              ? `${doctor.experience_years}+ years`
                              : "Details to be updated"}
                          </p>
                        </div>
                      </div>

                      <a
                        className="doctor-contact-link"
                        href="#appointment"
                      >
                        Contact the clinic <ArrowRight size={16} />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* TESTIMONIAL SECTION */}
        <section className="section testimonial-section">
          <div className="container testimonial-inner">
            <div className="eyebrow">PATIENT EXPERIENCE</div>
            <h2>Your well-being is at the heart of our care.</h2>

            <p>
              We value every patient's journey. Genuine patient reviews and
              testimonials will be displayed here once provided by the clinic.
            </p>

            <div className="testimonial-placeholder">
              <Star size={21} />
              <span>Patient testimonials will appear here.</span>
            </div>
          </div>
        </section>

        {/* CONTACT SECTION */}
        <section className="section contact-section" id="contact">
          <div className="section-heading">
            <span className="section-label">GET IN TOUCH</span>
            <h2>We're Here to Help You Move Better</h2>

            <p>
              Have questions or want to know more about our services? Get in
              touch with our team.
            </p>
          </div>

          <div className="contact-grid">
            <div className="contact-card">
              <div className="contact-icon">📍</div>
              <h3>Visit Our Clinic</h3>
              <p>{clinicDetails.address}</p>
              <span className="contact-note">New Delhi</span>
            </div>

            <div className="contact-card">
              <div className="contact-icon">📞</div>
              <h3>Call Us</h3>
              <p>{clinicDetails.phoneDisplay}</p>
              <a href={`tel:${clinicDetails.phoneDial}`}>Call the clinic</a>
            </div>

            <div className="contact-card">
              <div className="contact-icon">✉️</div>
              <h3>Email Us</h3>
              <p>{clinicDetails.email}</p>
              <a
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(clinicDetails.email)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Send an email
              </a>
            </div>

            <div className="contact-card">
              <div className="contact-icon">💬</div>
              <h3>WhatsApp</h3>
              <p>Connect with us directly.</p>
              <a
                href={`https://wa.me/${clinicDetails.whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Chat on WhatsApp
              </a>
            </div>

            <div className="contact-card">
              <div className="contact-icon">🕒</div>
              <h3>Clinic Hours</h3>
              <p>{clinicDetails.hours}</p>
              <span className="contact-note">45-minute appointment sessions</span>
            </div>
          </div>
        </section>

        {/* APPOINTMENT SECTION */}
        <section className="section appointment-section" id="appointment">
          <div className="appointment-container">
            <div className="appointment-info">
              <span className="section-label">BOOK AN APPOINTMENT</span>
              <h2>Take the First Step Towards Recovery</h2>

              <p>
                Schedule your consultation with our physiotherapy team. Share
                your details and preferred appointment time.
              </p>

              <div className="appointment-benefit">
                <span>✓</span>
                Personalised physiotherapy consultation
              </div>

              <div className="appointment-benefit">
                <span>✓</span>
                Patient-focused treatment approach
              </div>

              <div className="appointment-benefit">
                <span>✓</span>
                Support throughout your recovery
              </div>
            </div>

            <div className="appointment-form-card">
              <h3>Request an Appointment</h3>
              <p>Fill in your details below.</p>

              {appointmentSubmitted ? (
                <div className="appointment-success" role="status">
                  <CheckCircle2 size={42} />

                  <h3>Request Received!</h3>

                  <p>
                    Thank you for contacting Kinetics Physiotherapy. Your
                    appointment request has been submitted successfully.
                    Our clinic team will contact you to confirm your
                    appointment.
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setAppointmentSubmitted(false);
                      setAppointmentError("");
                    }}
                  >
                    Submit another request
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAppointmentSubmit}>
                  <input
  type="text"
  name="company_fax"
  tabIndex={-1}
  autoComplete="new-password"
  aria-hidden="true"
  style={{
    position: "absolute",
    left: "-10000px",
    width: "1px",
    height: "1px",
    opacity: 0,
    pointerEvents: "none",
  }}
/>
                  <div className="form-group">
                    <label htmlFor="patient-name">Full Name *</label>
                    <input
                      id="patient-name"
                      type="text"
                      placeholder="Enter your full name"
                      value={appointmentData.name}
                      onChange={(event) =>
                        setAppointmentData({
                          ...appointmentData,
                          name: event.target.value,
                        })
                      }
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="patient-phone">Phone Number *</label>
                      <input
  id="patient-phone"
  type="tel"
  placeholder="Enter phone number"
  value={appointmentData.phone}
  onChange={(event) =>
    setAppointmentData({
      ...appointmentData,
      phone: event.target.value,
    })
  }
  maxLength={20}
  required
/>
                    </div>

                    <div className="form-group">
                      <label htmlFor="patient-email">Email Address</label>
                      <input
                        id="patient-email"
                        type="email"
                        placeholder="Enter email address"
                        value={appointmentData.email}
                        onChange={(event) =>
                          setAppointmentData({
                            ...appointmentData,
                            email: event.target.value,
                          })
                        }
                        maxLength={254}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="appointment-doctor">Select Doctor *</label>

                    <select
                      id="appointment-doctor"
                      value={appointmentData.doctorId}
                      onChange={(event) =>
                        setAppointmentData({
                          ...appointmentData,
                          doctorId: event.target.value,
                        })
                      }
                      required
                      disabled={availableDoctorsLoading}
                    >
                      <option value="">
                        {availableDoctorsLoading
                          ? "Loading doctors..."
                          : availableDoctors.length === 0
                            ? "No doctors currently available"
                            : "Choose a doctor"}
                      </option>

                      {availableDoctors.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          {doctor.full_name}
                        </option>
                      ))}
                    </select>

                    {!availableDoctorsLoading &&
                      availableDoctors.length === 0 && (
                        <small>
                          Please contact the clinic directly to request an
                          appointment.
                        </small>
                      )}
                  </div>

                  <div className="form-group">
                    <label htmlFor="patient-service">Select Service *</label>

                    <select
                      id="patient-service"
                      value={appointmentData.service}
                      onChange={(event) =>
                        setAppointmentData({
                          ...appointmentData,
                          service: event.target.value,
                        })
                      }
                      required
                    >
                      <option value="">Choose a service</option>
                      <option value="Sports Physiotherapy">
                        Sports Physiotherapy
                      </option>
                      <option value="Orthopaedic Physiotherapy">
                        Orthopaedic Physiotherapy
                      </option>
                      <option value="Pain Management">
                        Pain Management
                      </option>
                      <option value="Strength & Rehabilitation">
                        Strength & Rehabilitation
                      </option>
                      <option value="General Consultation">
                        General Consultation
                      </option>
                    </select>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="appointment-date">Preferred Date *</label>

                      <input
                        id="appointment-date"
                        type="date"
                        min={new Date().toLocaleDateString("en-CA")}
                        value={appointmentData.date}
                        onChange={(event) =>
                          setAppointmentData({
                            ...appointmentData,
                            date: event.target.value,
                          })
                        }
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label>Available Time Slots *</label>
                      {!appointmentData.doctorId || !appointmentData.date ? (
                        <small>Select a doctor and date to see available times.</small>
                      ) : slotsLoading ? (
                        <small>Checking availability...</small>
                      ) : slotsError ? (
                        <small className="slot-error">{slotsError}</small>
                      ) : (
                        <div className="appointment-slots" role="group" aria-label="Available appointment times">
                          {APPOINTMENT_SLOTS.map((time) => {
                            const slot = appointmentSlots.find((item) => item.time === time);
                            const available = Boolean(slot?.available);
                            const selected = appointmentData.time === time;
                            return (
                              <button
                                key={time}
                                type="button"
                                disabled={!available}
                                title={!available ? (slot?.reason || "This slot is unavailable") : "Select this time"}
                                aria-pressed={selected}
                                className={`appointment-slot ${!available ? "unavailable" : ""} ${selected ? "selected" : ""}`}
                                onClick={() => setAppointmentData((current) => ({ ...current, time }))}
                              >
                                {formatSlotTime(time)}
                                {!available && <span>Booked</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <small>45-minute sessions · 9 AM–1 PM and 4 PM–8 PM</small>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="appointment-message">
                      Additional Information
                    </label>

                    <textarea
                      id="appointment-message"
                      rows={4}
                      placeholder="Briefly describe your concern (optional)"
                      value={appointmentData.message}
                      onChange={(event) =>
                        setAppointmentData({
                          ...appointmentData,
                          message: event.target.value,
                        })
                      }
                      maxLength={1000}
                    />
                  </div>

                  {appointmentError && (
                    <p
                      role="alert"
                      style={{
                        color: "#dc2626",
                        fontSize: "14px",
                        marginBottom: "12px",
                      }}
                    >
                      {appointmentError}
                    </p>
                  )}
                  <p style={{ color: "red", fontSize: "12px" }}>
  Debug: {JSON.stringify({
    appointmentSubmitting,
    availableDoctorsLoading,
    availableDoctorsCount: availableDoctors.length,
    selectedTime: appointmentData.time,
    slotsLoading,
    buttonDisabled:
      appointmentSubmitting ||
      availableDoctorsLoading ||
      availableDoctors.length === 0 ||
      !appointmentData.time ||
      slotsLoading
  })}
</p>
                  <button
                    type="submit"
                    className="appointment-submit"
                    disabled={
                      appointmentSubmitting ||
                      availableDoctorsLoading ||
                      availableDoctors.length === 0 ||
                      !appointmentData.time ||
                      slotsLoading
                    }
                  >
                    {appointmentSubmitting
                      ? "Submitting Request..."
                      : "Submit Appointment Request"}
                  </button>

                  <small className="form-disclaimer">
                    Submitting this form sends an appointment request. Your
                    appointment is not confirmed until the clinic contacts you.
                  </small>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="footer">
        <div className="container footer-inner">
          <a className="brand footer-brand" href="#home">
            <span className="brand-icon">
              <Activity size={23} />
            </span>

            <span>
              <strong>Kinetics Physiotherapy</strong>
              <small>PHYSIOTHERAPY & REHABILITATION</small>
            </span>
          </a>

          <p>Supporting better movement and everyday well-being.</p>
        </div>

        <div className="container copyright">
          © {new Date().getFullYear()} Kinetics Physiotherapy. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

export default App;
