import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './DashboardHeader.css';

const DashboardHeader = ({ title, onNotificationsClick, onSettingsClick }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [notificationCount, setNotificationCount] = useState(0);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen]);

  // Fetch notification count (mock for now)
  useEffect(() => {
    // TODO: Replace with actual API call
    // For now, set a mock count
    setNotificationCount(0);
  }, []);

  const toggleDropdown = () => {
    setDropdownOpen(!dropdownOpen);
  };

  const handleMyProfile = () => {
    setDropdownOpen(false);
    navigate('/profile');
  };

  const handleLogout = () => {
    setDropdownOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const handleNotifications = () => {
    if (onNotificationsClick) {
      onNotificationsClick();
    } else {
      alert('Notifications feature coming soon!');
    }
  };

  const handleSettings = () => {
    if (onSettingsClick) {
      onSettingsClick();
    } else {
      alert('Settings feature coming soon!');
    }
  };

  const getUserDisplayName = () => {
    if (user?.name) return user.name;
    if (user?.email) return user.email.split('@')[0];
    return 'User';
  };

  const getUserRole = () => {
    if (user?.role) {
      const roleMap = {
        authority: `Authority ${user.level || ''}`,
        registrar: 'Registrar',
        citizen: 'Citizen',
        developer: 'Developer',
      };
      return roleMap[user.role] || user.role.charAt(0).toUpperCase() + user.role.slice(1);
    }
    return 'User';
  };

  return (
    <div 
      className="dashboard-header"
      style={{
        background: '#ffffff',
        padding: '20px 30px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        borderBottom: '3px solid #3B82C4',
        position: 'sticky',
        top: 0,
        zIndex: 1000,
        width: '100%',
        boxSizing: 'border-box',
        minHeight: '70px',
        margin: 0,
        visibility: 'visible',
        opacity: 1,
      }}
    >
      <div 
        className="dashboard-header-left"
        style={{
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <h1 style={{ margin: 0, fontSize: '24px', color: '#333', fontWeight: 600, whiteSpace: 'nowrap' }}>
          {title}
        </h1>
      </div>
      <div 
        className="dashboard-header-right"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '20px',
        }}
      >
        <span 
          className="welcome-text"
          style={{
            fontSize: '14px',
            color: '#666',
            fontWeight: 500,
          }}
        >
          Welcome, {getUserDisplayName()} ({getUserRole()})
        </span>
        <div 
          className="header-icons"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <button 
            className="icon-btn notification-btn" 
            title="Notifications" 
            onClick={handleNotifications}
            style={{
              background: '#3B82C4',
              border: 'none',
              color: 'white',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              position: 'relative',
              flexShrink: 0,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" style={{ display: 'block' }}>
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {notificationCount > 0 && (
              <span 
                className="notification-badge"
                style={{
                  position: 'absolute',
                  top: '-5px',
                  right: '-5px',
                  background: '#e74c3c',
                  color: 'white',
                  borderRadius: '50%',
                  width: '20px',
                  height: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  border: '2px solid white',
                }}
              >
                {notificationCount}
              </span>
            )}
          </button>
          <button 
            className="icon-btn" 
            title="Settings" 
            onClick={handleSettings}
            style={{
              background: '#3B82C4',
              border: 'none',
              color: 'white',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" style={{ display: 'block' }}>
              <circle cx="12" cy="12" r="3"/>
              <path d="M12 1v6m0 6v6m9-9h-6m-6 0H3m15.364 6.364l-4.243-4.243m-4.242 0L5.636 18.364m12.728 0l-4.243-4.243m-4.242 0L5.636 5.636"/>
            </svg>
          </button>
          <div 
            className="profile-dropdown-container" 
            ref={dropdownRef}
            style={{
              position: 'relative',
            }}
          >
            <button 
              className={`icon-btn profile-btn ${dropdownOpen ? 'active' : ''}`} 
              title="Profile" 
              onClick={toggleDropdown}
              style={{
                background: dropdownOpen ? '#2c6fa3' : '#3B82C4',
                border: 'none',
                color: 'white',
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="white" style={{ display: 'block' }}>
                <circle cx="12" cy="8" r="4"/>
                <path d="M20 21a8 8 0 1 0-16 0"/>
              </svg>
            </button>
            {dropdownOpen && (
              <div 
                className="profile-dropdown"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 10px)',
                  right: 0,
                  background: 'white',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  minWidth: '250px',
                  overflow: 'hidden',
                  zIndex: 1001,
                }}
              >
                <div className="dropdown-header">
                  <div className="user-info">
                    <div className="user-name">{getUserDisplayName()}</div>
                    <div className="user-email">{user?.email}</div>
                    <div className="user-role">{getUserRole()}</div>
                  </div>
                </div>
                <div className="dropdown-divider"></div>
                <button className="dropdown-item" onClick={handleMyProfile}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                    <circle cx="12" cy="7" r="4"/>
                  </svg>
                  <span>My Profile</span>
                </button>
                <button className="dropdown-item logout-item" onClick={handleLogout}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                    <polyline points="16 17 21 12 16 7"/>
                    <line x1="21" y1="12" x2="9" y2="12"/>
                  </svg>
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardHeader;

