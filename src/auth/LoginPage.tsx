
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import "./LoginPage.css";

type UserRole =
  | "clinic_admin"
  | "doctor"
  | "clinic_staff"
  | "patient";

function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Forgot password states
  const [forgotPassword, setForgotPassword] = useState(false);
  const [isSendingRecovery, setIsSendingRecovery] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");

  const navigate = useNavigate();

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();

    if (error || !data) {
      setError(
        "Your account profile could not be loaded. Please contact the clinic administrator."
      );
      return false;
    }

    const validRoles: UserRole[] = [
      "clinic_admin",
      "doctor",
      "clinic_staff",
      "patient",
    ];

    if (!validRoles.includes(data.role as UserRole)) {
      setError("Your account has an invalid role.");
      return false;
    }

    navigate("/dashboard", { replace: true });
    return true;
  }, [navigate]);

  useEffect(() => {
    const checkSession = async () => {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        setError("Unable to verify your session.");
      } else if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }

      setLoading(false);
    };

    checkSession();
  }, [loadProfile]);

  // Normal login
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setIsSubmitting(true);

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (error) {
        setError("Invalid email or password. Please try again.");
        return;
      }

      if (data.user) {
        await loadProfile(data.user.id);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Send password recovery email
  const handleForgotPassword = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");
    setRecoveryMessage("");
    setIsSendingRecovery(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/reset-password`,
        }
      );

      if (error) {
        setError(error.message);
      } else {
        setRecoveryMessage(
          "If an account exists for this email, a password recovery link will be sent. Please check your inbox and spam folder."
        );
      }
    } catch {
      setError(
        "Unable to send the recovery email. Please try again."
      );
    } finally {
      setIsSendingRecovery(false);
    }
  };

  if (loading) {
    return <div className="login-loading">Loading...</div>;
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <h1>Kinetics</h1>
          <p>PHYSIOTHERAPY & REHABILITATION</p>
        </div>

        {forgotPassword ? (
          <>
            <h2>Forgot Password?</h2>

            <p className="login-description">
              Enter your registered email address. We will send
              instructions to reset your password.
            </p>

            <form onSubmit={handleForgotPassword}>
              <div className="login-field">
                <label htmlFor="recovery-email">
                  Email Address
                </label>

                <input
                  id="recovery-email"
                  type="email"
                  placeholder="Enter your registered email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setRecoveryMessage("");
                    setError("");
                  }}
                  autoComplete="email"
                  required
                />
              </div>

              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              {recoveryMessage && (
                <div className="login-success" role="status">
                  {recoveryMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={isSendingRecovery}
              >
                {isSendingRecovery
                  ? "Sending..."
                  : "Send Recovery Link"}
              </button>
            </form>

            <button
              type="button"
              className="login-text-button"
              onClick={() => {
                setForgotPassword(false);
                setError("");
                setRecoveryMessage("");
              }}
            >
              Back to Login
            </button>
          </>
        ) : (
          <>
            <h2>Welcome Back</h2>

            <p className="login-description">
              Sign in to access your Kinetics account.
            </p>

            <form onSubmit={handleLogin}>
              <div className="login-field">
                <label htmlFor="login-email">
                  Email Address
                </label>

                <input
                  id="login-email"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="login-field">
                <label htmlFor="login-password">
                  Password
                </label>

                <input
                  id="login-password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              <div className="forgot-password-row">
                <button
                  type="button"
                  className="login-text-button"
                  onClick={() => {
                    setForgotPassword(true);
                    setError("");
                  }}
                >
                  Forgot Password?
                </button>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <p className="login-footer">
              Account access is provided by the clinic.
              Public registration is not available.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default LoginPage;
