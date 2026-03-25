import React, { useState } from 'react'
import api from '../services/api'
import BuyerVerificationModal from './BuyerVerificationModal'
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
      {/* Windows for left building */}
      <rect x="15" y="25" width="5" height="8" fill="#fff"/>
      <rect x="25" y="25" width="5" height="8" fill="#fff"/>
      <rect x="15" y="38" width="5" height="8" fill="#fff"/>
      <rect x="25" y="38" width="5" height="8" fill="#fff"/>
      <rect x="15" y="51" width="5" height="8" fill="#fff"/>
      <rect x="25" y="51" width="5" height="8" fill="#fff"/>
      {/* Windows for center building */}
      <rect x="45" y="12" width="6" height="10" fill="#fff"/>
      <rect x="57" y="12" width="6" height="10" fill="#fff"/>
      <rect x="45" y="27" width="6" height="10" fill="#fff"/>
      <rect x="57" y="27" width="6" height="10" fill="#fff"/>
      <rect x="45" y="42" width="6" height="10" fill="#fff"/>
      <rect x="57" y="42" width="6" height="10" fill="#fff"/>
      <rect x="45" y="57" width="6" height="10" fill="#fff"/>
      <rect x="57" y="57" width="6" height="10" fill="#fff"/>
      {/* Windows for right building */}
      <rect x="80" y="38" width="4" height="6" fill="#fff"/>
      <rect x="80" y="50" width="4" height="6" fill="#fff"/>
      <rect x="80" y="62" width="4" height="6" fill="#fff"/>
    </svg>
  )
}

