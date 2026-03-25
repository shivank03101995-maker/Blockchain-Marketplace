import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { getIPFSUrl } from '../config/ipfs';
import DashboardHeader from '../components/DashboardHeader';
import './Profile.css';

const Profile = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user: authUser, isAuthenticated, logout } = useAuth();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'kyc'

  // Open KYC tab when redirected with ?tab=kyc (e.g. after login when KYC not approved)
  useEffect(() => {
    if (searchParams.get('tab') === 'kyc') {
      setActiveTab('kyc');
    }
  }, [searchParams]);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    dateOfBirth: '',
    gender: '',
  });

  const [kycDocuments, setKycDocuments] = useState({
    identityProof: null,
    addressProof: null,
    panCard: null,
    aadhaarCard: null,
    additionalDocuments: [],
  });

  const [uploading, setUploading] = useState({});
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [kycRedirecting, setKycRedirecting] = useState(false);
  const [profilePictureFile, setProfilePictureFile] = useState(null);
  const [profilePicturePreview, setProfilePicturePreview] = useState(null);

  useEffect(() => {
    if (isAuthenticated && authUser) {
      fetchUserProfile();
    }
  }, [isAuthenticated, authUser]);

  const fetchUserProfile = async () => {
    try {
      setLoading(true);
      const response = await api.getCurrentUser();
      if (response.success && response.data?.user) {
        const userData = response.data.user;
        setUser(userData);
        setFormData({
          name: userData.name || '',
          phone: userData.phone || '',
          address: userData.profile?.address || '',
          city: userData.profile?.city || '',
          state: userData.profile?.state || '',
          pincode: userData.profile?.pincode || '',
          dateOfBirth: userData.profile?.dateOfBirth 
            ? new Date(userData.profile.dateOfBirth).toISOString().split('T')[0]
            : '',
          gender: userData.profile?.gender || '',
        });
        setKycDocuments({
          identityProof: userData.kyc?.documents?.identityProof || null,
          addressProof: userData.kyc?.documents?.addressProof || null,
          panCard: userData.kyc?.documents?.panCard || null,
          aadhaarCard: userData.kyc?.documents?.aadhaarCard || null,
          additionalDocuments: userData.kyc?.documents?.additionalDocuments || [],
        });
        if (userData.profile?.profilePicture) {
          setProfilePicturePreview(getIPFSUrl(userData.profile.profilePicture));
        }
      }
    } catch (error) {
      setError('Failed to load profile: ' + (error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
    setError('');
    setSuccess('');
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

      try {
      const profileData = {
        name: formData.name,
        phone: formData.phone,
        profile: {
          address: formData.address,
          city: formData.city,
          state: formData.state,
          pincode: formData.pincode,
          dateOfBirth: formData.dateOfBirth || null,
          gender: formData.gender || null,
        },
      };

      const response = await api.updateProfile(profileData);
      if (response.success) {
        setSuccess('Profile updated successfully!');
        setUser(response.data.user);
        // Update auth context
        api.setUser(response.data.user);
      } else {
        setError(response.message || 'Failed to update profile');
      }
    } catch (error) {
      setError('Failed to update profile: ' + (error.message || 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('Image size should be less than 5MB');
        return;
      }
      setProfilePictureFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePicturePreview(reader.result);
      };
      reader.readAsDataURL(file);
      setError('');
    }
  };

  const handleUploadProfilePicture = async () => {
    if (!profilePictureFile) return;

    setUploading({ ...uploading, picture: true });
    setError('');
    try {
      const response = await api.uploadProfilePicture(profilePictureFile);
      if (response.success) {
        setSuccess('Profile picture uploaded successfully!');
        setProfilePictureFile(null);
        await fetchUserProfile();
      }
    } catch (error) {
      setError('Failed to upload profile picture: ' + (error.message || 'Unknown error'));
    } finally {
      setUploading({ ...uploading, picture: false });
    }
  };

  const handleKycDocumentChange = (documentType, e) => {
    const file = e.target.files[0];
    if (file) {
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg', 
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      if (!allowedTypes.includes(file.type)) {
        setError('Invalid file type. Only PDF, Word, or image files are allowed');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError('File size should be less than 10MB');
        return;
      }
      handleUploadKycDocument(documentType, file);
      setError('');
    }
  };

  const handleUploadKycDocument = async (documentType, file, documentName = null) => {
    setUploading({ ...uploading, [documentType]: true });
    setError('');
    try {
      const response = await api.uploadKycDocument(file, documentType, documentName);
      if (response.success) {
        setSuccess(`${documentType} uploaded successfully!`);
        await fetchUserProfile();
      }
    } catch (error) {
      setError(`Failed to upload ${documentType}: ` + (error.message || 'Unknown error'));
    } finally {
      setUploading({ ...uploading, [documentType]: false });
    }
  };

  const handleUploadAdditionalDocument = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const documentName = prompt('Enter document name:');
    if (!documentName) {
      setError('Document name is required');
      return;
    }
    await handleUploadKycDocument('additional', file, documentName);
  };

  const allMandatoryKycDocumentsUploaded = () => {
    return !!(
      kycDocuments.identityProof &&
      kycDocuments.addressProof &&
      kycDocuments.panCard &&
      kycDocuments.aadhaarCard
    );
  };

  const handleSubmitKyc = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!allMandatoryKycDocumentsUploaded()) {
      setError('Please upload all mandatory documents (Identity Proof, Address Proof, PAN Card, Aadhaar Card) before submitting KYC.');
      return;
    }
    if (user?.kyc?.status && user.kyc.status !== 'pending') {
      setError(`KYC is already ${user.kyc.status}. Cannot submit again.`);
      return;
    }
    setSubmittingKyc(true);
    try {
      const response = await api.submitKyc();
      if (response.success) {
        setSuccess('KYC submitted successfully!');
        setKycRedirecting(true);
        try {
          sessionStorage.setItem('drc_kyc_redirect_notice', '1');
        } catch (_) {}
        setTimeout(() => {
          logout();
          navigate('/login', { replace: true, state: { fromKycLogout: true } });
        }, 3500);
        return;
      } else {
        setError(response.message || 'Failed to submit KYC');
        if (response.data?.missing?.length) {
          setError(`${response.message || 'Missing documents:'} ${response.data.missing.join(', ')}`);
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to submit KYC';
      const missing = err.response?.data?.data?.missing ?? err.response?.data?.missing;
      setError(missing?.length ? `${msg}: ${missing.join(', ')}` : msg);
    } finally {
      setSubmittingKyc(false);
    }
  };

  const getKycStatusColor = (status) => {
    const colors = {
      pending: '#F5A623',
      submitted: '#3B82C4',
      under_review: '#9B59B6',
      approved: '#27AE60',
      rejected: '#E74C3C',
    };
    return colors[status] || '#666';
  };

  const getKycStatusLabel = (status) => {
    const labels = {
      pending: 'Pending',
      submitted: 'Submitted',
      under_review: 'Under Review',
      approved: 'Approved',
      rejected: 'Rejected',
    };
    return labels[status] || status;
  };

  if (loading) {
    return (
      <div className="profile-page">
        <DashboardHeader title="My Profile" />
        <div className="profile-loading">
          <div>Loading profile...</div>
        </div>
      </div>
    );
  }

  if (kycRedirecting) {
    return (
      <div className="profile-page">
        <div className="profile-kyc-redirect-overlay">
          <div className="profile-kyc-redirect-card">
            <div className="profile-kyc-redirect-spinner" />
            <h3>KYC submitted successfully!</h3>
            <p>Redirecting to login page...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-page">
      <DashboardHeader title="My Profile" />
      <div className="profile-container">
        <button
          type="button"
          className="profile-back-btn"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          <span>Back</span>
        </button>
        <div className="profile-tabs">
          <button
            className={activeTab === 'profile' ? 'active' : ''}
            onClick={() => setActiveTab('profile')}
          >
            Profile Information
          </button>
          <button
            className={activeTab === 'kyc' ? 'active' : ''}
            onClick={() => setActiveTab('kyc')}
          >
            KYC Documents
            {user?.kyc?.status && (
              <span 
                className="kyc-status-badge"
                style={{ 
                  backgroundColor: getKycStatusColor(user.kyc.status),
                  marginLeft: '8px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  fontSize: '11px',
                  color: 'white',
                }}
              >
                {getKycStatusLabel(user.kyc.status)}
              </span>
            )}
          </button>
        </div>

        {error && <div className="profile-error">{error}</div>}
        {success && <div className="profile-success">{success}</div>}

        {activeTab === 'profile' && (
          <div className="pf-content">
            {/* Futuristic Background */}
            <div className="pf-bg-grid" />
            <div className="pf-bg-orb pf-bg-orb--1" />
            <div className="pf-bg-orb pf-bg-orb--2" />

            {/* Profile Picture Card */}
            <div className="pf-card pf-card--avatar" style={{ animationDelay: '0s' }}>
              <div className="pf-card__header">
                <div className="pf-card__icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                </div>
                <h3 className="pf-card__title">Profile Picture</h3>
              </div>
              <div className="pf-avatar-section">
                <div className="pf-avatar-ring">
                  <div className="pf-avatar-ring__glow" />
                  <div className="pf-avatar-preview">
                    {profilePicturePreview ? (
                      <img src={profilePicturePreview} alt="Profile" />
                    ) : (
                      <div className="pf-avatar-placeholder">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                          <circle cx="12" cy="7" r="4"/>
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
                <div className="pf-avatar-actions">
                  <input
                    type="file"
                    id="profilePicture"
                    accept="image/*"
                    onChange={handleProfilePictureChange}
                    style={{ display: 'none' }}
                  />
                  <label htmlFor="profilePicture" className="pf-btn pf-btn--outline">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                    Choose Picture
                  </label>
                  {profilePictureFile && (
                    <button
                      onClick={handleUploadProfilePicture}
                      disabled={uploading.picture}
                      className="pf-btn pf-btn--primary"
                    >
                      {uploading.picture ? (
                        <><span className="pf-spinner" /> Uploading...</>
                      ) : (
                        <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg> Upload</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Personal Information Card */}
            <div className="pf-card" style={{ animationDelay: '0.1s' }}>
              <div className="pf-card__header">
                <div className="pf-card__icon-wrap">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </div>
                <h3 className="pf-card__title">Personal Information</h3>
                <span className="pf-card__badge">Editable</span>
              </div>
              <form onSubmit={handleProfileSubmit} className="pf-form">
                <div className="pf-form__grid pf-form__grid--2">
                  <div className="pf-field">
                    <label htmlFor="name" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      Full Name <span className="pf-field__required">*</span>
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="pf-field__input"
                      placeholder="Enter your full name"
                    />
                  </div>

                  <div className="pf-field">
                    <label htmlFor="email" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                      Email
                      <span className="pf-field__locked">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                      </span>
                    </label>
                    <input
                      type="email"
                      id="email"
                      value={user?.email || ''}
                      disabled
                      className="pf-field__input pf-field__input--locked"
                    />
                  </div>
                </div>

                <div className="pf-form__grid pf-form__grid--2">
                  <div className="pf-field">
                    <label htmlFor="phone" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      className="pf-field__input"
                      placeholder="Enter phone number"
                    />
                  </div>

                  <div className="pf-field">
                    <label htmlFor="role" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                      Role
                      <span className="pf-field__locked">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                      </span>
                    </label>
                    <input
                      type="text"
                      id="role"
                      value={user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : ''}
                      disabled
                      className="pf-field__input pf-field__input--locked"
                    />
                  </div>
                </div>

                <div className="pf-field">
                  <label htmlFor="address" className="pf-field__label">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    Address
                  </label>
                  <textarea
                    id="address"
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    rows="3"
                    className="pf-field__input pf-field__input--textarea"
                    placeholder="Enter your address"
                  />
                </div>

                <div className="pf-form__grid pf-form__grid--3">
                  <div className="pf-field">
                    <label htmlFor="city" className="pf-field__label">City</label>
                    <input
                      type="text"
                      id="city"
                      name="city"
                      value={formData.city}
                      onChange={handleChange}
                      className="pf-field__input"
                      placeholder="City"
                    />
                  </div>

                  <div className="pf-field">
                    <label htmlFor="state" className="pf-field__label">State</label>
                    <input
                      type="text"
                      id="state"
                      name="state"
                      value={formData.state}
                      onChange={handleChange}
                      className="pf-field__input"
                      placeholder="State"
                    />
                  </div>

                  <div className="pf-field">
                    <label htmlFor="pincode" className="pf-field__label">Pincode</label>
                    <input
                      type="text"
                      id="pincode"
                      name="pincode"
                      value={formData.pincode}
                      onChange={handleChange}
                      maxLength="6"
                      className="pf-field__input"
                      placeholder="000000"
                    />
                  </div>
                </div>

                <div className="pf-form__grid pf-form__grid--2">
                  <div className="pf-field">
                    <label htmlFor="dateOfBirth" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      id="dateOfBirth"
                      name="dateOfBirth"
                      value={formData.dateOfBirth}
                      onChange={handleChange}
                      className="pf-field__input"
                    />
                  </div>

                  <div className="pf-field">
                    <label htmlFor="gender" className="pf-field__label">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>
                      Gender
                    </label>
                    <select
                      id="gender"
                      name="gender"
                      value={formData.gender}
                      onChange={handleChange}
                      className="pf-field__input pf-field__input--select"
                    >
                      <option value="">Select</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div className="pf-form__actions">
                  <button type="submit" className="pf-btn pf-btn--save" disabled={saving}>
                    {saving ? (
                      <><span className="pf-spinner" /> Saving...</>
                    ) : (
                      <><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg> Save Changes</>
                    )}
                  </button>
                  <div className="pf-form__secure-note">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                    <span>Your data is securely stored and encrypted.</span>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {activeTab === 'kyc' && (
          <div className="kyc-page">
            {/* Futuristic Background */}
            <div className="kyc-bg-grid" />
            <div className="kyc-bg-orb kyc-bg-orb--1" />
            <div className="kyc-bg-orb kyc-bg-orb--2" />
            <div className="kyc-bg-orb kyc-bg-orb--3" />

            {/* Status Banner */}
            <div className={`kyc-banner kyc-banner--${user?.kyc?.status || 'pending'}`} style={{ animationDelay: '0s' }}>
              <div className="kyc-banner__icon">
                <div className="kyc-banner__icon-ring" />
                {user?.kyc?.status === 'approved' ? (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                ) : user?.kyc?.status === 'rejected' ? (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                ) : user?.kyc?.status === 'submitted' || user?.kyc?.status === 'under_review' ? (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                ) : (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                )}
              </div>
              <div className="kyc-banner__content">
                <h3 className="kyc-banner__title">
                  KYC Verification — {getKycStatusLabel(user?.kyc?.status || 'pending')}
                </h3>
                <p className="kyc-banner__desc">
                  {user?.kyc?.status === 'approved'
                    ? 'Your identity has been verified. You can now access all marketplace features.'
                    : user?.kyc?.status === 'rejected'
                    ? 'Your KYC was rejected. Please re-upload correct documents and submit again.'
                    : user?.kyc?.status === 'submitted' || user?.kyc?.status === 'under_review'
                    ? 'Your documents are being reviewed. This usually takes 1-2 business days.'
                    : 'Complete your KYC by uploading all required documents below.'}
                </p>
                {user?.kyc?.rejectionReason && (
                  <div className="kyc-banner__reason">
                    <strong>Reason:</strong> {user.kyc.rejectionReason}
                  </div>
                )}
              </div>
            </div>

            {/* Progress Tracker */}
            <div className="kyc-progress">
              <div className="kyc-progress__bar">
                <div
                  className="kyc-progress__fill"
                  style={{
                    width: `${(
                      [kycDocuments.identityProof, kycDocuments.addressProof, kycDocuments.panCard, kycDocuments.aadhaarCard]
                        .filter(Boolean).length / 4
                    ) * 100}%`,
                  }}
                />
              </div>
              <span className="kyc-progress__text">
                {[kycDocuments.identityProof, kycDocuments.addressProof, kycDocuments.panCard, kycDocuments.aadhaarCard].filter(Boolean).length} of 4 documents uploaded
              </span>
            </div>

            {/* Document Upload Grid */}
            <div className="kyc-docs-grid">
              {[
                { key: 'identityProof', label: 'Identity Proof', desc: 'Aadhaar / Passport / Driving License', step: '01', icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
                )},
                { key: 'addressProof', label: 'Address Proof', desc: 'Utility Bill / Bank Statement', step: '02', icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                )},
                { key: 'panCard', label: 'PAN Card', desc: 'Permanent Account Number Card', step: '03', icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="6" y1="8" x2="6.01" y2="8"/><line x1="10" y1="8" x2="18" y2="8"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="16" x2="14" y2="16"/></svg>
                )},
                { key: 'aadhaarCard', label: 'Aadhaar Card', desc: 'Unique Identification Number', step: '04', icon: (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                )},
              ].map((doc, idx) => (
                <div key={doc.key} className={`kyc-doc-card ${kycDocuments[doc.key] ? 'kyc-doc-card--done' : ''}`} style={{ animationDelay: `${0.1 * (idx + 1)}s` }}>
                  <span className="kyc-doc-card__step">{doc.step}</span>
                  <div className="kyc-doc-card__header">
                    <div className="kyc-doc-card__icon">{doc.icon}</div>
                    {kycDocuments[doc.key] ? (
                      <span className="kyc-doc-card__check">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#27AE60" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                      </span>
                    ) : (
                      <span className="kyc-doc-card__pending-dot" />
                    )}
                  </div>
                  <h4 className="kyc-doc-card__title">{doc.label} <span className="required-star">*</span></h4>
                  <p className="kyc-doc-card__desc">{doc.desc}</p>
                  <div className="kyc-doc-card__action">
                    {kycDocuments[doc.key] ? (
                      <div className="kyc-doc-card__uploaded">
                        <a
                          href={getIPFSUrl(kycDocuments[doc.key])}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="kyc-btn kyc-btn--view"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                          View
                        </a>
                        <label htmlFor={`replace-${doc.key}`} className="kyc-btn kyc-btn--replace">
                          {uploading[doc.key] ? 'Uploading...' : 'Replace'}
                        </label>
                        <input
                          type="file"
                          id={`replace-${doc.key}`}
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          onChange={(e) => handleKycDocumentChange(doc.key, e)}
                          style={{ display: 'none' }}
                        />
                      </div>
                    ) : (
                      <label htmlFor={doc.key} className="kyc-doc-card__dropzone">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#999" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <span>{uploading[doc.key] ? 'Uploading...' : 'Click to upload'}</span>
                        <small>PDF, JPG, PNG or DOC (max 10MB)</small>
                        <input
                          type="file"
                          id={doc.key}
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          onChange={(e) => handleKycDocumentChange(doc.key, e)}
                          style={{ display: 'none' }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Additional Documents */}
            <div className="kyc-additional">
              <div className="kyc-additional__header">
                <h4>Additional Documents</h4>
                <span className="kyc-additional__tag">Optional</span>
              </div>
              {kycDocuments.additionalDocuments.length > 0 && (
                <div className="kyc-additional__list">
                  {kycDocuments.additionalDocuments.map((doc, index) => (
                    <div key={index} className="kyc-additional__item">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3B82C4" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                      <span>{doc.name}</span>
                      <a
                        href={getIPFSUrl(doc.ipfsHash)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="kyc-btn kyc-btn--view kyc-btn--sm"
                      >
                        View
                      </a>
                    </div>
                  ))}
                </div>
              )}
              <label htmlFor="additionalDocument" className="kyc-btn kyc-btn--outline">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                {uploading.additional ? 'Uploading...' : 'Add Document'}
              </label>
              <input
                type="file"
                id="additionalDocument"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                onChange={handleUploadAdditionalDocument}
                style={{ display: 'none' }}
              />
            </div>

            {/* Submit Section */}
            <div className="kyc-submit">
              <div className="kyc-submit__info">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3B82C4" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Documents are encrypted and stored securely on IPFS.</span>
              </div>
              <button
                type="button"
                className="kyc-btn kyc-btn--submit"
                onClick={handleSubmitKyc}
                disabled={
                  submittingKyc ||
                  user?.kyc?.status !== 'pending' ||
                  !allMandatoryKycDocumentsUploaded()
                }
              >
                {submittingKyc ? (
                  <>
                    <span className="kyc-spinner" /> Submitting...
                  </>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                    Submit KYC for Review
                  </>
                )}
              </button>
              {user?.kyc?.status === 'pending' && !allMandatoryKycDocumentsUploaded() && (
                <p className="kyc-submit__hint">Upload all 4 mandatory documents to enable submission.</p>
              )}
              {user?.kyc?.status && user.kyc.status !== 'pending' && (
                <p className="kyc-submit__hint">
                  Current status: <strong>{getKycStatusLabel(user.kyc.status)}</strong>. Submission is only allowed when status is Pending.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;
