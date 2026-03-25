import React, { useState } from 'react'
import api from '../services/api'
import DRCDetailModal from './DRCDetailModal'
import { getIPFSUrl } from '../config/ipfs'
import cardBg from '../assets/background.jpg'

const BuildingIcon = ({ color = 'blue' }) => {
  const colors = color === 'orange' 
    ? { primary: '#F5A623', secondary: '#E8941C' }
    : color === 'purple'
    ? { primary: '#9B59B6', secondary: '#8E44AD' }
    : color === 'green'
    ? { primary: '#27AE60', secondary: '#219a52' }
    : { primary: '#4A90D9', secondary: '#3B82C4' }
  
  return (
    <svg viewBox="0 0 100 80" className="building-svg">
      <rect x="10" y="20" width="25" height="60" fill={colors.primary}/>
      <rect x="40" y="5" width="30" height="75" fill={colors.secondary}/>
      <rect x="75" y="30" width="20" height="50" fill={colors.primary}/>
      <rect x="15" y="25" width="5" height="8" fill="#fff"/>
      <rect x="25" y="25" width="5" height="8" fill="#fff"/>
      <rect x="15" y="38" width="5" height="8" fill="#fff"/>
      <rect x="25" y="38" width="5" height="8" fill="#fff"/>
      <rect x="15" y="51" width="5" height="8" fill="#fff"/>
      <rect x="25" y="51" width="5" height="8" fill="#fff"/>
      <rect x="45" y="12" width="6" height="10" fill="#fff"/>
      <rect x="57" y="12" width="6" height="10" fill="#fff"/>
      <rect x="45" y="27" width="6" height="10" fill="#fff"/>
      <rect x="57" y="27" width="6" height="10" fill="#fff"/>
      <rect x="45" y="42" width="6" height="10" fill="#fff"/>
      <rect x="57" y="42" width="6" height="10" fill="#fff"/>
      <rect x="45" y="57" width="6" height="10" fill="#fff"/>
      <rect x="57" y="57" width="6" height="10" fill="#fff"/>
      <rect x="80" y="38" width="4" height="6" fill="#fff"/>
      <rect x="80" y="50" width="4" height="6" fill="#fff"/>
      <rect x="80" y="62" width="4" height="6" fill="#fff"/>
    </svg>
  )
}

