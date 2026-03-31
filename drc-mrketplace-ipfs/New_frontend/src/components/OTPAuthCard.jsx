import { useEffect, useMemo, useState } from "react";
import {
  clearAuth,
  login,
  requestLoginOtp,
  requestSignupOtp,
  signup,
  verifyLoginOtp,
  verifySignupOtp
} from "../api";

const ROLE_MAP = {
  admin: "authority",
  authority: "authority",
  citizen: "citizen",
  developer: "developer",
  registrar: "registrar"
};

export default function OTPAuthCard({ selectedRole, onAuthSuccess }) {
  const mappedRole = useMemo(() => ROLE_MAP[selectedRole] || "citizen", [selectedRole]);
  const bypassOtp = import.meta.env.VITE_BYPASS_OTP === "true" || import.meta.env.VITE_BYPASS_OTP === "1";

  const [activeAuthTab, setActiveAuthTab] = useState("login");
  const [loginStep, setLoginStep] = useState("credentials"); // credentials | otp
  const [signupStep, setSignupStep] = useState("details"); // details | otp

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [registerForm, setRegisterForm] = useState({
    name: "",
    phone: "",
    email: "",
    password: "",
    level: "L1"
  });

  const [otpSessionId, setOtpSessionId] = useState("");
  const [loginOtpSessionId, setLoginOtpSessionId] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [loginEmailOtp, setLoginEmailOtp] = useState("");
  const [loginPhoneOtp, setLoginPhoneOtp] = useState("");

  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);

  function updateRegisterField(name, value) {
    setRegisterForm((prev) => ({ ...prev, [name]: value }));
  }

  function resetAuthFlow() {
    setEmail("");
    setPassword("");
    setRegisterForm({ name: "", phone: "", email: "", password: "", level: "L1" });

    setLoginStep("credentials");
    setSignupStep("details");
    setOtpSessionId("");
    setLoginOtpSessionId("");
    setEmailOtp("");
    setPhoneOtp("");
    setLoginEmailOtp("");
    setLoginPhoneOtp("");

    setAuthError("");
    setAuthSuccess("");
    setAuthLoading(false);
    setOtpLoading(false);
  }

  useEffect(() => {
    resetAuthFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRole, activeAuthTab]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");
    setAuthLoading(true);

    try {
      if (activeAuthTab === "login") {
        if (loginStep === "credentials") {
          setOtpLoading(true);
          const otpResp = await requestLoginOtp({ email, password });
          const newSessionId = otpResp?.data?.otpSessionId;
          if (!newSessionId) {
            setAuthError("Could not start OTP verification. Please check your credentials.");
            return;
          }

          setLoginOtpSessionId(newSessionId);
          setLoginStep("otp");
          setAuthSuccess(
            bypassOtp
              ? "Enter the bypass OTP (123456) in both fields below, then click Verify OTP & Login."
              : "OTP sent to your email and phone. Please check your email and SMS to get the OTP codes."
          );

          setLoginEmailOtp("");
          setLoginPhoneOtp("");
          return;
        }

        // otp step
        if (!loginOtpSessionId) {
          setAuthError("OTP session missing. Please request OTP again.");
          setLoginStep("credentials");
          return;
        }
        if (!loginEmailOtp || !loginPhoneOtp) {
          setAuthError("Please enter both email OTP and phone OTP");
          return;
        }

        setOtpLoading(true);
        const verifyResp = await verifyLoginOtp({
          otpSessionId: loginOtpSessionId,
          emailOtp: String(loginEmailOtp ?? "").trim(),
          phoneOtp: String(loginPhoneOtp ?? "").trim()
        });

        const fullyVerified =
          verifyResp?.data?.fullyVerified === true ||
          (bypassOtp &&
            String(loginEmailOtp ?? "").trim() === "123456" &&
            String(loginPhoneOtp ?? "").trim() === "123456" &&
            verifyResp?.success);

        if (!fullyVerified) {
          setAuthError("OTP verification failed. Please check OTPs and try again.");
          return;
        }

        const result = await login(email, password, loginOtpSessionId, loginEmailOtp, loginPhoneOtp);
        const loggedInRole = result?.data?.user?.role || "";

        if (loggedInRole !== mappedRole) {
          clearAuth();
          setAuthError(`Please login using the selected role: ${mappedRole}`);
          return;
        }

        setAuthSuccess("Login successful.");
        onAuthSuccess?.({
          token: result?.data?.token || "",
          user: result?.data?.user || null
        });
        return;
      }

      // register
      const isAuthority = mappedRole === "authority";
      if (isAuthority && !registerForm.level) {
        setAuthError("Authority users must select a level (L1 or L2)");
        return;
      }
      if (!registerForm.phone || registerForm.phone.length !== 10 || !/^\d{10}$/.test(registerForm.phone)) {
        setAuthError("Please enter a valid 10 digit mobile number");
        return;
      }

      if (signupStep === "details") {
        setOtpLoading(true);
        const otpResp = await requestSignupOtp({ email: registerForm.email, phone: registerForm.phone });
        const newSessionId = otpResp?.data?.otpSessionId;
        if (!newSessionId) {
          setAuthError("Could not start OTP verification. Please try again.");
          return;
        }

        setOtpSessionId(newSessionId);
        setSignupStep("otp");
        setAuthSuccess(
          bypassOtp
            ? "Enter the bypass OTP (123456) in both fields below, then click Verify OTP & Create Account."
            : "OTP sent to your email and phone. Please check your email and SMS to get the OTP codes."
        );

        setEmailOtp("");
        setPhoneOtp("");
        return;
      }

      // otp step
      if (!otpSessionId) {
        setAuthError("OTP session missing. Please request OTP again.");
        setSignupStep("details");
        return;
      }
      if (!emailOtp || !phoneOtp) {
        setAuthError("Please enter both email OTP and phone OTP");
        return;
      }

      setOtpLoading(true);
      const verifyResp = await verifySignupOtp({
        otpSessionId,
        emailOtp: String(emailOtp ?? "").trim(),
        phoneOtp: String(phoneOtp ?? "").trim()
      });

      if (!verifyResp?.data?.fullyVerified) {
        setAuthError("OTP verification failed. Please check OTPs and try again.");
        return;
      }

      const signupData = {
        email: registerForm.email,
        phone: registerForm.phone,
        password: registerForm.password,
        name: registerForm.name,
        role: mappedRole,
        otpSessionId,
        ...(isAuthority ? { level: registerForm.level } : {})
      };

      const result = await signup(signupData);
      if (result?.data?.token && result?.data?.user) {
        setAuthSuccess("Created successful.");
        onAuthSuccess?.({
          token: result?.data?.token || "",
          user: result?.data?.user || null
        });
      } else {
        setAuthError(result?.message || "Signup failed");
      }
    } catch (err) {
      setAuthError(err.message || "An error occurred");
    } finally {
      setAuthLoading(false);
      setOtpLoading(false);
    }
  }

  return (
    <>
      <div className="auth-tabs">
        <button
          type="button"
          className={activeAuthTab === "login" ? "active" : ""}
          onClick={() => setActiveAuthTab("login")}
        >
          Login
        </button>
        <button
          type="button"
          className={activeAuthTab === "register" ? "active" : ""}
          onClick={() => setActiveAuthTab("register")}
        >
          Register
        </button>
      </div>

      <div className="login-simple-card">
        <div className="login-simple-title">
          {activeAuthTab === "login" ? "Sign in" : "Create account"}
        </div>

        {activeAuthTab === "login" && (
          <form className="login-simple-form" onSubmit={handleAuthSubmit}>
            <div className="form-group">
              <label htmlFor="loginEmail">Email Address</label>
              <input
                id="loginEmail"
                name="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter your email"
                required
                disabled={loginStep === "otp"}
              />
            </div>

            <div className="form-group">
              <label htmlFor="loginPassword">Password</label>
              <input
                id="loginPassword"
                name="password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter your password"
                required
                minLength={8}
                disabled={loginStep === "otp"}
              />
            </div>

            {loginStep === "otp" && (
              <>
                <div className="form-group">
                  <label htmlFor="loginEmailOtp">Email OTP *</label>
                  <input
                    id="loginEmailOtp"
                    name="loginEmailOtp"
                    type="text"
                    value={loginEmailOtp}
                    onChange={(e) => {
                      setLoginEmailOtp(e.target.value);
                      setAuthError("");
                      setAuthSuccess("");
                    }}
                    placeholder="Enter 6-digit email OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="loginPhoneOtp">Phone OTP *</label>
                  <input
                    id="loginPhoneOtp"
                    name="loginPhoneOtp"
                    type="text"
                    value={loginPhoneOtp}
                    onChange={(e) => {
                      setLoginPhoneOtp(e.target.value);
                      setAuthError("");
                      setAuthSuccess("");
                    }}
                    placeholder="Enter 6-digit phone OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="button"
                  className="forgot-password-link"
                  style={{ width: "100%", marginBottom: "10px" }}
                  disabled={otpLoading}
                  onClick={async () => {
                    setAuthError("");
                    setAuthSuccess("");
                    setOtpLoading(true);
                    try {
                      const otpResp = await requestLoginOtp({ email, password });
                      const newSessionId = otpResp?.data?.otpSessionId;
                      if (newSessionId) {
                        setLoginOtpSessionId(newSessionId);
                        setAuthSuccess("OTP resent successfully. Please check your email and SMS.");
                        setLoginEmailOtp("");
                        setLoginPhoneOtp("");
                      } else {
                        setAuthError("Could not resend OTP. Please try again.");
                      }
                    } catch (err) {
                      setAuthError(err.message || "Could not resend OTP");
                    } finally {
                      setOtpLoading(false);
                    }
                  }}
                >
                  Resend OTP
                </button>
              </>
            )}

            <button type="submit" className="continue-btn" disabled={authLoading || otpLoading}>
              {authLoading || otpLoading
                ? "Please wait..."
                : loginStep === "credentials"
                  ? "Send OTP"
                  : "Verify OTP & Login"}
            </button>
          </form>
        )}

        {activeAuthTab === "register" && (
          <form className="login-simple-form" onSubmit={handleAuthSubmit}>
            <div className="form-group">
              <label htmlFor="signupName">Full Name</label>
              <input
                id="signupName"
                name="name"
                type="text"
                value={registerForm.name}
                onChange={(e) => {
                  updateRegisterField("name", e.target.value);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter your full name"
                required
                disabled={signupStep === "otp"}
              />
            </div>

            <div className="form-group">
              <label htmlFor="signupRole">Role</label>
              <select id="signupRole" value={mappedRole} disabled required>
                <option value="citizen">Citizen</option>
                <option value="developer">Developer</option>
                <option value="authority">Authority</option>
                <option value="registrar">Registrar</option>
              </select>
            </div>

            {mappedRole === "authority" && (
              <div className="form-group">
                <label htmlFor="signupLevel">Authority Level</label>
                <select
                  id="signupLevel"
                  name="level"
                  value={registerForm.level}
                  onChange={(e) => updateRegisterField("level", e.target.value)}
                  required
                  disabled={signupStep === "otp"}
                >
                  <option value="">Select Level</option>
                  <option value="L1">Level 1 (L1)</option>
                  <option value="L2">Level 2 (L2)</option>
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="signupPhone">Mobile Number *</label>
              <input
                id="signupPhone"
                name="phone"
                type="tel"
                value={registerForm.phone}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                  updateRegisterField("phone", val);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter 10 digit mobile number"
                pattern="[0-9]{10}"
                maxLength={10}
                inputMode="numeric"
                required
                disabled={signupStep === "otp"}
              />
            </div>

            <div className="form-group">
              <label htmlFor="signupEmail">Email Address</label>
              <input
                id="signupEmail"
                name="email"
                type="email"
                value={registerForm.email}
                onChange={(e) => {
                  updateRegisterField("email", e.target.value);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter your email"
                required
                disabled={signupStep === "otp"}
              />
            </div>

            <div className="form-group">
              <label htmlFor="signupPassword">Password</label>
              <input
                id="signupPassword"
                name="password"
                type="password"
                value={registerForm.password}
                onChange={(e) => {
                  updateRegisterField("password", e.target.value);
                  setAuthError("");
                  setAuthSuccess("");
                }}
                placeholder="Enter your password"
                required
                minLength={8}
                disabled={signupStep === "otp"}
              />
            </div>

            {signupStep === "otp" && (
              <>
                <div className="form-group">
                  <label htmlFor="emailOtp">Email OTP *</label>
                  <input
                    id="emailOtp"
                    name="emailOtp"
                    type="text"
                    value={emailOtp}
                    onChange={(e) => {
                      setEmailOtp(e.target.value);
                      setAuthError("");
                      setAuthSuccess("");
                    }}
                    placeholder="Enter 6-digit email OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="phoneOtp">Phone OTP *</label>
                  <input
                    id="phoneOtp"
                    name="phoneOtp"
                    type="text"
                    value={phoneOtp}
                    onChange={(e) => {
                      setPhoneOtp(e.target.value);
                      setAuthError("");
                      setAuthSuccess("");
                    }}
                    placeholder="Enter 6-digit phone OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="button"
                  className="forgot-password-link"
                  style={{ width: "100%", marginBottom: "10px" }}
                  disabled={otpLoading}
                  onClick={async () => {
                    setAuthError("");
                    setAuthSuccess("");
                    setOtpLoading(true);
                    try {
                      const otpResp = await requestSignupOtp({
                        email: registerForm.email,
                        phone: registerForm.phone
                      });
                      const newSessionId = otpResp?.data?.otpSessionId;
                      if (newSessionId) {
                        setOtpSessionId(newSessionId);
                        setAuthSuccess("OTP resent successfully. Please check your email and SMS.");
                        setEmailOtp("");
                        setPhoneOtp("");
                      } else {
                        setAuthError("Could not resend OTP. Please try again.");
                      }
                    } catch (err) {
                      setAuthError(err.message || "Could not resend OTP");
                    } finally {
                      setOtpLoading(false);
                    }
                  }}
                >
                  Resend OTP
                </button>
              </>
            )}

            <button type="submit" className="continue-btn" disabled={authLoading || otpLoading}>
              {authLoading || otpLoading
                ? "Please wait..."
                : signupStep === "details"
                  ? "Send OTP"
                  : "Verify OTP & Create Account"}
            </button>
          </form>
        )}

        {authError && <div className="simple-error">{authError}</div>}
        {authSuccess && <div className="simple-success">{authSuccess}</div>}
      </div>
    </>
  );
}
