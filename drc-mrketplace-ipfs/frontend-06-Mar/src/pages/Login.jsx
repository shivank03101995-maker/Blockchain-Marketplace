import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import loginImage from '../assets/login.jpg';
import './Login.css';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    role: 'citizen',
    level: '',
    phone: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [signupStep, setSignupStep] = useState('details'); // details | otp
  const [loginStep, setLoginStep] = useState('credentials'); // credentials | otp
  const [otpSessionId, setOtpSessionId] = useState('');
  const [loginOtpSessionId, setLoginOtpSessionId] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [loginEmailOtp, setLoginEmailOtp] = useState('');
  const [loginPhoneOtp, setLoginPhoneOtp] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const { login, signup } = useAuth();
  const bypassOtp = import.meta.env.VITE_BYPASS_OTP === 'true' || import.meta.env.VITE_BYPASS_OTP === '1';
  const [showKycRedirectNotice, setShowKycRedirectNotice] = useState(() => {
    try {
      return sessionStorage.getItem('drc_kyc_redirect_notice') === '1' ||
        !!(location.state && location.state.fromKycLogout);
    } catch {
      return !!(location.state && location.state.fromKycLogout);
    }
  });

  useEffect(() => {
    const fromStorage = (() => {
      try { return sessionStorage.getItem('drc_kyc_redirect_notice') === '1'; } catch { return false; }
    })();
    const fromState = location.state && location.state.fromKycLogout;
    if (fromStorage || fromState) {
      setShowKycRedirectNotice(true);
      try { sessionStorage.removeItem('drc_kyc_redirect_notice'); } catch (_) {}
      if (fromState) {
        navigate(location.pathname, { replace: true, state: {} });
      }
      const timer = setTimeout(() => setShowKycRedirectNotice(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [location, navigate]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (mode === 'login') {
        if (loginStep === 'credentials') {
          setOtpLoading(true);
          const otpResp = await api.requestLoginOtp({ email: formData.email, password: formData.password });
          const newSessionId = otpResp?.data?.otpSessionId;
          if (!newSessionId) {
            setError('Could not start OTP verification. Please check your credentials.');
            setOtpLoading(false);
            setLoading(false);
            return;
          }
          setLoginOtpSessionId(newSessionId);
          setLoginStep('otp');
          setSuccess(bypassOtp ? 'Enter the bypass OTP (123456) in both fields below, then click Verify OTP & Login.' : 'OTP sent to your email and phone. Please check your email and SMS to get the OTP codes.');
          setLoginEmailOtp('');
          setLoginPhoneOtp('');
          setOtpLoading(false);
          setLoading(false);
          return;
        }

        if (!loginOtpSessionId) {
          setError('OTP session missing. Please request OTP again.');
          setLoginStep('credentials');
          setLoading(false);
          return;
        }
        if (!loginEmailOtp || !loginPhoneOtp) {
          setError('Please enter both email OTP and phone OTP');
          setLoading(false);
          return;
        }

        setOtpLoading(true);
        const verifyResp = await api.verifyLoginOtp({ 
          otpSessionId: loginOtpSessionId, 
          emailOtp: String(loginEmailOtp ?? '').trim(),
          phoneOtp: String(loginPhoneOtp ?? '').trim(),
        });
        const fullyVerified = verifyResp?.data?.fullyVerified === true ||
          (bypassOtp && String(loginEmailOtp ?? '').trim() === '123456' && String(loginPhoneOtp ?? '').trim() === '123456' && verifyResp?.success);
        if (!fullyVerified) {
          setError('OTP verification failed. Please check OTPs and try again.');
          setOtpLoading(false);
          setLoading(false);
          return;
        }

        const result = await login(formData.email, formData.password, loginOtpSessionId, loginEmailOtp, loginPhoneOtp);
        if (result.success) {
          navigate('/', { replace: true });
        } else {
          setError(result.message || 'Login failed');
        }
        setOtpLoading(false);
      } else if (mode === 'signup') {
        if (formData.role === 'authority' && !formData.level) {
          setError('Authority users must select a level (L1 or L2)');
          setLoading(false);
          return;
        }

        if (!formData.phone || formData.phone.length !== 10 || !/^\d{10}$/.test(formData.phone)) {
          setError('Please enter a valid 10 digit mobile number');
          setLoading(false);
          return;
        }

        // Step 1: request OTP
        if (signupStep === 'details') {
          setOtpLoading(true);
          const otpResp = await api.requestSignupOtp({ email: formData.email, phone: formData.phone });
          const newSessionId = otpResp?.data?.otpSessionId;
          if (!newSessionId) {
            setError('Could not start OTP verification. Please try again.');
            setLoading(false);
            setOtpLoading(false);
            return;
          }
          setOtpSessionId(newSessionId);
          setSignupStep('otp');
          setSuccess(bypassOtp ? 'Enter the bypass OTP (123456) in both fields below, then click Verify OTP & Create Account.' : 'OTP sent to your email and phone. Please check your email and SMS to get the OTP codes.');
          setEmailOtp('');
          setPhoneOtp('');
          
          setOtpLoading(false);
          setLoading(false);
          return;
        }

        // Step 2: verify OTP then create account
        if (!otpSessionId) {
          setError('OTP session missing. Please request OTP again.');
          setSignupStep('details');
          setLoading(false);
          return;
        }
        if (!emailOtp || !phoneOtp) {
          setError('Please enter both email OTP and phone OTP');
          setLoading(false);
          return;
        }

        setOtpLoading(true);
        const verifyResp = await api.verifySignupOtp({ otpSessionId, emailOtp, phoneOtp });
        if (!verifyResp?.data?.fullyVerified) {
          setError('OTP verification failed. Please check OTPs and try again.');
          setOtpLoading(false);
          setLoading(false);
          return;
        }

        const signupData = {
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
          name: formData.name,
          role: formData.role,
          otpSessionId,
          ...(formData.role === 'authority' && { level: formData.level }),
        };

        const result = await signup(signupData);
        if (result.success) {
          setSuccess('Created successful');
          navigate('/profile?tab=kyc', { replace: true });
        } else {
          setError(result.message || 'Signup failed');
        }
        setOtpLoading(false);
      } else if (mode === 'forgot') {
        setSuccess('Password reset instructions have been sent to your email.');
        setTimeout(() => {
          setMode('login');
          setSuccess('');
        }, 3000);
      }
    } catch (err) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      email: '',
      password: '',
      name: '',
      role: 'citizen',
      level: '',
      phone: '',
    });
    setSignupStep('details');
    setLoginStep('credentials');
    setOtpSessionId('');
    setLoginOtpSessionId('');
    setEmailOtp('');
    setPhoneOtp('');
    setLoginEmailOtp('');
    setLoginPhoneOtp('');
    setError('');
    setSuccess('');
  };

  return (
    <div className="login-simple-page">
      <div className="login-simple-left">
        <div className="login-simple-card">
          {showKycRedirectNotice && (
            <div
              style={{
                marginBottom: '12px',
                padding: '10px 12px',
                borderRadius: '6px',
                backgroundColor: '#e0f2fe',
                border: '1px solid #38bdf8',
                color: '#0f172a',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              Wait a moment you are redirecting to login page.
            </div>
          )}
          <div className="login-simple-logo">DRC Marketplace</div>
          <div className="login-simple-title">Sign in</div>

          <div className="login-simple-toggle">
            <button
              className={mode === 'login' ? 'active' : ''}
              onClick={() => { setMode('login'); resetForm(); }}
            >
              Login
            </button>
            <button
              className={mode === 'signup' ? 'active' : ''}
              onClick={() => { setMode('signup'); resetForm(); }}
            >
              Create account
            </button>
          </div>

          <form className="login-simple-form" onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <>
                <div className="form-group">
                  <label htmlFor="name">Full Name</label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter your full name"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="role">Role</label>
                  <select
                    id="role"
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    required
                  >
                    <option value="citizen">Citizen</option>
                    <option value="developer">Developer</option>
                    <option value="authority">Authority</option>
                    <option value="registrar">Registrar</option>
                  </select>
                </div>

                {formData.role === 'authority' && (
                  <div className="form-group">
                    <label htmlFor="level">Authority Level</label>
                    <select
                      id="level"
                      name="level"
                      value={formData.level}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Level</option>
                      <option value="L1">Level 1 (L1)</option>
                      <option value="L2">Level 2 (L2)</option>
                    </select>
                  </div>
                )}

                <div className="form-group">
                  <label htmlFor="phone">Mobile Number *</label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setFormData({ ...formData, phone: val });
                      setError('');
                      setSuccess('');
                    }}
                    placeholder="Enter 10 digit mobile number"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    inputMode="numeric"
                    required
                    disabled={signupStep === 'otp'}
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
                disabled={mode === 'signup' && signupStep === 'otp'}
              />
            </div>

            {mode !== 'forgot' && (
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  required
                  minLength={8}
                  disabled={(mode === 'signup' && signupStep === 'otp') || (mode === 'login' && loginStep === 'otp')}
                />
              </div>
            )}

            {mode === 'login' && loginStep === 'otp' && (
              <>
                <div className="form-group">
                  <label htmlFor="loginEmailOtp">Email OTP *</label>
                  <input
                    id="loginEmailOtp"
                    name="loginEmailOtp"
                    type="text"
                    value={loginEmailOtp}
                    onChange={(e) => { setLoginEmailOtp(e.target.value); setError(''); setSuccess(''); }}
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
                    onChange={(e) => { setLoginPhoneOtp(e.target.value); setError(''); setSuccess(''); }}
                    placeholder="Enter 6-digit phone OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="button"
                  className="forgot-password-link"
                  style={{ width: '100%', marginBottom: '10px' }}
                  disabled={otpLoading}
                  onClick={async () => {
                    setError('');
                    setSuccess('');
                    setOtpLoading(true);
                    try {
                      const otpResp = await api.requestLoginOtp({ email: formData.email, password: formData.password });
                      const newSessionId = otpResp?.data?.otpSessionId;
                      if (newSessionId) {
                        setLoginOtpSessionId(newSessionId);
                        setSuccess('OTP resent successfully. Please check your email and SMS.');
                        setLoginEmailOtp('');
                        setLoginPhoneOtp('');
                      } else {
                        setError('Could not resend OTP. Please try again.');
                      }
                    } catch (err) {
                      setError(err.message || 'Could not resend OTP');
                    } finally {
                      setOtpLoading(false);
                    }
                  }}
                >
                  Resend OTP
                </button>
              </>
            )}

            {mode === 'signup' && signupStep === 'otp' && (
              <>
                <div className="form-group">
                  <label htmlFor="emailOtp">Email OTP *</label>
                  <input
                    id="emailOtp"
                    name="emailOtp"
                    type="text"
                    value={emailOtp}
                    onChange={(e) => { setEmailOtp(e.target.value); setError(''); setSuccess(''); }}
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
                    onChange={(e) => { setPhoneOtp(e.target.value); setError(''); setSuccess(''); }}
                    placeholder="Enter 6-digit phone OTP"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="button"
                  className="forgot-password-link"
                  style={{ width: '100%', marginBottom: '10px' }}
                  disabled={otpLoading}
                  onClick={async () => {
                    setError('');
                    setSuccess('');
                    setOtpLoading(true);
                    try {
                      const otpResp = await api.requestSignupOtp({ email: formData.email, phone: formData.phone });
                      const newSessionId = otpResp?.data?.otpSessionId;
                      if (newSessionId) {
                        setOtpSessionId(newSessionId);
                        setSuccess('OTP resent successfully. Please check your email and SMS.');
                        // Clear OTP inputs so user enters fresh codes
                        setEmailOtp('');
                        setPhoneOtp('');
                      } else {
                        setError('Could not resend OTP. Please try again.');
                      }
                    } catch (err) {
                      setError(err.message || 'Could not resend OTP');
                    } finally {
                      setOtpLoading(false);
                    }
                  }}
                >
                  Resend OTP
                </button>
              </>
            )}

            {mode === 'login' && (
              <div className="form-options">
                <label className="checkbox-label">
                  <input type="checkbox" />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => { setMode('forgot'); resetForm(); }}
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {mode === 'forgot' && (
              <div className="forgot-password-info">
                <p>Enter your email address and we'll send you instructions to reset your password.</p>
                <button
                  type="button"
                  className="back-to-login"
                  onClick={() => { setMode('login'); resetForm(); }}
                >
                  ← Back to Login
                </button>
              </div>
            )}

            <button type="submit" className="continue-btn" disabled={loading || otpLoading}>
              {loading || otpLoading
                ? 'Please wait...'
                : mode === 'login'
                  ? (loginStep === 'credentials' ? 'Send OTP' : 'Verify OTP & Login')
                  : mode === 'signup'
                    ? (signupStep === 'details' ? 'Send OTP' : 'Verify OTP & Create Account')
                    : 'Send Reset Link'}
            </button>
          </form>

          {error && <div className="simple-error">{error}</div>}
          {success && <div className="simple-success">{success}</div>}

          {mode === 'login' && (
            <>
              <div className="divider">
                <span>OR</span>
              </div>

              <div className="social-buttons">
                <button type="button" className="social-btn google">
                  <span>Continue with Google</span>
                </button>
                <button type="button" className="social-btn apple">
                  <span>Continue with Apple</span>
                </button>
                <button type="button" className="social-btn facebook">
                  <span>Continue with Facebook</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="login-simple-right">
        <img src={loginImage} alt="Login visual" />
      </div>
    </div>
  );
};

export default Login;
