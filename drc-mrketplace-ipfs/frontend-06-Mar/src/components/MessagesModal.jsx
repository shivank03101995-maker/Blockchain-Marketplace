import React, { useState, useEffect } from 'react'
import api from '../services/api'
import './ListDRCModal.css'

const MessagesModal = ({ isOpen, onClose }) => {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (isOpen) {
      fetchMessages()
    }
  }, [isOpen])

  const fetchMessages = async () => {
    setLoading(true)
    try {
      // Fetch user's assets to show inquiries
      const assetsResponse = await api.getMyAssets()
      if (assetsResponse.success && assetsResponse.data?.assets) {
        const listedAssets = assetsResponse.data.assets.filter(a => a.isListed)
        // Create mock messages from listed assets (in real app, this would come from API)
        const mockMessages = listedAssets.map(asset => ({
          id: asset.drcId,
          type: 'inquiry',
          title: `Inquiry about ${asset.drcId}`,
          message: `Someone is interested in your ${asset.listingType || 'sell'} listing: ${asset.drcId}`,
          timestamp: asset.listedAt || asset.createdAt,
          drcId: asset.drcId
        }))
        setMessages(mockMessages)
      }
    } catch (error) {
      console.error('Error fetching messages:', error)
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
        <div className="modal-header">
          <h2>Messages & Notifications</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="list-form" style={{ maxHeight: '500px', overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>Loading messages...</div>
          ) : messages.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    padding: '16px',
                    border: '1px solid #e0e0e0',
                    borderRadius: '8px',
                    backgroundColor: '#f9f9f9'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <h3 style={{ margin: 0, fontSize: '16px', color: '#2C3E50' }}>{msg.title}</h3>
                    <span style={{ fontSize: '12px', color: '#666' }}>
                      {msg.timestamp ? new Date(msg.timestamp).toLocaleDateString() : 'Recently'}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '14px', color: '#555' }}>{msg.message}</p>
                  {msg.drcId && (
                    <div style={{ marginTop: '8px', fontSize: '12px', color: '#3B82C4' }}>
                      DRC ID: {msg.drcId}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="1.5" style={{ margin: '0 auto 16px' }}>
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              <p>No messages yet</p>
              <p style={{ fontSize: '12px', marginTop: '8px' }}>You'll receive notifications about your DRC listings here</p>
            </div>
          )}
        </div>

        <div className="form-actions">
          <button type="button" onClick={onClose} className="btn-submit" style={{ width: '100%' }}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default MessagesModal

