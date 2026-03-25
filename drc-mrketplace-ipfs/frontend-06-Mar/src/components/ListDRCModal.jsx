import React, { useState } from 'react'
import api from '../services/api'
import './ListDRCModal.css'

const ListDRCModal = ({ isOpen, onClose, drcId, onSuccess }) => {
  const [formData, setFormData] = useState({
    price: '',
    listingType: 'sell',
    duration: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const price = parseFloat(formData.price)
      if (!price || price <= 0) {
        throw new Error('Please enter a valid price')
      }

      if ((formData.listingType === 'rent' || formData.listingType === 'lease') && !formData.duration) {
        throw new Error('Please enter duration in months for rent/lease')
      }

      const duration = formData.duration ? parseInt(formData.duration) : null

      await api.listDRC(drcId, price, formData.listingType, duration)
      
      alert('DRC listed successfully!')
      onSuccess()
      onClose()
      setFormData({ price: '', listingType: 'sell', duration: '' })
    } catch (err) {
      setError(err.message || 'Failed to list DRC')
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
    // Clear duration when switching to sell
    if (name === 'listingType' && value === 'sell') {
      setFormData(prev => ({ ...prev, duration: '' }))
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>List DRC: {drcId}</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="list-form">
          <div className="form-group">
            <label htmlFor="listingType">Listing Type *</label>
            <select
              id="listingType"
              name="listingType"
              value={formData.listingType}
              onChange={handleChange}
              required
            >
              <option value="sell">For Sale</option>
              <option value="rent">For Rent</option>
              <option value="lease">For Lease</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="price">
              Price * {formData.listingType === 'sell' ? '(in Lacs)' : '(per month)'}
            </label>
            <input
              type="number"
              id="price"
              name="price"
              value={formData.price}
              onChange={handleChange}
              placeholder={formData.listingType === 'sell' ? 'e.g., 500' : 'e.g., 50000'}
              step="0.01"
              min="0"
              required
            />
          </div>

          {(formData.listingType === 'rent' || formData.listingType === 'lease') && (
            <div className="form-group">
              <label htmlFor="duration">Duration (months) *</label>
              <input
                type="number"
                id="duration"
                name="duration"
                value={formData.duration}
                onChange={handleChange}
                placeholder="e.g., 12"
                min="1"
                required
              />
            </div>
          )}

          {error && <div className="error-message">{error}</div>}

          <div className="form-actions">
            <button type="button" onClick={onClose} className="btn-cancel">
              Cancel
            </button>
            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Listing...' : 'List DRC'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default ListDRCModal

