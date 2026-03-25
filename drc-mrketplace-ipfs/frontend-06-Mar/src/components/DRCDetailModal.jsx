import React from 'react'
import { getIPFSUrl } from '../config/ipfs'
import './ListDRCModal.css'

const DRCDetailModal = ({ isOpen, onClose, data, isSellCard }) => {
  if (!isOpen || !data) return null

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
    askingPrice,
    drcId,
    validTill,
    zone,
    drcIdPrice,
    postedTime,
    listingType,
    listingDuration,
    status,
    listedDate,
    views,
    inquiries,
  } = data

  const imageUrl = imageHash ? getIPFSUrl(imageHash) : null
  const cityState = [city, state].filter(Boolean).join(', ')

  const getListingTypeLabel = (type) => {
    switch (type) {
      case 'rent': return 'For Rent'
      case 'lease': return 'For Lease'
      default: return 'For Sale'
    }
  }

  const getStatusLabel = () => {
    if (isSellCard) return status || '—'
    switch (status) {
      case 'pending-purchase-approval': return '⏳ Pending Approval'
      case 'pending': return 'Pending Approval'
      case 'approved-l1': return 'L1 Approved'
      case 'approved-l2': return 'L2 Approved'
      case 'bought': return '✓ Bought'
      case 'sold': return 'Sold'
      case 'listed': return 'Available'
      default: return status || '—'
    }
  }

  const getStatusColor = () => {
    if (isSellCard) {
      switch (status) {
        case 'Active': return '#27AE60'
        case 'Pending': return '#F5A623'
        case 'Under Review': return '#3B82C4'
        default: return '#666'
      }
    }
    switch (status) {
      case 'pending-purchase-approval':
      case 'pending': return '#F5A623'
      case 'approved-l1': return '#3B82C4'
      case 'approved-l2':
      case 'bought':
      case 'listed': return '#27AE60'
      case 'sold': return '#E74C3C'
      default: return '#666'
    }
  }

  const displayPrice = isSellCard ? askingPrice : (headerPrice || price)

  const handleOpenMap = () => {
    let mapUrl = ''
    if (latitude && longitude) {
      mapUrl = `https://www.google.com/maps?q=${latitude},${longitude}`
    } else if (address || (location && city && state)) {
      const fullAddress = address || `${location}, ${city}, ${state}${pincode ? ' ' + pincode : ''}`
      mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`
    } else if (location && city) {
      mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location}, ${city}`)}`
    }
    if (mapUrl) window.open(mapUrl, '_blank')
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="detail-modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <h2>Property Details</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="detail-modal-body">
          {/* Property Image */}
          {imageUrl && (
            <div className="detail-modal-image">
              <img
                src={imageUrl}
                alt={`${drcId} property`}
                onError={(e) => { e.target.style.display = 'none' }}
              />
            </div>
          )}

          {/* Status & Listing Type row */}
          <div className="detail-modal-badges">
            <span
              className="detail-modal-status"
              style={{ backgroundColor: getStatusColor() }}
            >
              {getStatusLabel()}
            </span>
            {listingType && (
              <span className="detail-modal-listing-type">
                {getListingTypeLabel(listingType)}
                {listingDuration ? ` • ${listingDuration} months` : ''}
              </span>
            )}
          </div>

          {/* Price Section */}
          <div className="detail-modal-price-section">
            <span className="detail-modal-price-label">
              {isSellCard ? 'Asking Price' : 'Price'}
            </span>
            <span className="detail-modal-price-value">
              ₹ {displayPrice} {listingType === 'rent' || listingType === 'lease' ? '/month' : 'Lacs'}
            </span>
          </div>

          {/* Details Grid */}
          <div className="detail-modal-grid">
            <div className="detail-modal-item">
              <span className="detail-modal-label">DRC ID</span>
              <span className="detail-modal-val">{drcId || '—'}</span>
            </div>
            <div className="detail-modal-item">
              <span className="detail-modal-label">FSI Area</span>
              <span className="detail-modal-val">{fsiArea || '—'}</span>
            </div>
            <div className="detail-modal-item">
              <span className="detail-modal-label">Zone</span>
              <span className="detail-modal-val">{zone || zoneType || '—'}</span>
            </div>
            <div className="detail-modal-item">
              <span className="detail-modal-label">Valid Till</span>
              <span className="detail-modal-val">{validTill || '—'}</span>
            </div>

            {!isSellCard && owner && (
              <div className="detail-modal-item">
                <span className="detail-modal-label">Owner</span>
                <span className="detail-modal-val">{owner}</span>
              </div>
            )}

            {!isSellCard && drcIdPrice != null && (
              <div className="detail-modal-item">
                <span className="detail-modal-label">DRC Value</span>
                <span className="detail-modal-val">₹ {drcIdPrice} Lacs</span>
              </div>
            )}

            {isSellCard && listedDate && (
              <div className="detail-modal-item">
                <span className="detail-modal-label">Listed On</span>
                <span className="detail-modal-val">{listedDate}</span>
              </div>
            )}

            {isSellCard && (
              <>
                <div className="detail-modal-item">
                  <span className="detail-modal-label">Views</span>
                  <span className="detail-modal-val">{views ?? 0}</span>
                </div>
                <div className="detail-modal-item">
                  <span className="detail-modal-label">Inquiries</span>
                  <span className="detail-modal-val">{inquiries ?? 0}</span>
                </div>
              </>
            )}

            {postedTime && !isSellCard && (
              <div className="detail-modal-item">
                <span className="detail-modal-label">Posted</span>
                <span className="detail-modal-val">{postedTime}</span>
              </div>
            )}
          </div>

          {/* Location Section */}
          <div className="detail-modal-location-section">
            <h4 className="detail-modal-section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#3B82C4">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3" fill="white"/>
              </svg>
              Location
            </h4>
            <div className="detail-modal-location-info">
              {location && (
                <div className="detail-modal-loc-row">
                  <span className="detail-modal-label">Area</span>
                  <span className="detail-modal-val">{location}</span>
                </div>
              )}
              {cityState && (
                <div className="detail-modal-loc-row">
                  <span className="detail-modal-label">City, State</span>
                  <span className="detail-modal-val">{cityState}</span>
                </div>
              )}
              {address && (
                <div className="detail-modal-loc-row">
                  <span className="detail-modal-label">Address</span>
                  <span className="detail-modal-val">{address}</span>
                </div>
              )}
              {pincode && (
                <div className="detail-modal-loc-row">
                  <span className="detail-modal-label">Pincode</span>
                  <span className="detail-modal-val">{pincode}</span>
                </div>
              )}
              {latitude && longitude && (
                <div className="detail-modal-loc-row">
                  <span className="detail-modal-label">Coordinates</span>
                  <span className="detail-modal-val">
                    {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
                  </span>
                </div>
              )}
            </div>

            {/* Map button */}
            {(latitude || longitude || address || (location && city)) && (
              <button className="detail-modal-map-btn" onClick={handleOpenMap}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3" fill="#3B82C4"/>
                </svg>
                View on Google Maps
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="detail-modal-footer">
          <button className="detail-modal-close-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

export default DRCDetailModal
