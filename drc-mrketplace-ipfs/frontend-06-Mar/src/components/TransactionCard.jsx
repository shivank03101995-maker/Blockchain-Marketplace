import React from 'react'

const TransactionCard = ({ data }) => {
  const {
    transactionId,
    drcId,
    fsiArea,
    zoneType,
    location,
    amount,
    date,
    time,
    type,
    status,
    counterparty,
    paymentMethod
  } = data

  const getStatusColor = (status) => {
    switch(status) {
      case 'Completed': return '#27AE60'
      case 'Pending': return '#F5A623'
      case 'Processing': return '#3B82C4'
      case 'Failed': return '#E74C3C'
      default: return '#666'
    }
  }

  const getTypeColor = (type) => {
    return type === 'Purchase' ? '#3B82C4' : '#27AE60'
  }

  return (
    <div className="transaction-card">
      <div className="transaction-header">
        <div className="transaction-type" style={{ backgroundColor: getTypeColor(type) }}>
          {type === 'Purchase' ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
              <path d="M19 14l-7 7m0 0l-7-7m7 7V3"/>
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
              <path d="M5 10l7-7m0 0l7 7m-7-7v18"/>
            </svg>
          )}
          <span>{type}</span>
        </div>
        <div className="transaction-status" style={{ color: getStatusColor(status) }}>
          <span className="status-dot" style={{ backgroundColor: getStatusColor(status) }}></span>
          {status}
        </div>
      </div>

      <div className="transaction-body">
        <div className="transaction-main">
          <div className="transaction-drc">
            <h4>{drcId}</h4>
            <p className="drc-details">{fsiArea} • {zoneType} – {location}</p>
          </div>
          <div className="transaction-amount">
            <span className="amount">₹ {amount} Lacs</span>
            <span className="payment-method">{paymentMethod}</span>
          </div>
        </div>

        <div className="transaction-details">
          <div className="detail-col">
            <div className="detail-label">Transaction ID</div>
            <div className="detail-value">{transactionId}</div>
          </div>
          <div className="detail-col">
            <div className="detail-label">{type === 'Purchase' ? 'Seller' : 'Buyer'}</div>
            <div className="detail-value">{counterparty}</div>
          </div>
          <div className="detail-col">
            <div className="detail-label">Date & Time</div>
            <div className="detail-value">{date} • {time}</div>
          </div>
        </div>
      </div>

      <div className="transaction-footer">
        <button className="view-details-btn">View Details</button>
        <button className="download-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Receipt
        </button>
      </div>
    </div>
  )
}

export default TransactionCard