const DRCCard = ({ data }) => {
  const {
    fsiArea,
    zoneType,
    location,
    city,
    state,
    address,
    pincode,
    latitude,
    longitude,
    imageHash,
    owner,
    price,
    headerPrice,
    drcId,
    validTill,
    validTill2,
    zone,
    drcIdPrice,
    postedTime,
    hasGallery,
    buildingColor,
    listingType,
    listingDuration,
    status
  } = data

  const [showVerificationModal, setShowVerificationModal] = useState(false)
  const [showDetailModal, setShowDetailModal] = useState(false)

  const handleOpenMap = () => {
    let mapUrl = '';
    
    if (latitude && longitude) {
      // Use coordinates if available
      mapUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
    } else if (address || (location && city && state)) {
      // Use address if coordinates not available
      const fullAddress = address || `${location}, ${city}, ${state}${pincode ? ' ' + pincode : ''}`;
      mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
    } else if (location && city) {
      // Fallback to location + city
      mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location}, ${city}`)}`;
    } else {
      alert('Location information not available for this DRC');
      return;
    }
    
    window.open(mapUrl, '_blank');
  }

  const getListingTypeLabel = (type) => {
    switch(type) {
      case 'rent': return 'For Rent'
      case 'lease': return 'For Lease'
      default: return 'For Sale'
    }
  }

  const getStatusInfo = () => {
    if (status === 'pending-purchase-approval') {
      return { text: '⏳ Pending Approval', color: '#F5A623' }
    }
    if (status === 'pending') {
      return { text: 'Pending Approval', color: '#F5A623' }
    }
    if (status === 'approved-l1') {
      return { text: 'L1 Approved', color: '#3B82C4' }
    }
    if (status === 'approved-l2') {
      return { text: 'L2 Approved', color: '#27AE60' }
    }
    if (status === 'bought') {
      return { text: '✓ Bought', color: '#27AE60' }
    }
    if (status === 'sold') {
      return { text: 'Sold', color: '#E74C3C' }
    }
    // Show "Available" for listed DRCs that are not owned by current user (Buy DRCs section)
    if (status === 'listed' && owner !== 'You') {
      return { text: 'Available', color: '#27AE60' }
    }
    return null
  }

  const statusInfo = getStatusInfo()
  const cityState = [city, state].filter(Boolean).join(', ')
  
  // Get image URL from IPFS if imageHash is available
  const imageUrl = imageHash ? getIPFSUrl(imageHash) : null
  const [imageError, setImageError] = useState(false)

  return (
    <div className="drc-card">
      {/* Top half with background.jpg watermark */}
      <div className="card-top-half">
        <img src={cardBg} alt="" className="card-watermark-img" />

      {/* Status Badge - Top Right */}
      {statusInfo && (
        <div className="card-status-badge" style={{ backgroundColor: statusInfo.color }}>
          {statusInfo.text}
        </div>
      )}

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
              borderTopLeftRadius: '8px',
              borderTopRightRadius: '8px',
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
              {pincode && <span style={{ marginLeft: '8px' }}>• {pincode}</span>}
            </div>
          )}
          {address && (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              marginTop: '4px', 
              fontSize: '12px', 
                color: '#222',
              paddingLeft: '20px'
            }}>
              <span>{address}</span>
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
            <span className="price-label">Price</span>
            <span className="price green">₹ {headerPrice} {listingType === 'rent' || listingType === 'lease' ? '/month' : 'Lacs'}</span>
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

      {/* Owner Info */}
      <div className="card-owner">
        <div className="owner-info">
          <span className="owner-label">Owned by:</span>
          <span className="owner-name"><strong>{owner}</strong></span>
        </div>
        <span className="owner-price">₹ {price} Lacs</span>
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

        {/* Map Section */}
        {(latitude || longitude || address || (location && city)) && (
          <div 
            className="map-section" 
            onClick={handleOpenMap}
            title="Click to open location in Google Maps"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#3B82C4" style={{ flexShrink: 0 }}>
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3" fill="white"/>
            </svg>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: '600', color: '#333', marginBottom: '2px' }}>
                View on Google Maps
              </div>
              <div style={{ fontSize: '11px', color: '#666', wordBreak: 'break-word' }}>
                {latitude && longitude 
                  ? `📍 ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
                  : address 
                    ? address.substring(0, 50) + (address.length > 50 ? '...' : '')
                    : `${location}${city ? ', ' + city : ''}${state ? ', ' + state : ''}`
                }
              </div>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#3B82C4" style={{ flexShrink: 0 }}>
              <path d="M8 5v14l11-7z"/>
            </svg>
          </div>
        )}

        <div className="card-footer">
          <div className="footer-left">
            <div className="drc-id-price">
              <span className="label">DRC Value: </span>
              <span className="value">₹ {drcIdPrice} Lacs</span>
            </div>
            <div className="posted-time">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <polyline points="12 6 12 12 16 14"/>
              </svg>
              <span>Posted {postedTime}</span>
            </div>
          </div>
          <button 
            className="view-btn"
            onClick={() => setShowDetailModal(true)}
          >
            VIEW
          </button>
          <button 
            className="buy-btn"
            disabled={status === 'pending-purchase-approval' || status === 'sold' || status === 'bought' || owner === 'You'}
            onClick={async () => {
              if (owner === 'You') {
                alert('You already own this DRC.')
                return
              }
              if (status === 'pending-purchase-approval') {
                alert('Purchase request is already pending approval. Please wait for authority approval.')
                return
              }
              if (status === 'sold') {
                alert('This DRC has already been sold.')
                return
              }
              // Show verification modal first
              setShowVerificationModal(true)
            }}
          >
            {owner === 'You' ? 'OWNED' :
             status === 'pending-purchase-approval' ? 'PENDING' : 
             status === 'sold' ? 'SOLD' : 
             status === 'bought' ? 'OWNED' :
             listingType === 'rent' ? 'RENT' : 
             listingType === 'lease' ? 'LEASE' : 'BUY'}
          </button>
        </div>
      </div>

      {/* Buyer Verification Modal */}
      <BuyerVerificationModal
        isOpen={showVerificationModal}
        onClose={() => setShowVerificationModal(false)}
        drcId={drcId}
        onSuccess={async () => {
          // After successful verification, proceed with purchase
          try {
            const response = await api.buyDRC(drcId)
            if (response?.success) {
              alert(response.message || 'Purchase request submitted. Waiting for authority approval.')
              window.location.reload()
            } else {
              alert('Error: ' + (response?.message || 'Unknown error'))
            }
          } catch (error) {
            // Handle verification required error
            if (error.response?.data?.code === 'VERIFICATION_REQUIRED') {
              // This shouldn't happen if verification was successful, but handle it gracefully
              alert('Verification required. Please verify your details again.')
            } else {
              alert('Error: ' + (error.message || 'Unknown error'))
            }
          }
        }}
      />

      {/* Property Detail Modal */}
      <DRCDetailModal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        data={data}
      />
    </div>
  )
}

export default DRCCard