const SellDRCCard = ({ data, onUpdate }) => {
  const {
    fsiArea,
    zoneType,
    location,
    city,
    state,
    askingPrice,
    drcId,
    validTill,
    status,
    listedDate,
    views,
    inquiries,
    buildingColor,
    listingType,
    listingDuration,
    imageHash
  } = data

  const [showDetailModal, setShowDetailModal] = useState(false)

  const cityState = [city, state].filter(Boolean).join(', ')
  
  // Get image URL from IPFS if imageHash is available
  const imageUrl = imageHash ? getIPFSUrl(imageHash) : null
  const [imageError, setImageError] = useState(false)

  const getListingTypeLabel = (type) => {
    switch(type) {
      case 'rent': return 'For Rent'
      case 'lease': return 'For Lease'
      default: return 'For Sale'
    }
  }

  const getStatusColor = (status) => {
    switch(status) {
      case 'Active': return '#27AE60'
      case 'Pending': return '#F5A623'
      case 'Under Review': return '#3B82C4'
      default: return '#666'
    }
  }

  return (
    <div className="drc-card sell-card">
      {/* Top half with background.jpg watermark */}
      <div className="card-top-half">
        <img src={cardBg} alt="" className="card-watermark-img" />

      {/* Status Badge - Top Right */}
      <div className="card-status-badge" style={{ backgroundColor: getStatusColor(status) }}>
        {status}
      </div>

      {/* Property Image Section */}
      {imageUrl && !imageError ? (
        <div className="drc-card-image">
          <img 
            src={imageUrl} 
            alt={`${drcId} property`}
            onError={() => setImageError(true)}
            style={{
              width: '100%',
              height: '200px',
              objectFit: 'cover',
            }}
          />
        </div>
      ) : null}

      {/* Card Header */}
      <div className="card-header" style={{ paddingTop: imageUrl && !imageError ? '24px' : '48px' }}>
        <div className="card-title-section">
          <h4 className="card-main-title">
            <span className="fsi-value">{fsiArea}</span> of{' '}
            <span className="highlight">Land</span>
          </h4>
          <div className="location">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#3B82C4">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3" fill="white"/>
            </svg>
            <span>{zoneType} – {location}</span>
          </div>
          {(city || state) && (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              marginTop: '4px', 
              fontSize: '13px', 
                color: '#222',
              paddingLeft: '20px'
            }}>
              <span>{cityState || `${city || ''}${city && state ? ', ' : ''}${state || ''}`}</span>
            </div>
          )}
          {listingType && (
            <div className="listing-type-badge">
              {getListingTypeLabel(listingType)}
              {listingDuration && ` • ${listingDuration} months`}
            </div>
          )}
        </div>
        <div className="card-price-section">
          <div className="price-wrapper">
            <span className="price-label">Asking Price</span>
            <span className="price green">₹ {askingPrice} {listingType === 'rent' || listingType === 'lease' ? '/month' : 'Lacs'}</span>
          </div>
          {/* Show BuildingIcon only if no image or image failed to load */}
          {(!imageUrl || imageError) && (
            <div className="building-icon">
              <BuildingIcon color={buildingColor} />
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Listing Info */}
      <div className="card-owner sell-status-bar">
        <div className="owner-info">
          <span className="owner-label">Listed on:</span>
          <span className="owner-name">{listedDate}</span>
        </div>
        <div className="listing-stats">
          <span className="stat-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#666">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
              <circle cx="12" cy="12" r="3" fill="white"/>
            </svg>
            {views} views
          </span>
          <span className="stat-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#666">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            {inquiries} inquiries
          </span>
        </div>
      </div>

      {/* Card Details */}
      <div className="card-details">
        <div className="detail-row">
          <div className="detail-item">
            <svg width="14" height="14" viewBox="0 0 24 24">
              <rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="#3B82C4" strokeWidth="2"/>
              <line x1="9" y1="3" x2="9" y2="21" stroke="#3B82C4" strokeWidth="2"/>
            </svg>
            <div className="detail-content">
              <span className="detail-label">DRC ID</span>
              <span className="detail-value">{drcId}</span>
            </div>
          </div>
          <div className="detail-item">
            <svg width="14" height="14" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="18" rx="2" fill="none" stroke="#3B82C4" strokeWidth="2"/>
              <line x1="16" y1="2" x2="16" y2="6" stroke="#3B82C4" strokeWidth="2"/>
              <line x1="8" y1="2" x2="8" y2="6" stroke="#3B82C4" strokeWidth="2"/>
              <line x1="3" y1="10" x2="21" y2="10" stroke="#3B82C4" strokeWidth="2"/>
            </svg>
            <div className="detail-content">
              <span className="detail-label">Valid till</span>
              <span className="detail-value">{validTill}</span>
            </div>
          </div>
        </div>

        <div className="card-footer sell-footer">
          <button 
            className="view-btn"
            onClick={() => setShowDetailModal(true)}
          >
            VIEW
          </button>
          <button 
            className="remove-btn" 
            onClick={async () => {
              if (window.confirm(`Are you sure you want to unlist ${drcId}?`)) {
                try {
                  await api.unlistDRC(drcId)
                  alert('DRC unlisted successfully')
                  if (onUpdate) {
                    onUpdate()
                  } else {
                    window.location.reload()
                  }
                } catch (error) {
                  alert('Error unlisting DRC: ' + (error.message || 'Unknown error'))
                }
              }
            }}
          >
            Remove
          </button>
        </div>
      </div>

      {/* Property Detail Modal */}
      <DRCDetailModal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        data={data}
        isSellCard
      />
    </div>
  )
}

export default SellDRCCard

