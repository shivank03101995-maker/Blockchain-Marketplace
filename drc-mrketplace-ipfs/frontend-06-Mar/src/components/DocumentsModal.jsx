import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { getIPFSUrl } from '../config/ipfs'
import { generateCertificatePDF } from '../utils/pdfGenerator'
import './ListDRCModal.css'

const DocumentsModal = ({ isOpen, onClose }) => {
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(false)
  const [generatingPDF, setGeneratingPDF] = useState(null) // Track which document is generating PDF

  useEffect(() => {
    if (isOpen) {
      fetchDocuments()
    }
  }, [isOpen])

  const fetchDocuments = async () => {
    setLoading(true)
    try {
      // Fetch user's assets to show DRC documents
      const assetsResponse = await api.getMyAssets()
      if (assetsResponse.success && assetsResponse.data?.assets) {
        // Create document list from user's DRCs, including transfer certificates
        const drcDocuments = await Promise.all(
          assetsResponse.data.assets.map(async (asset) => {
            let transferCert = null;
            // Check if DRC has transfer certificate (either from asset or fetch it)
            if (asset.transferCertificate?.certificateId) {
              // Use existing transfer certificate data
              transferCert = asset.transferCertificate;
            } else {
              // Try to fetch certificate details from API
              try {
                const certResponse = await api.getCertificate(asset.drcId);
                if (certResponse.success && certResponse.data?.certificate) {
                  transferCert = certResponse.data.certificate;
                }
              } catch (error) {
                // Certificate might not exist yet, that's okay
                console.log(`No transfer certificate found for ${asset.drcId}`);
              }
            }
            
            // Determine certificate type and IPFS hash
            const hasTransferCert = transferCert && transferCert.certificateId;
            const ipfsHash = hasTransferCert ? transferCert.ipfsHash : asset.ipfsHash;
            
            return {
              id: asset.drcId,
              type: hasTransferCert ? 'Transfer Certificate' : 'DRC Certificate',
              title: hasTransferCert ? `Transfer Certificate - ${asset.drcId}` : `DRC Certificate - ${asset.drcId}`,
              description: `${asset.zone || 'Unknown'} Zone, ${asset.area || 0} sq.m, FSI: ${asset.fsi || 0}`,
              location: asset.location || 'Unknown',
              zone: asset.zone,
              area: asset.area,
              fsi: asset.fsi,
              status: asset.status,
              createdAt: asset.createdAt,
              ipfsHash: ipfsHash,
              documentHash: asset.documentHash || null,
              blockchainTxId: hasTransferCert ? transferCert.certificateTxId : asset.blockchainTxId,
              transferCertificate: transferCert,
              certificateId: transferCert?.certificateId,
            };
          })
        );
        setDocuments(drcDocuments)
      }
    } catch (error) {
      console.error('Error fetching documents:', error)
      setDocuments([]) // Set empty array on error
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = (doc) => {
    // Show detailed certificate information
    const certInfo = doc.transferCertificate 
      ? `
Transfer Certificate Details:
- Certificate ID: ${doc.certificateId || 'N/A'}
- DRC ID: ${doc.id}
- Zone: ${doc.zone || 'N/A'}
- Area: ${doc.area || 'N/A'} sq.m
- FSI: ${doc.fsi || 'N/A'}
- Location: ${doc.location || 'N/A'}
- Status: ${doc.status || 'N/A'}
- IPFS Hash: ${doc.ipfsHash || 'N/A'}
- Certificate TX ID: ${doc.blockchainTxId || 'N/A'}
- Generated: ${doc.transferCertificate.generatedAt ? new Date(doc.transferCertificate.generatedAt).toLocaleString() : 'N/A'}
- Created: ${doc.createdAt ? new Date(doc.createdAt).toLocaleString() : 'N/A'}
      `
      : `
DRC Certificate Details:
- DRC ID: ${doc.id}
- Zone: ${doc.zone || 'N/A'}
- Area: ${doc.area || 'N/A'} sq.m
- FSI: ${doc.fsi || 'N/A'}
- Location: ${doc.location || 'N/A'}
- Status: ${doc.status || 'N/A'}
- IPFS Hash: ${doc.ipfsHash || 'N/A'}
- Blockchain TX ID: ${doc.blockchainTxId || 'N/A'}
- Created: ${doc.createdAt ? new Date(doc.createdAt).toLocaleString() : 'N/A'}
      `;
    alert(certInfo)
  }

  const handleGeneratePDF = async (doc, e) => {
    e.preventDefault()
    e.stopPropagation()
    
    if (generatingPDF === doc.id) {
      return // Already generating
    }

    setGeneratingPDF(doc.id)
    
    try {
      // Fetch certificate details (includes amount + owner details) when available
      let certificateDetails = null
      if (doc.certificateId) {
        try {
          const certResponse = await api.getCertificate(doc.id)
          if (certResponse?.success && certResponse.data) {
            certificateDetails = certResponse.data
          }
        } catch (error) {
          console.warn('Could not fetch certificate details:', error)
          // Continue without certificate details
        }
      }

      // Fetch IPFS metadata if available
      let ipfsMetadata = null
      if (doc.ipfsHash && doc.ipfsHash !== 'QmNoHash') {
        try {
          ipfsMetadata = await api.getIPFSDocument(doc.ipfsHash)
        } catch (error) {
          console.warn('Could not fetch IPFS metadata:', error)
          // Continue without IPFS metadata
        }
      }

      const localUser = api.getUser?.() || null

      const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

      // Prepare certificate data for PDF
      const certificateData = {
        type: doc.type,
        drcId: doc.id,
        certificateId: certificateDetails?.certificate?.certificateId || doc.certificateId,
        zone: doc.zone,
        area: doc.area,
        fsi: doc.fsi,
        location: doc.location,
        status: doc.status,
        ipfsHash: doc.ipfsHash,
        // Use backend redirect endpoint so PDF doesn't reveal CID
        verificationUrl: `${apiBaseUrl}/api/drc/verify/${doc.id}`,
        blockchainTxId: doc.blockchainTxId,
        transferCertificate: certificateDetails?.certificate || doc.transferCertificate,
        purchasePrice: certificateDetails?.purchasePrice,
        previousOwner: certificateDetails?.previousOwner || (ipfsMetadata?.previousOwner ? { id: ipfsMetadata.previousOwner } : null),
        currentOwner: certificateDetails?.currentOwner || (localUser ? { name: localUser.name, email: localUser.email } : null) || (ipfsMetadata?.newOwner ? { id: ipfsMetadata.newOwner } : null),
        createdAt: doc.createdAt,
        ipfsMetadata: ipfsMetadata,
      }

      // Generate PDF
      await generateCertificatePDF(certificateData)
    } catch (error) {
      console.error('Error generating PDF:', error)
      alert('Failed to generate PDF. Please try again.')
    } finally {
      setGeneratingPDF(null)
    }
  }

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px' }}>
        <div className="modal-header">
          <h2>My Documents</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="list-form" style={{ maxHeight: '500px', overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>Loading documents...</div>
          ) : documents.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    padding: '16px',
                    border: '1px solid #e0e0e0',
                    borderRadius: '8px',
                    backgroundColor: '#f9f9f9'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '12px' }}>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: 0, fontSize: '16px', color: '#2C3E50', marginBottom: '4px' }}>
                        {doc.title}
                      </h3>
                      <p style={{ margin: 0, fontSize: '14px', color: '#666', marginBottom: '8px' }}>
                        {doc.description}
                      </p>
                      <div style={{ fontSize: '12px', color: '#888' }}>
                        <div><strong>Location:</strong> {doc.location}</div>
                        <div><strong>Status:</strong> <span style={{ 
                          color: doc.status === 'approved-l2' ? '#27AE60' : 
                                 doc.status === 'approved-l1' ? '#F5A623' : 
                                 doc.status === 'bought' ? '#27AE60' : 
                                 doc.status === 'sold' ? '#E74C3C' : '#666'
                        }}>{doc.status}</span></div>
                        {doc.certificateId && (
                          <div style={{ marginTop: '6px', padding: '6px', backgroundColor: '#E8F4FD', borderRadius: '4px', border: '1px solid #3B82C4' }}>
                            <div style={{ color: '#3B82C4', fontWeight: '600', marginBottom: '4px' }}>
                              📜 Transfer Certificate
                            </div>
                            <div style={{ fontSize: '11px' }}>
                              <strong>Certificate ID:</strong> {doc.certificateId}
                            </div>
                          </div>
                        )}
                        {doc.documentHash && getIPFSUrl(doc.documentHash) && (
                          <div style={{ marginTop: '6px', marginBottom: '6px' }}>
                            <a
                              href={getIPFSUrl(doc.documentHash)}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ fontSize: '12px', color: '#3B82C4', textDecoration: 'none' }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              📎 Supporting document (view on IPFS)
                            </a>
                          </div>
                        )}
                        {doc.ipfsHash && doc.ipfsHash !== 'QmNoHash' && getIPFSUrl(doc.ipfsHash) && (
                          <div style={{ marginTop: '6px' }}>
                            <div style={{ marginBottom: '4px' }}>
                              <strong>IPFS Hash:</strong> <code style={{ fontSize: '11px', backgroundColor: '#f0f0f0', padding: '2px 6px', borderRadius: '3px', fontFamily: 'monospace' }}>{doc.ipfsHash}</code>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                              <button
                                onClick={(e) => handleGeneratePDF(doc, e)}
                                disabled={generatingPDF === doc.id}
                                style={{ 
                                  padding: '4px 12px',
                                  color: '#fff',
                                  backgroundColor: generatingPDF === doc.id ? '#94a3b8' : '#3B82C4',
                                  border: 'none',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  fontWeight: '500',
                                  cursor: generatingPDF === doc.id ? 'not-allowed' : 'pointer',
                                  transition: 'background-color 0.2s',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                onMouseEnter={(e) => {
                                  if (generatingPDF !== doc.id) {
                                    e.target.style.backgroundColor = '#2c6fa3'
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  if (generatingPDF !== doc.id) {
                                    e.target.style.backgroundColor = '#3B82C4'
                                  }
                                }}
                              >
                                {generatingPDF === doc.id ? '⏳ Generating...' : '📄 Generate PDF'}
                              </button>
                              <a 
                                href={getIPFSUrl(doc.ipfsHash)}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ 
                                  display: 'inline-block',
                                  padding: '4px 12px',
                                  color: '#fff',
                                  backgroundColor: '#10b981',
                                  textDecoration: 'none',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  fontWeight: '500',
                                  transition: 'background-color 0.2s'
                                }}
                                onMouseEnter={(e) => e.target.style.backgroundColor = '#059669'}
                                onMouseLeave={(e) => e.target.style.backgroundColor = '#10b981'}
                                onClick={(e) => e.stopPropagation()}
                              >
                                🔗 View on IPFS
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDownload(doc)}
                      style={{
                        padding: '8px 16px',
                        backgroundColor: '#3B82C4',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: '500',
                        marginLeft: '12px'
                      }}
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="1.5" style={{ margin: '0 auto 16px' }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
              </svg>
              <p>No documents available</p>
              <p style={{ fontSize: '12px', marginTop: '8px' }}>Your DRC certificates will appear here</p>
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

export default DocumentsModal

