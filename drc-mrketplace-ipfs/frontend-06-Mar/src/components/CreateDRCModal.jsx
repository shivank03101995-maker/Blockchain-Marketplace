import React, { useState, useEffect, useRef, useCallback } from 'react'
import api from '../services/api'
import './ListDRCModal.css'

const INDIAN_STATES_AND_UTS = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry'
]

const CreateDRCModal = ({ isOpen, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    drcId: '',
    zone: 'Residential',
    fsi: '2.5',
    area: '1000',
    location: 'City Center',
    city: '',
    state: '',
    address: '',
    pincode: '',
    latitude: null,
    longitude: null,
  })
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const [imageHash, setImageHash] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [documentFile, setDocumentFile] = useState(null)
  const [documentHash, setDocumentHash] = useState(null)
  const [documentVerifiedOnIPFS, setDocumentVerifiedOnIPFS] = useState(false)
  const [uploadingDocument, setUploadingDocument] = useState(false)
  const [mapLoaded, setMapLoaded] = useState(false)
  const mapRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markerRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Initialize map when loaded and ref is ready
  const initializeMap = useCallback(() => {
    if (!mapRef.current) {
      console.log('Map ref not ready, retrying...');
      setTimeout(initializeMap, 100);
      return;
    }
    
    if (!window.google || !window.google.maps || !window.google.maps.Map) {
      console.log('Google Maps API not available, retrying...');
      setTimeout(initializeMap, 100);
      return;
    }

    try {
      const defaultCenter = { lat: 19.0760, lng: 72.8777 }; // Mumbai default
      const map = new window.google.maps.Map(mapRef.current, {
        center: defaultCenter,
        zoom: 12,
        disableDefaultUI: false,
      });

      mapInstanceRef.current = map;
      markerRef.current = new window.google.maps.Marker({
        map: map,
        draggable: true,
        position: defaultCenter,
      });

      // Update coordinates when marker is dragged
      markerRef.current.addListener('dragend', (e) => {
        const lat = e.latLng.lat();
        const lng = e.latLng.lng();
        setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
      });

      // Search box for address autocomplete (set up after a short delay to ensure input exists)
      setTimeout(() => {
        const input = document.getElementById('address-input');
        if (input && window.google.maps.places && window.google.maps.places.Autocomplete) {
          try {
            const autocomplete = new window.google.maps.places.Autocomplete(input);
            autocomplete.bindTo('bounds', map);
            autocomplete.addListener('place_changed', () => {
              const place = autocomplete.getPlace();
              if (place.geometry) {
                map.setCenter(place.geometry.location);
                map.setZoom(15);
                if (markerRef.current) {
                  markerRef.current.setPosition(place.geometry.location);
                  markerRef.current.setMap(map);
                }
                
                const lat = place.geometry.location.lat();
                const lng = place.geometry.location.lng();
                setFormData(prev => ({
                  ...prev,
                  latitude: lat,
                  longitude: lng,
                  address: place.formatted_address || prev.address,
                }));
              }
            });
          } catch (autocompleteError) {
            console.warn('Autocomplete setup failed:', autocompleteError);
          }
        }
      }, 500);
    } catch (mapError) {
      console.error('Map initialization error:', mapError);
      setMapLoaded(false);
    }
  }, []);

  // Load Google Maps script
  useEffect(() => {
    if (!isOpen) return;
    
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    
    // If no API key, show helpful message instead of trying to load
    if (!apiKey || apiKey === 'AIzaSyDummyKey') {
      console.warn('Google Maps API key not configured. Set VITE_GOOGLE_MAPS_API_KEY in .env file.');
      setMapLoaded(false);
      return;
    }
    
    // Check if Google Maps is already loaded
    if (window.google && window.google.maps) {
      setMapLoaded(true);
      setTimeout(initializeMap, 100);
      return;
    }

    // Check if script is already being loaded
    const existingScript = document.querySelector('script[src*="maps.googleapis.com"]');
    if (existingScript) {
      // Wait for existing script to load
      const checkLoaded = setInterval(() => {
        if (window.google && window.google.maps && window.google.maps.Map) {
          clearInterval(checkLoaded);
          setMapLoaded(true);
          setTimeout(() => {
            if (mapRef.current) {
              initializeMap();
            }
          }, 200);
        }
      }, 100);
      
      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkLoaded);
      }, 10000);
      
      return () => clearInterval(checkLoaded);
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    
    let loadTimeout;
    script.onload = () => {
      clearTimeout(loadTimeout);
      // Double check that Google Maps API is actually available
      if (window.google && window.google.maps && window.google.maps.Map) {
        setMapLoaded(true);
        setTimeout(() => {
          if (mapRef.current) {
            initializeMap();
          }
        }, 200);
      } else {
        console.error('Google Maps script loaded but API not available');
        setMapLoaded(false);
      }
    };
    
    script.onerror = () => {
      clearTimeout(loadTimeout);
      console.error('Google Maps API failed to load. Check your API key and ensure Maps JavaScript API and Places API are enabled.');
      setMapLoaded(false);
    };
    
    // Set timeout for script loading
    loadTimeout = setTimeout(() => {
      if (!mapLoaded) {
        console.warn('Google Maps script loading timeout');
        setMapLoaded(false);
      }
    }, 15000);
    
    document.head.appendChild(script);
    
    return () => {
      clearTimeout(loadTimeout);
    };
  }, [isOpen]);

  // Update map when coordinates change
  useEffect(() => {
    if (mapInstanceRef.current && markerRef.current && formData.latitude && formData.longitude) {
      const position = { lat: formData.latitude, lng: formData.longitude };
      markerRef.current.setPosition(position);
      mapInstanceRef.current.setCenter(position);
    }
  }, [formData.latitude, formData.longitude]);

  if (!isOpen) return null

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setError('Image size must be less than 10MB');
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
      setImageHash(null); // Reset hash when new image selected
    }
  };

  const handleUploadImage = async () => {
    if (!imageFile) return;
    
    setUploadingImage(true);
    setError('');
    try {
      const response = await api.uploadImageToIPFS(imageFile);
      if (response.success) {
        setImageHash(response.data.imageHash);
        alert('Image uploaded successfully!');
      }
    } catch (err) {
      setError('Failed to upload image: ' + (err.message || 'Unknown error'));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDocumentChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
      if (!allowed.includes(file.type)) {
        setError('Please select a PDF, Word, or text document');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setError('Document size should be less than 15MB');
        return;
      }
      setDocumentFile(file);
      setError('');
      setDocumentHash(null);
    }
  };

  const handleUploadDocument = async () => {
    if (!documentFile) return null;
    setUploadingDocument(true);
    setError('');
    try {
      const response = await api.uploadDocumentToIPFS(documentFile);
      if (response.success) {
        const hash = response.data.documentHash;
        const verified = response.data.verifiedOnIPFS === true;
        setDocumentHash(hash);
        setDocumentVerifiedOnIPFS(verified);
        alert(verified
          ? 'Document uploaded and verified on IPFS.'
          : 'Document uploaded. (IPFS verification pending – hash is valid.)');
        return hash;
      }
    } catch (err) {
      setError('Failed to upload document: ' + (err.message || 'Unknown error'));
    } finally {
      setUploadingDocument(false);
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    // Document is mandatory: must have uploaded a document before creating DRC
    if (!documentHash) {
      if (!documentFile) {
        setError('Supporting document is required. Please select and upload a document (PDF, Word, or text).')
        return
      }
      // Document selected but not uploaded yet – upload now (no option to skip)
      const finalDocumentHash = await handleUploadDocument()
      if (!finalDocumentHash) {
        setError('Document upload failed. Please try again.')
        return
      }
      setDocumentHash(finalDocumentHash)
      // Continue with submit using finalDocumentHash below (we need to pass it into drcData)
      const drcData = {
        drcId: formData.drcId || undefined,
        zone: formData.zone,
        fsi: parseFloat(formData.fsi),
        area: parseFloat(formData.area),
        location: formData.location,
        city: (formData.city || '').trim(),
        state: formData.state,
        address: (formData.address || '').trim(),
        pincode: (formData.pincode || '').trim(),
        latitude: formData.latitude || null,
        longitude: formData.longitude || null,
        imageHash: imageHash || null,
        documentHash: finalDocumentHash,
      }
      setLoading(true)
      try {
        await api.createTestDRC(drcData)
        alert('Test DRC created successfully!')
        onSuccess()
        onClose()
        setFormData({
          drcId: '', zone: 'Residential', fsi: '2.5', area: '1000', location: 'City Center',
          city: '', state: '', address: '', pincode: '', latitude: null, longitude: null,
        })
        setImageFile(null)
        setImagePreview(null)
        setImageHash(null)
        setDocumentFile(null)
        setDocumentHash(null)
        setDocumentVerifiedOnIPFS(false)
      } catch (err) {
        setError(err.message || 'Failed to create test DRC')
      } finally {
        setLoading(false)
      }
      return
    }

    // If image is selected but not uploaded, prompt user
    if (imageFile && !imageHash) {
      const upload = window.confirm('You have selected an image but not uploaded it. Upload now?');
      if (upload) {
        await handleUploadImage();
        if (!imageHash) return;
      } else {
        setError('Please upload the image or remove it before submitting');
        return;
      }
    }

    setLoading(true)

    try {
      const drcData = {
        drcId: formData.drcId || undefined, // Let backend generate if empty
        zone: formData.zone,
        fsi: parseFloat(formData.fsi),
        area: parseFloat(formData.area),
        location: formData.location,
        city: (formData.city || '').trim(),
        state: formData.state,
        address: (formData.address || '').trim(),
        pincode: (formData.pincode || '').trim(),
        latitude: formData.latitude || null,
        longitude: formData.longitude || null,
        imageHash: imageHash || null,
        documentHash: documentHash, // Required – already validated above
      }

      await api.createTestDRC(drcData)
      
      alert('Test DRC created successfully!')
      onSuccess()
      onClose()
      // Reset form
      setFormData({
        drcId: '',
        zone: 'Residential',
        fsi: '2.5',
        area: '1000',
        location: 'City Center',
        city: '',
        state: '',
        address: '',
        pincode: '',
        latitude: null,
        longitude: null,
      })
      setImageFile(null)
      setImagePreview(null)
      setImageHash(null)
      setDocumentFile(null)
      setDocumentHash(null)
      setDocumentVerifiedOnIPFS(false)
    } catch (err) {
      setError(err.message || 'Failed to create test DRC')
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
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Create Test DRC</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="list-form">
          <div className="form-group">
            <label htmlFor="drcId">DRC ID (optional - will be auto-generated if empty)</label>
            <input
              type="text"
              id="drcId"
              name="drcId"
              value={formData.drcId}
              onChange={handleChange}
              placeholder="e.g., DRC-001"
            />
          </div>

          <div className="form-group">
            <label htmlFor="zone">Zone *</label>
            <select
              id="zone"
              name="zone"
              value={formData.zone}
              onChange={handleChange}
              required
            >
              <option value="Residential">Residential</option>
              <option value="Commercial">Commercial</option>
              <option value="Industrial">Industrial</option>
              <option value="Mixed Use">Mixed Use</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="fsi">FSI *</label>
            <input
              type="number"
              id="fsi"
              name="fsi"
              value={formData.fsi}
              onChange={handleChange}
              placeholder="e.g., 2.5"
              step="0.1"
              min="0"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="area">Area (sq.m) *</label>
            <input
              type="number"
              id="area"
              name="area"
              value={formData.area}
              onChange={handleChange}
              placeholder="e.g., 1000"
              min="0"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="location">Location *</label>
            <input
              type="text"
              id="location"
              name="location"
              value={formData.location}
              onChange={handleChange}
              placeholder="e.g., City Center"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="city">City *</label>
            <input
              type="text"
              id="city"
              name="city"
              value={formData.city}
              onChange={handleChange}
              placeholder="e.g., Mumbai"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="state">State/UT *</label>
            <select
              id="state"
              name="state"
              value={formData.state}
              onChange={handleChange}
              required
            >
              <option value="" disabled>Select State/UT</option>
              {INDIAN_STATES_AND_UTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="address">Address</label>
            <input
              type="text"
              id="address-input"
              name="address"
              value={formData.address}
              onChange={handleChange}
              placeholder="Enter full address (Google Maps will autocomplete)"
            />
          </div>

          <div className="form-group">
            <label htmlFor="pincode">Pincode</label>
            <input
              type="text"
              id="pincode"
              name="pincode"
              value={formData.pincode}
              onChange={handleChange}
              placeholder="e.g., 400001"
              maxLength="6"
              pattern="[0-9]{6}"
            />
          </div>

          <div className="form-group">
            <label>Location on Map</label>
            <div style={{ marginBottom: '10px', fontSize: '12px', color: '#666' }}>
              {formData.latitude && formData.longitude ? (
                <span>Coordinates: {formData.latitude.toFixed(6)}, {formData.longitude.toFixed(6)}</span>
              ) : (
                <span>Drag marker or search address to set location</span>
              )}
            </div>
            <div style={{ position: 'relative', width: '100%', height: '300px' }}>
              <div 
                ref={mapRef} 
                style={{ 
                  width: '100%', 
                  height: '100%', 
                  border: '1px solid #ddd', 
                  borderRadius: '4px',
                  backgroundColor: '#f5f5f5'
                }}
              />
              {!mapLoaded && (
                <div style={{ 
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center', 
                  padding: '20px', 
                  color: '#999',
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  borderRadius: '4px',
                  zIndex: 10
                }}>
                  {!import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.VITE_GOOGLE_MAPS_API_KEY === 'AIzaSyDummyKey' ? (
                    <div>
                      <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#666' }}>Google Maps API Key Required</p>
                      <p style={{ margin: 0, fontSize: '11px' }}>Add VITE_GOOGLE_MAPS_API_KEY to <code style={{ background: '#eee', padding: '2px 4px', borderRadius: 2 }}>.env</code> in the frontend folder, then restart the dev server.</p>
                      <p style={{ margin: '10px 0 0 0', fontSize: '11px' }}>You can still create DRC without the map (use address, pincode, or leave coordinates blank).</p>
                    </div>
                  ) : (
                    <div>Loading map...</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="image">Property Image</label>
            <input
              type="file"
              id="image"
              accept="image/*"
              onChange={handleImageChange}
              style={{ marginBottom: '10px' }}
            />
            {imagePreview && (
              <div style={{ marginBottom: '10px' }}>
                <img 
                  src={imagePreview} 
                  alt="Preview" 
                  style={{ 
                    maxWidth: '100%', 
                    maxHeight: '200px', 
                    borderRadius: '4px',
                    border: '1px solid #ddd'
                  }} 
                />
                {!imageHash && (
                  <button
                    type="button"
                    onClick={handleUploadImage}
                    disabled={uploadingImage}
                    style={{
                      marginTop: '10px',
                      padding: '8px 16px',
                      backgroundColor: '#3B82C4',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: uploadingImage ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {uploadingImage ? 'Uploading...' : 'Upload to IPFS'}
                  </button>
                )}
                {imageHash && (
                  <div style={{ marginTop: '10px', fontSize: '12px', color: '#27AE60' }}>
                    ✓ Image uploaded (Hash: {imageHash.substring(0, 20)}...)
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="document">Supporting Document * (required)</label>
            <input
              type="file"
              id="document"
              accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleDocumentChange}
              style={{ marginBottom: '10px' }}
            />
            {documentFile && (
              <div style={{ marginBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: '#555' }}>
                  {documentFile.name} ({(documentFile.size / 1024).toFixed(1)} KB)
                </span>
                {!documentHash ? (
                  <button
                    type="button"
                    onClick={handleUploadDocument}
                    disabled={uploadingDocument}
                    style={{
                      marginLeft: '10px',
                      padding: '8px 16px',
                      backgroundColor: '#3B82C4',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: uploadingDocument ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {uploadingDocument ? 'Uploading...' : 'Upload to IPFS'}
                  </button>
                ) : (
                  <div style={{ marginTop: '8px', fontSize: '12px', color: '#27AE60' }}>
                    ✓ Document uploaded (Hash: {documentHash.substring(0, 20)}...)
                    {documentVerifiedOnIPFS && ' — verified on IPFS'}
                  </div>
                )}
              </div>
            )}
            {!documentHash && (
              <div style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
                PDF, Word or text. Max 15MB. You must upload before creating the DRC.
              </div>
            )}
          </div>

          {error && <div className="error-message">{error}</div>}

          <div className="form-actions">
            <button type="button" onClick={onClose} className="btn-cancel">
              Cancel
            </button>
            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Creating...' : 'Create DRC'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateDRCModal

