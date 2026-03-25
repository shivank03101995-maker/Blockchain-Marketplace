import React, { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const Header = ({ onMessagesClick, onDocumentsClick, onProfileClick }) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false)
      }
    }

    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [dropdownOpen])

  const toggleDropdown = () => {
    setDropdownOpen(!dropdownOpen)
  }

  const handleMyProfile = () => {
    setDropdownOpen(false)
    navigate('/profile')
  }

  const handleLogout = () => {
    setDropdownOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  const getUserDisplayName = () => {
    if (user?.name) return user.name
    if (user?.email) return user.email.split('@')[0]
    return 'User'
  }

  const getUserRole = () => {
    if (user?.role) {
      return user.role.charAt(0).toUpperCase() + user.role.slice(1)
    }
    return 'User'
  }

  return (
    <header className="header">
      <div className="header-left">
        <div className="logo-icon">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="4" fill="#4A90D9"/>
            <rect x="4" y="4" width="10" height="10" rx="1" fill="white"/>
            <rect x="18" y="4" width="10" height="10" rx="1" fill="white"/>
            <rect x="4" y="18" width="10" height="10" rx="1" fill="white"/>
            <rect x="18" y="18" width="10" height="10" rx="1" fill="white"/>
          </svg>
        </div>
        <h1 className="logo-text">DRC Marketplace</h1>
      </div>
      <div className="header-right">
        <span className="welcome-text">Welcome, {getUserDisplayName()} ({getUserRole()})</span>
        <div className="header-icons">
          <button className="icon-btn" title="Messages & Notifications" onClick={onMessagesClick}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              <circle cx="9" cy="10" r="1" fill="white"/>
              <circle cx="15" cy="10" r="1" fill="white"/>
            </svg>
          </button>
          <button className="icon-btn" title="Documents" onClick={onDocumentsClick}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
            </svg>
          </button>
          <div className="profile-dropdown-container" ref={dropdownRef}>
            <button 
              className={`icon-btn profile-btn ${dropdownOpen ? 'active' : ''}`} 
              title="Profile" 
              onClick={toggleDropdown}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                <circle cx="12" cy="8" r="4"/>
                <path d="M20 21a8 8 0 1 0-16 0"/>
              </svg>
            </button>
            {dropdownOpen && (
              <div className="profile-dropdown">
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
    </header>
  )
}

export default Header

