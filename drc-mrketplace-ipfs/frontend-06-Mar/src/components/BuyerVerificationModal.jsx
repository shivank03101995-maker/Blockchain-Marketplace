import React, { useState, useEffect } from 'react'
import api from '../services/api'
import './ListDRCModal.css'

const BuyerVerificationModal = ({ isOpen, onClose, drcId, onSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)

  useEffect(() => {
    if (isOpen) {
      // Get current user from localStorage
      const currentUser = api.getUser()
      if (currentUser) {
        setUser(currentUser)
        // Pre-fill form with user data
        setFormData({
          name: currentUser.name || '',
          email: currentUser.email || ''
        })
      }
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (!formData.name.trim()) {
        throw new Error('Please enter your name')
      }

      if (!formData.email.trim()) {
        throw new Error('Please enter your email')
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(formData.email.trim())) {
        throw new Error('Please enter a valid email address')
      }

      const response = await api.verifyBuyer(drcId, formData.name.trim(), formData.email.trim())
      
      if (response?.success) {
        alert('Verification successful! You can now proceed with the purchase.')
        onSuccess()
        onClose()
      } else {
        throw new Error(response?.message || 'Verification failed')
      }
    } catch (err) {
      // Handle specific error messages from backend
      if (err.response?.data?.message) {
        setError(err.response.data.message)
      } else {
        setError(err.message || 'Failed to verify buyer details')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    // Clear error when user starts typing
    if (error) {
      setError('')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Verify Your Details</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div style={{ padding: '20px', color: '#666', fontSize: '14px', marginBottom: '20px' }}>
          <p style={{ marginBottom: '10px' }}>
            <strong>Double Verification Required</strong>
          </p>
          <p style={{ marginBottom: '10px' }}>
            Please verify your name and email address to proceed with the purchase. 
            These details must match your registered account information.
          </p>
          {user && (
            <p style={{ fontSize: '12px', color: '#888', fontStyle: 'italic' }}>
              Your registered account: <strong>{user.name}</strong> ({user.email})
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="list-form">
          {error && (
            <div style={{ 
              padding: '12px', 
              marginBottom: '20px', 
              backgroundColor: '#fee', 
              color: '#c33', 
              borderRadius: '4px',
              fontSize: '14px'
            }}>
              {error}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="name">Full Name *</label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Enter your full name"
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email Address *</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter your email address"
              required
              disabled={loading}
            />
          </div>

          <div className="form-actions">
            <button 
              type="button" 
              className="btn-secondary" 
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="btn-primary" 
              disabled={loading}
            >
              {loading ? 'Verifying...' : 'Verify & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default BuyerVerificationModal
