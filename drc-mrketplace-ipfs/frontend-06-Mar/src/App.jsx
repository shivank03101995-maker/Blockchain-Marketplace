 import { useState, useEffect, useMemo, useRef } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Header from './components/Header'
import Navigation from './components/Navigation'
import Sidebar from './components/Sidebar'
import DRCCard from './components/DRCCard'
import SellDRCCard from './components/SellDRCCard'
import TransactionCard from './components/TransactionCard'
import ListDRCModal from './components/ListDRCModal'
import ResaleModal from './components/ResaleModal'
import CreateDRCModal from './components/CreateDRCModal'
import MessagesModal from './components/MessagesModal'
import DocumentsModal from './components/DocumentsModal'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import AuthorityDashboard from './pages/AuthorityDashboard'
import RegistrarDashboard from './pages/RegistrarDashboard'
import Profile from './pages/Profile'
import api from './services/api'
import backgroundImage from './assets/background.jpg'
import buyHomeImage from './assets/buy-a-home.webp'
import sellHomeImage from './assets/sell-a-home.webp'
import rentHomeImage from './assets/rent-a-home.webp'
import './App.css'

const SESSION_KEY_BUYER = 'drc_session_buyer'
const SESSION_KEY_SELLER = 'drc_session_seller'

function getStoredSession(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated, user, loading: authLoading } = useAuth()
  const [activeTab, setActiveTab] = useState('Overview')
  const [buyListings, setBuyListings] = useState([])
  const [sellListings, setSellListings] = useState([])
  const [myAssets, setMyAssets] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedListingType, setSelectedListingType] = useState('all')
  const [priceLimit, setPriceLimit] = useState(null) // slider value: "up to" price
  const [buySortBy, setBuySortBy] = useState('date')
  const [buyZoneFilter, setBuyZoneFilter] = useState('all')
  const [buyLocationFilter, setBuyLocationFilter] = useState({ city: '', pincode: '', areaMin: '', areaMax: '' })
  const [buyLocationInputs, setBuyLocationInputs] = useState({ city: '', pincode: '', areaMin: '', areaMax: '' })
  const [sellSortBy, setSellSortBy] = useState('date')
  const [sellZoneFilter, setSellZoneFilter] = useState('all')
  const [sellStatusFilter, setSellStatusFilter] = useState('all')
  const [mySortBy, setMySortBy] = useState('date')
  const [myZoneFilter, setMyZoneFilter] = useState('all')
  const [listModalOpen, setListModalOpen] = useState(false)
  const [resaleModalOpen, setResaleModalOpen] = useState(false)
  const [selectedDrcId, setSelectedDrcId] = useState(null)
  const [selectedResaleDrcId, setSelectedResaleDrcId] = useState(null)
  const [selectedResalePrice, setSelectedResalePrice] = useState(null)
  const [createDrcModalOpen, setCreateDrcModalOpen] = useState(false)
  const [messagesModalOpen, setMessagesModalOpen] = useState(false)
  const [documentsModalOpen, setDocumentsModalOpen] = useState(false)
  // Buyer/Seller session role: asked on each login for citizen/developer; cleared on logout
  const [marketplaceRole, setMarketplaceRole] = useState(() => {
    try {
      const r = sessionStorage.getItem('drc_marketplace_role')
      return (r === 'buyer' || r === 'seller') ? r : null
    } catch {
      return null
    }
  })

  const isMarketplaceUser = user && (user.role === 'citizen' || user.role === 'developer')
  const kycStatus = user?.kyc?.status || 'pending'
  const kycApproved = kycStatus === 'approved'
  const kycCanAccessMarketplace = kycStatus !== 'pending' && kycStatus !== 'rejected'
  const visibleTabs = useMemo(() => {
    if (!marketplaceRole) return ['Overview', 'Buy DRCs', 'Sell DRCs', 'My DRCs', 'Transactions']
    if (marketplaceRole === 'buyer') return ['Overview', 'Buy DRCs', 'My DRCs', 'Transactions']
    return ['Overview', 'Sell DRCs', 'My DRCs', 'Transactions']
  }, [marketplaceRole])
  const showRoleModal = isMarketplaceUser && kycCanAccessMarketplace && !marketplaceRole
  const restoredSessionFor = useRef(null)

  const applyBuyerSession = (s) => {
    if (!s) return
    const buyerTabs = ['Overview', 'Buy DRCs', 'My DRCs', 'Transactions']
    if (s.activeTab && buyerTabs.includes(s.activeTab)) setActiveTab(s.activeTab)
    if (s.selectedListingType) setSelectedListingType(s.selectedListingType)
    if (s.buySortBy) setBuySortBy(s.buySortBy)
    if (s.buyZoneFilter) setBuyZoneFilter(s.buyZoneFilter)
    if (s.buyLocationFilter && typeof s.buyLocationFilter === 'object') setBuyLocationFilter(s.buyLocationFilter)
    if (s.buyLocationInputs && typeof s.buyLocationInputs === 'object') setBuyLocationInputs(s.buyLocationInputs)
  }

  const applySellerSession = (s) => {
    if (!s) return
    const sellerTabs = ['Overview', 'Sell DRCs', 'My DRCs', 'Transactions']
    if (s.activeTab && sellerTabs.includes(s.activeTab)) setActiveTab(s.activeTab)
    if (s.sellSortBy) setSellSortBy(s.sellSortBy)
    if (s.sellZoneFilter) setSellZoneFilter(s.sellZoneFilter)
    if (s.sellStatusFilter) setSellStatusFilter(s.sellStatusFilter)
    if (s.mySortBy) setMySortBy(s.mySortBy)
    if (s.myZoneFilter) setMyZoneFilter(s.myZoneFilter)
  }

  const setRole = (role) => {
    setMarketplaceRole(role)
    try {
      sessionStorage.setItem('drc_marketplace_role', role)
    } catch (_) {}
    if (role === 'buyer') {
      const s = getStoredSession(SESSION_KEY_BUYER)
      if (s) applyBuyerSession(s)
      else setActiveTab('Overview')
    } else {
      const s = getStoredSession(SESSION_KEY_SELLER)
      if (s) applySellerSession(s)
      else setActiveTab('Overview')
    }
  }

  // Keep activeTab in sync with visible tabs when role is set or changes
  useEffect(() => {
    if (!marketplaceRole || visibleTabs.includes(activeTab)) return
    setActiveTab(visibleTabs[0])
  }, [marketplaceRole, visibleTabs, activeTab])

  // Clear marketplace role only when auth has finished loading and user is logged out (not on refresh when user is briefly null)
  useEffect(() => {
    if (authLoading) return
    if (!isAuthenticated || !user) {
      setMarketplaceRole(null)
      try {
        sessionStorage.removeItem('drc_marketplace_role')
      } catch (_) {}
    }
  }, [authLoading, isAuthenticated, user])

  // Restore role-specific session when page loads with role already set (e.g. refresh)
  useEffect(() => {
    if (!marketplaceRole || !isMarketplaceUser || !kycCanAccessMarketplace) return
    if (restoredSessionFor.current === marketplaceRole) return
    restoredSessionFor.current = marketplaceRole
    if (marketplaceRole === 'buyer') {
      const s = getStoredSession(SESSION_KEY_BUYER)
      if (s) applyBuyerSession(s)
    } else {
      const s = getStoredSession(SESSION_KEY_SELLER)
      if (s) applySellerSession(s)
    }
  }, [marketplaceRole, isMarketplaceUser, kycCanAccessMarketplace])

  // Persist buyer session when buyer-related state changes
  useEffect(() => {
    if (marketplaceRole !== 'buyer') return
    try {
      const payload = {
        activeTab,
        selectedListingType,
        buySortBy,
        buyZoneFilter,
        buyLocationFilter,
        buyLocationInputs,
      }
      localStorage.setItem(SESSION_KEY_BUYER, JSON.stringify(payload))
    } catch (_) {}
  }, [marketplaceRole, activeTab, selectedListingType, buySortBy, buyZoneFilter, buyLocationFilter, buyLocationInputs])

  // Persist seller session when seller-related state changes
  useEffect(() => {
    if (marketplaceRole !== 'seller') return
    try {
      const payload = {
        activeTab,
        sellSortBy,
        sellZoneFilter,
        sellStatusFilter,
        mySortBy,
        myZoneFilter,
      }
      localStorage.setItem(SESSION_KEY_SELLER, JSON.stringify(payload))
    } catch (_) {}
  }, [marketplaceRole, activeTab, sellSortBy, sellZoneFilter, sellStatusFilter, mySortBy, myZoneFilter])

  // Fetch listings from API (skip for citizen/developer without approved KYC - they are redirected to profile)
  useEffect(() => {
    if (isAuthenticated && user) {
      const isMarketplaceUser = user.role === 'citizen' || user.role === 'developer'
      const kycApproved = user.kyc?.status === 'approved'
      if (isMarketplaceUser && !kycApproved) return
      fetchListings(selectedListingType === 'all' ? null : selectedListingType)
      fetchMyAssets()
      fetchTransactions()
    }
  }, [isAuthenticated, user, selectedListingType, isMarketplaceUser, kycApproved])

  // Reset price filter when switching tabs (Buy/Sell/My DRCs)
  useEffect(() => {
    setPriceLimit(null)
  }, [activeTab])

  const fetchTransactions = async () => {
    try {
      const response = await api.getTransactions()
      if (response.success && response.data?.transactions) {
        setTransactions(response.data.transactions)
      }
    } catch (error) {
      console.error('Error fetching transactions:', error)
    }
  }

  const toNumber = (v) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  const normalizeZone = (z) => (z || '')
    .toString()
    .replace(/\s+Zone$/i, '')
    .trim()
    .toLowerCase()

  const zoneMatches = (item, zoneFilter) => {
    if (!zoneFilter || zoneFilter === 'all') return true
    const itemZone = normalizeZone(item?.zone) || normalizeZone(item?.zoneType)
    return itemZone === normalizeZone(zoneFilter)
  }

  const getTimestamp = (item) => {
    const t = item?.listedAt || item?.createdAt || item?.updatedAt
    const ms = t ? new Date(t).getTime() : 0
    return Number.isFinite(ms) ? ms : 0
  }

  const sortByKey = (items, sortBy, getPrice) => {
    const arr = Array.isArray(items) ? [...items] : []
    if (sortBy === 'price-asc') {
      return arr.sort((a, b) => toNumber(getPrice(a)) - toNumber(getPrice(b)))
    }
    if (sortBy === 'price-desc') {
      return arr.sort((a, b) => toNumber(getPrice(b)) - toNumber(getPrice(a)))
    }
    // default: date (newest first)
    return arr.sort((a, b) => getTimestamp(b) - getTimestamp(a))
  }

  const computeMax = (arr, getVal) => {
    if (!Array.isArray(arr) || arr.length === 0) return 0
    return arr.reduce((m, item) => {
      const v = toNumber(getVal(item))
      return v > m ? v : m
    }, 0)
  }

  const getActivePriceMax = () => {
    if (activeTab === 'Buy DRCs') {
      return computeMax(buyListings, (l) => l?.headerPrice ?? l?.price ?? 0)
    }
    if (activeTab === 'Sell DRCs') {
      return computeMax(sellListings, (l) => l?.askingPrice ?? 0)
    }
    if (activeTab === 'My DRCs') {
      // For My DRCs in this app, price shown uses lastSalePrice for owned/sold assets
      return computeMax(myAssets, (a) => a?.lastSalePrice ?? a?.listedPrice ?? 0)
    }
    return 0
  }

  const priceMax = getActivePriceMax()
  const effectivePriceLimit = priceLimit === null ? priceMax : Math.min(Math.max(0, toNumber(priceLimit)), priceMax)

  // Compute unique cities from all listings for the sidebar filter
  const [sidebarCityFilter, setSidebarCityFilter] = useState('')

  const availableCities = useMemo(() => {
    const allItems = [...buyListings, ...sellListings, ...myAssets]
    const citySet = new Set()
    allItems.forEach((item) => {
      const c = (item?.city || '').trim()
      if (c) citySet.add(c)
    })
    return Array.from(citySet).sort((a, b) => a.localeCompare(b))
  }, [buyListings, sellListings, myAssets])

  // Fetch listings from API (optional location filter for buyers)
  // - If locationFilter is omitted, we keep the currently applied buyLocationFilter (if any)
  // - If locationFilter is explicitly null, we force "no location filter"
  const fetchListings = async (listingType = null, locationFilter = undefined) => {
    try {
      setLoading(true)
      const hasAppliedFilter = Boolean(
        buyLocationFilter.city ||
        buyLocationFilter.pincode ||
        buyLocationFilter.areaMin !== '' ||
        buyLocationFilter.areaMax !== ''
      )
      const filterToUse = locationFilter === undefined ? (hasAppliedFilter ? buyLocationFilter : null) : locationFilter

      const response = await api.getListings(listingType, filterToUse)
      if (response.success && response.data?.listings) {
        // Transform API data to match component format
        // Filter out sold DRCs and DRCs owned by current user
        const transformed = response.data.listings
          .filter(listing => {
            // Hide sold DRCs from listings
            if (listing.status === 'sold') return false
            
            // Hide DRCs owned by current user (user cannot buy their own property)
            if (!user || !listing.currentOwner) {
              return true // If no user or owner info, show the listing
            }
            
            // Check by email
            const ownerEmail = listing.currentOwner.email
            const userEmail = user.email
            if (ownerEmail && userEmail && ownerEmail.toLowerCase().trim() === userEmail.toLowerCase().trim()) {
              return false // Hide if emails match
            }
            
            // Check by ID (handle both ObjectId and string formats)
            const ownerId = listing.currentOwner._id || listing.currentOwner?.id
            const userId = user._id || user.id
            if (ownerId && userId) {
              const ownerIdStr = ownerId.toString()
              const userIdStr = userId.toString()
              if (ownerIdStr === userIdStr) {
                return false // Hide if IDs match
              }
            }
            
            return true
          })
          .map((listing, index) => ({
            id: index + 1,
            fsiArea: `${listing.area || 0} sq.m`,
            zoneType: `${listing.zone || 'Unknown'} Zone`,
            zone: listing.zone || 'Unknown',
            location: listing.location || 'Unknown',
            city: listing.city || '',
            state: listing.state || '',
            address: listing.address || '',
            pincode: listing.pincode || '',
            latitude: listing.latitude || null,
            longitude: listing.longitude || null,
            imageHash: listing.imageHash || null,
            owner: listing.currentOwner?.name || 'Unknown',
            ownerId: listing.currentOwner?._id ?? listing.currentOwner?.id ?? null,
            price: listing.listedPrice || 0,
            headerPrice: listing.listedPrice || 0,
            drcId: listing.drcId,
            listingType: listing.listingType || 'sell',
            listingDuration: listing.listingDuration,
            validTill: 'Dec 2030',
            drcIdPrice: listing.listedPrice || 0,
            postedTime: listing.listedAt ? new Date(listing.listedAt).toLocaleDateString() : 'Recently',
            listedAt: listing.listedAt,
            createdAt: listing.createdAt,
            hasGallery: false,
            hasPlanApprovals: false,
            buildingColor: listing.listingType === 'rent' ? 'orange' : listing.listingType === 'lease' ? 'purple' : 'blue',
            status: listing.status || 'listed' // Include status for display
          }))
        setBuyListings(transformed)
      }
    } catch (error) {
      console.error('Error fetching listings:', error)
      if (error.response?.status === 403 && error.response?.data?.code === 'KYC_REQUIRED') {
        const kycStatus = user?.kyc?.status || 'pending'
        if (kycStatus === 'pending' || !user?.kyc) {
          navigate('/profile?tab=kyc')
        }
      }
    } finally {
      setLoading(false)
    }
  }

  // Refetch listings when listing type filter changes or user changes
  useEffect(() => {
    if (isAuthenticated && user && (activeTab === 'Overview' || activeTab === 'Buy DRCs')) {
      const type = selectedListingType === 'all' ? null : selectedListingType
      fetchListings(type)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedListingType, activeTab, user])

  // Pre-fill location inputs from user profile when available (buyers can search by their area)
  useEffect(() => {
    if (activeTab === 'Buy DRCs' && user?.profile) {
      setBuyLocationInputs(prev => ({
        ...prev,
        ...(user.profile.city && !prev.city ? { city: user.profile.city } : {}),
        ...(user.profile.pincode && !prev.pincode ? { pincode: user.profile.pincode } : {}),
      }))
    }
  }, [activeTab, user?.profile?.city, user?.profile?.pincode])

  const fetchMyAssets = async () => {
    try {
      const response = await api.getMyAssets()
      if (response.success && response.data?.assets) {
        // Set my assets
        setMyAssets(response.data.assets)
        
        // Transform assets to sell listings format
        const sellList = response.data.assets
          .filter(asset => asset.isListed)
          .map((asset, index) => ({
            id: index + 1,
            fsiArea: `${asset.area || 0} sq.m`,
            zoneType: `${asset.zone || 'Unknown'} Zone`,
            zone: asset.zone || 'Unknown',
            location: asset.location || 'Unknown',
            city: asset.city || '',
            state: asset.state || '',
            askingPrice: asset.listedPrice || asset.lastSalePrice || 0,
            drcId: asset.drcId,
            listingType: asset.listingType || 'sell',
            listingDuration: asset.listingDuration,
            validTill: 'Dec 2030',
            status: asset.status === 'listed' ? 'Active' : asset.status === 'bought' ? 'Owned' : 'Pending',
            listedDate: asset.listedAt ? new Date(asset.listedAt).toLocaleDateString() : (asset.createdAt ? new Date(asset.createdAt).toLocaleDateString() : 'Recently'),
            listedAt: asset.listedAt,
            createdAt: asset.createdAt,
            views: 0,
            inquiries: 0,
            buildingColor: asset.listingType === 'rent' ? 'orange' : asset.listingType === 'lease' ? 'purple' : 'green',
            imageHash: asset.imageHash || null,
          }))
        setSellListings(sellList)
      }
    } catch (error) {
      console.error('Error fetching my assets:', error)
    }
  }

  const handlePostAd = () => {
    // Check if user has unlisted DRCs (allow listing after L1 or L2 approval)
    const unlistedAssets = myAssets.filter(a => !a.isListed && (a.status === 'approved-l1' || a.status === 'approved-l2'))
    
    if (unlistedAssets.length > 0) {
      // User has unlisted DRCs - open list modal
      setActiveTab('My DRCs')
      const firstUnlisted = unlistedAssets[0]
      setSelectedDrcId(firstUnlisted.drcId)
      setListModalOpen(true)
    } else if (myAssets.length === 0) {
      // User has no DRCs - open create DRC modal
      setActiveTab('My DRCs')
      setCreateDrcModalOpen(true)
    } else {
      // User has DRCs but all are listed or not approved - show message
      setActiveTab('My DRCs')
      const pendingAssets = myAssets.filter(a => a.status !== 'approved-l1' && a.status !== 'approved-l2')
      if (pendingAssets.length > 0) {
        alert('You have DRCs that are pending approval. Please wait for approval before listing.')
      } else {
        alert('All your DRCs are already listed. You can create a new DRC to list it.')
        setCreateDrcModalOpen(true)
      }
    }
  }

  const renderContent = () => {
    if (loading) {
      return (
        <div className="loading-container">
          <div>Loading...</div>
        </div>
      )
    }

    switch(activeTab) {
      case 'Overview':
        return (
          <>
            <div className="hero-section" style={{ backgroundImage: `url(${backgroundImage})` }}>
              <div className="hero-content">
                <h1 className="hero-title">
                  <span className="hero-title-line">"Revolutionizing Real Estate: Seamless Property Transactions</span>
                  <br />
                  <span className="hero-title-line">Powered by Blockchain Technology."</span>
                </h1>
              </div>
            </div>
            <div className="overview-cards-section">
              <div className="overview-cards-container">
                {/* Buy DRCs card — disabled for seller */}
                <div
                  className={`overview-card${marketplaceRole === 'seller' ? ' overview-card-disabled' : ''}`}
                  onClick={() => { if (marketplaceRole !== 'seller') setActiveTab('Buy DRCs') }}
                  title={marketplaceRole === 'seller' ? 'Not available in seller mode' : ''}
                >
                  <div className="overview-card-image">
                    <img src={buyHomeImage} alt="Buy DRCs" />
                  </div>
                  <h2 className="overview-card-title">Buy DRCs</h2>
                  <p className="overview-card-description">
                    Browse through available DRCs for sale, rent, or lease. Find the perfect property that matches your requirements and budget.
                  </p>
                  <button className="overview-card-button" disabled={marketplaceRole === 'seller'}>
                    {marketplaceRole === 'seller' ? 'Not Available' : 'Find DRCs'}
                  </button>
                </div>
                {/* Sell DRCs card — disabled for buyer */}
                <div
                  className={`overview-card${marketplaceRole === 'buyer' ? ' overview-card-disabled' : ''}`}
                  onClick={() => { if (marketplaceRole !== 'buyer') setActiveTab('Sell DRCs') }}
                  title={marketplaceRole === 'buyer' ? 'Not available in buyer mode' : ''}
                >
                  <div className="overview-card-image">
                    <img src={sellHomeImage} alt="Sell DRCs" />
                  </div>
                  <h2 className="overview-card-title">Sell DRCs</h2>
                  <p className="overview-card-description">
                    List your DRCs for sale, rent, or lease. Get the best value for your property with our marketplace platform.
                  </p>
                  <button className="overview-card-button" disabled={marketplaceRole === 'buyer'}>
                    {marketplaceRole === 'buyer' ? 'Not Available' : 'List your DRC'}
                  </button>
                </div>
                {/* Transactions card — always available */}
                <div className="overview-card" onClick={() => setActiveTab('Transactions')}>
                  <div className="overview-card-image">
                    <img src={rentHomeImage} alt="Transactions" />
                  </div>
                  <h2 className="overview-card-title">Transactions</h2>
                  <p className="overview-card-description">
                    View and manage all your DRC transactions. Track purchases, sales, and rental agreements in one place.
                  </p>
                  <button className="overview-card-button">View transactions</button>
                </div>
              </div>
            </div>
          </>
        )
      
      case 'Buy DRCs':
        const filteredBuyBase = buyListings
          .filter((l) => {
            if (marketplaceRole === 'buyer' && user && l?.ownerId) {
              const userId = user._id ?? user.id
              if (userId && String(l.ownerId) === String(userId)) return false
            }
            return true
          })
          .filter((l) => toNumber(l?.headerPrice ?? l?.price ?? 0) <= effectivePriceLimit)
          .filter((l) => zoneMatches(l, buyZoneFilter))
          .filter((l) => !sidebarCityFilter || (l?.city || '').toLowerCase() === sidebarCityFilter.toLowerCase())
        const filteredBuy = sortByKey(filteredBuyBase, buySortBy, (l) => l?.headerPrice ?? l?.price ?? 0)
        return (
          <>
            <div className="listings-header location-filter-section">
              <div className="location-filter-row">
                <span className="location-filter-label">Location (city, pincode, area):</span>
                <input
                  type="text"
                  placeholder="City"
                  className="location-input"
                  value={buyLocationInputs.city}
                  onChange={(e) => setBuyLocationInputs(prev => ({ ...prev, city: e.target.value }))}
                />
                <input
                  type="text"
                  placeholder="Pincode"
                  className="location-input location-input-pincode"
                  value={buyLocationInputs.pincode}
                  onChange={(e) => setBuyLocationInputs(prev => ({ ...prev, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                  maxLength={6}
                />
                <input
                  type="number"
                  placeholder="Area min (sq.m)"
                  className="location-input location-input-area"
                  min={0}
                  value={buyLocationInputs.areaMin}
                  onChange={(e) => setBuyLocationInputs(prev => ({ ...prev, areaMin: e.target.value }))}
                />
                <input
                  type="number"
                  placeholder="Area max (sq.m)"
                  className="location-input location-input-area"
                  min={0}
                  value={buyLocationInputs.areaMax}
                  onChange={(e) => setBuyLocationInputs(prev => ({ ...prev, areaMax: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn-search-location"
                  onClick={() => {
                    const filter = { ...buyLocationInputs }
                    setBuyLocationFilter(filter)
                    const hasFilter = filter.city || filter.pincode || filter.areaMin !== '' || filter.areaMax !== ''
                    fetchListings(selectedListingType === 'all' ? null : selectedListingType, hasFilter ? filter : null)
                  }}
                >
                  Search by location
                </button>
                <button
                  type="button"
                  className="btn-clear-location"
                  onClick={() => {
                    setBuyLocationInputs({ city: '', pincode: '', areaMin: '', areaMax: '' })
                    setBuyLocationFilter({ city: '', pincode: '', areaMin: '', areaMax: '' })
                    fetchListings(selectedListingType === 'all' ? null : selectedListingType, null)
                  }}
                >
                  Clear
                </button>
              </div>
              {(buyLocationFilter.city || buyLocationFilter.pincode || buyLocationFilter.areaMin !== '' || buyLocationFilter.areaMax !== '') && (
                <p className="location-filter-active">
                  Showing DRCs in: {[
                    buyLocationFilter.city,
                    buyLocationFilter.pincode ? `Pincode ${buyLocationFilter.pincode}` : '',
                    buyLocationFilter.areaMin !== '' ? `Area ≥ ${buyLocationFilter.areaMin} sq.m` : '',
                    buyLocationFilter.areaMax !== '' ? `Area ≤ ${buyLocationFilter.areaMax} sq.m` : '',
                  ].filter(Boolean).join(' • ')}
                </p>
              )}
            </div>
            <div className="listings-header">
              <p className="results-count">Found <strong>{filteredBuy.length}</strong> DRCs available</p>
              <div className="listings-controls">
                <div className="sort-control">
                  <span>Type:</span>
                  <div className="select-wrapper small">
                    <select value={selectedListingType} onChange={(e) => setSelectedListingType(e.target.value)}>
                      <option value="all">All Types</option>
                      <option value="sell">For Sale</option>
                      <option value="rent">For Rent</option>
                      <option value="lease">For Lease</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="sort-control">
                  <span>Sort by:</span>
                  <div className="select-wrapper small">
                    <select value={buySortBy} onChange={(e) => setBuySortBy(e.target.value)}>
                      <option value="date">Date Added</option>
                      <option value="price-asc">Price Low to High</option>
                      <option value="price-desc">Price High to Low</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="zone-control">
                  <span>Zone:</span>
                  <div className="select-wrapper small">
                    <select value={buyZoneFilter} onChange={(e) => setBuyZoneFilter(e.target.value)}>
                      <option value="all">All Zones</option>
                      <option value="Commercial">Commercial</option>
                      <option value="Residential">Residential</option>
                      <option value="Industrial">Industrial</option>
                      <option value="Mixed Use">Mixed Use</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="drc-grid">
              {filteredBuy.length > 0 ? (
                filteredBuy.map(listing => (
                  <DRCCard key={listing.id} data={listing} />
                ))
              ) : (
                <div className="no-data">No DRCs available for purchase</div>
              )}
            </div>
          </>
        )
      
      case 'Sell DRCs':
        const filteredSellBase = sellListings
          .filter((l) => toNumber(l?.askingPrice ?? 0) <= effectivePriceLimit)
          .filter((l) => zoneMatches(l, sellZoneFilter))
          .filter((l) => !sidebarCityFilter || (l?.city || '').toLowerCase() === sidebarCityFilter.toLowerCase())
          .filter((l) => {
            if (sellStatusFilter === 'all') return true
            return (l?.status || '').toLowerCase() === sellStatusFilter
          })
        const filteredSell = sortByKey(filteredSellBase, sellSortBy, (l) => l?.askingPrice ?? 0)
        return (
          <>
            <div className="listings-header">
              <p className="results-count">Your <strong>{filteredSell.length}</strong> DRCs listed for sale</p>
              <div className="listings-controls">
                <div className="sort-control">
                  <span>Status:</span>
                  <div className="select-wrapper small">
                    <select value={sellStatusFilter} onChange={(e) => setSellStatusFilter(e.target.value)}>
                      <option value="all">All Status</option>
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="under review">Under Review</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="sort-control">
                  <span>Sort by:</span>
                  <div className="select-wrapper small">
                    <select value={sellSortBy} onChange={(e) => setSellSortBy(e.target.value)}>
                      <option value="date">Date Added</option>
                      <option value="price-asc">Price Low to High</option>
                      <option value="price-desc">Price High to Low</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="zone-control">
                  <span>Zone:</span>
                  <div className="select-wrapper small">
                    <select value={sellZoneFilter} onChange={(e) => setSellZoneFilter(e.target.value)}>
                      <option value="all">All Zones</option>
                      <option value="Commercial">Commercial</option>
                      <option value="Residential">Residential</option>
                      <option value="Industrial">Industrial</option>
                      <option value="Mixed Use">Mixed Use</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="drc-grid">
              {filteredSell.length > 0 ? (
                filteredSell.map(listing => (
                  <SellDRCCard 
                    key={listing.id} 
                    data={listing} 
                    onUpdate={() => {
                      fetchMyAssets()
                    }}
                  />
                ))
              ) : (
                <div className="no-data">You haven't listed any DRCs yet</div>
              )}
            </div>
          </>
        )
      
      case 'Transactions':
        // Calculate transaction summary statistics
        const purchaseTransactions = transactions.filter(t => t.type === 'Purchase')
        const saleTransactions = transactions.filter(t => t.type === 'Sale')
        const totalPurchases = purchaseTransactions.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0)
        const totalSales = saleTransactions.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0)
        const netPosition = totalSales - totalPurchases
        
        return (
          <>
            <div className="listings-header transactions-header">
              <p className="results-count"><strong>{transactions.length}</strong> transactions found</p>
              <div className="listings-controls">
                <div className="sort-control">
                  <span>Type:</span>
                  <div className="select-wrapper small">
                    <select>
                      <option>All Types</option>
                      <option>Purchase</option>
                      <option>Sale</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="zone-control">
                  <span>Status:</span>
                  <div className="select-wrapper small">
                    <select>
                      <option>All Status</option>
                      <option>Completed</option>
                      <option>Processing</option>
                      <option>Pending</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="transactions-summary">
              <div className="summary-card purchases">
                <div className="summary-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                    <path d="M19 14l-7 7m0 0l-7-7m7 7V3"/>
                  </svg>
                </div>
                <div className="summary-info">
                  <span className="summary-label">Total Purchases</span>
                  <span className="summary-value">₹ {totalPurchases.toFixed(2)} Lacs</span>
                  <span className="summary-count">{purchaseTransactions.length} transactions</span>
                </div>
              </div>
              <div className="summary-card sales">
                <div className="summary-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                    <path d="M5 10l7-7m0 0l7 7m-7-7v18"/>
                  </svg>
                </div>
                <div className="summary-info">
                  <span className="summary-label">Total Sales</span>
                  <span className="summary-value">₹ {totalSales.toFixed(2)} Lacs</span>
                  <span className="summary-count">{saleTransactions.length} transactions</span>
                </div>
              </div>
              <div className="summary-card total">
                <div className="summary-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                    <rect x="3" y="3" width="18" height="18" rx="2"/>
                    <path d="M9 12h6M12 9v6" stroke="#2C3E50" strokeWidth="2"/>
                  </svg>
                </div>
                <div className="summary-info">
                  <span className="summary-label">Net Position</span>
                  <span className="summary-value">₹ {netPosition.toFixed(2)} Lacs</span>
                  <span className="summary-count">{transactions.length} total transactions</span>
                </div>
              </div>
            </div>
            <div className="transactions-list">
              {transactions.length > 0 ? (
                transactions.map(transaction => (
                  <TransactionCard key={transaction.id} data={transaction} />
                ))
              ) : (
                <div className="no-data">No transactions found</div>
              )}
            </div>
          </>
        )
      
      case 'My DRCs':
        const filteredMyAssetsBase = myAssets.filter((a) => {
          const displayPrice =
            a?.status === 'bought' || a?.status === 'sold'
              ? (a?.lastSalePrice ?? a?.listedPrice ?? 0)
              : (a?.listedPrice ?? 0)
          return toNumber(displayPrice) <= effectivePriceLimit
        })
          .filter((a) => zoneMatches(a, myZoneFilter))
          .filter((a) => !sidebarCityFilter || (a?.city || '').toLowerCase() === sidebarCityFilter.toLowerCase())
        const filteredMyAssets = sortByKey(
          filteredMyAssetsBase,
          mySortBy,
          (a) => (a?.status === 'bought' || a?.status === 'sold')
            ? (a?.lastSalePrice ?? a?.listedPrice ?? 0)
            : (a?.listedPrice ?? 0)
        )
        return (
          <div className="my-drcs-container">
            <div className="listings-header">
              <p className="results-count">
                {marketplaceRole === 'buyer' ? 'Your purchased & owned DRCs' : 'Your DRCs'}: <strong>{filteredMyAssets.length}</strong>
              </p>
              {marketplaceRole !== 'buyer' && (
                <div className="my-drcs-actions">
                  <button 
                    className="list-drc-btn"
                    onClick={() => {
                      // Allow listing after L1 or L2 approval
                      const unlistedAssets = myAssets.filter(a => !a.isListed && (a.status === 'approved-l1' || a.status === 'approved-l2'))
                      if (unlistedAssets.length === 0) {
                        if (window.confirm('No unlisted DRCs available. Would you like to create a test DRC?')) {
                          setCreateDrcModalOpen(true)
                        }
                        return
                      }
                      const firstUnlisted = unlistedAssets[0]
                      setSelectedDrcId(firstUnlisted.drcId)
                      setListModalOpen(true)
                    }}
                  >
                    List a DRC
                  </button>
                  {/* <button 
                    className="create-drc-btn"
                    onClick={() => setCreateDrcModalOpen(true)}
                  >
                    Create Test DRC
                  </button> */}
                </div>
              )}
            </div>
            <div className="listings-header" style={{ paddingTop: 0 }}>
              <div className="listings-controls">
                <div className="sort-control">
                  <span>Sort by:</span>
                  <div className="select-wrapper small">
                    <select value={mySortBy} onChange={(e) => setMySortBy(e.target.value)}>
                      <option value="date">Date Added</option>
                      <option value="price-asc">Price Low to High</option>
                      <option value="price-desc">Price High to Low</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
                <div className="zone-control">
                  <span>Zone:</span>
                  <div className="select-wrapper small">
                    <select value={myZoneFilter} onChange={(e) => setMyZoneFilter(e.target.value)}>
                      <option value="all">All Zones</option>
                      <option value="Commercial">Commercial</option>
                      <option value="Residential">Residential</option>
                      <option value="Industrial">Industrial</option>
                      <option value="Mixed Use">Mixed Use</option>
                    </select>
                    <svg className="select-arrow" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
                      <path d="m6 9 6 6 6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="drc-grid">
              {filteredMyAssets.length > 0 ? (
                filteredMyAssets.map((asset, index) => {
                  // For sold DRCs owned by user, use lastSalePrice or purchase price
                  const displayPrice = asset.status === 'bought' || asset.status === 'sold' 
                    ? (asset.lastSalePrice || asset.listedPrice || 0)
                    : (asset.listedPrice || 0);
                  
                  return (
                    <div key={asset.drcId || index} className="my-drc-card-wrapper">
                      <DRCCard data={{
                        id: index + 1,
                        fsiArea: `${asset.area || 0} sq.m`,
                        zoneType: `${asset.zone || 'Unknown'} Zone`,
                        zone: asset.zone || 'Unknown',
                        location: asset.location || 'Unknown',
                        city: asset.city || '',
                        state: asset.state || '',
                        address: asset.address || '',
                        pincode: asset.pincode || '',
                        latitude: asset.latitude || null,
                        longitude: asset.longitude || null,
                        imageHash: asset.imageHash || null,
                        owner: 'You',
                        price: displayPrice,
                        headerPrice: displayPrice,
                        drcId: asset.drcId,
                        listingType: asset.listingType,
                        listingDuration: asset.listingDuration,
                        validTill: 'Dec 2030',
                        drcIdPrice: displayPrice,
                        postedTime: asset.createdAt ? new Date(asset.createdAt).toLocaleDateString() : 'Recently',
                        createdAt: asset.createdAt,
                        listedAt: asset.listedAt,
                        hasGallery: false,
                        hasPlanApprovals: false,
                        status: asset.status, // Pass status to DRCCard for display
                        buildingColor: asset.isListed ? (asset.listingType === 'rent' ? 'orange' : asset.listingType === 'lease' ? 'purple' : 'blue') : 'gray'
                      }} />
                    {marketplaceRole !== 'buyer' && !asset.isListed && (asset.status === 'approved-l1' || asset.status === 'approved-l2') && (
                      <button
                        className="quick-list-btn"
                        onClick={() => {
                          setSelectedDrcId(asset.drcId)
                          setListModalOpen(true)
                        }}
                      >
                        List This DRC
                      </button>
                    )}
                    {!asset.isListed && asset.status === 'bought' && (
                      <button
                        className="resale-btn"
                        onClick={() => {
                          setSelectedResaleDrcId(asset.drcId)
                          setSelectedResalePrice(displayPrice)
                          setResaleModalOpen(true)
                        }}
                      >
                        Resale
                      </button>
                    )}
                  </div>
                  );
                })
              ) : (
                <div className="no-data">You don't own any DRCs yet</div>
              )}
            </div>
            <ListDRCModal
              isOpen={listModalOpen}
              onClose={() => {
                setListModalOpen(false)
                setSelectedDrcId(null)
              }}
              drcId={selectedDrcId}
              onSuccess={() => {
                fetchMyAssets()
                fetchListings(selectedListingType === 'all' ? null : selectedListingType)
              }}
            />
            <ResaleModal
              isOpen={resaleModalOpen}
              onClose={() => {
                setResaleModalOpen(false)
                setSelectedResaleDrcId(null)
                setSelectedResalePrice(null)
              }}
              drcId={selectedResaleDrcId}
              currentPrice={selectedResalePrice}
              onSuccess={() => {
                fetchMyAssets()
                fetchListings(selectedListingType === 'all' ? null : selectedListingType)
              }}
            />
            <CreateDRCModal
              isOpen={createDrcModalOpen}
              onClose={() => setCreateDrcModalOpen(false)}
              onSuccess={() => {
                fetchMyAssets()
              }}
            />
          </div>
        )
      
      default:
        return (
          <div className="coming-soon">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#3B82C4" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 6v6l4 2"/>
            </svg>
            <h3>Coming Soon</h3>
            <p>This section is under development</p>
          </div>
        )
    }
  }

  // Render role-based dashboard
  const renderRoleBasedDashboard = () => {
    if (!user) return null;

    if (user.role === 'authority') {
      return <AuthorityDashboard />;
    }

    if (user.role === 'registrar') {
      return <RegistrarDashboard />;
    }

    // Citizen and developer: must have at least submitted KYC to access the homepage
    if (user.role === 'citizen' || user.role === 'developer') {
      const kycStatus = user.kyc?.status || 'pending';
      if (kycStatus === 'pending' || kycStatus === 'rejected') {
        return <Navigate to="/profile?tab=kyc" replace />;
      }
    }

    // For citizen and developer, show regular marketplace
    return (
      <div className="app">
        {showRoleModal && (
          <div className="role-select-overlay" aria-modal="true" role="dialog">
            <div className="role-select-modal">
              <div className="role-select-header">
                <div className="role-select-icon-wrapper">
                  <svg className="role-select-main-icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                    <path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>
                  </svg>
                </div>
                <h3 className="role-select-title">Welcome to DRC Marketplace</h3>
                <p className="role-select-subtitle">
                  Choose how you&apos;d like to use the marketplace today. You can switch roles anytime by logging out and back in.
                </p>
              </div>
              <div className="role-select-cards">
                <div 
                  className="role-card role-card-buyer"
                  onClick={() => setRole('buyer')}
                  onMouseEnter={(e) => e.currentTarget.classList.add('role-card-hover')}
                  onMouseLeave={(e) => e.currentTarget.classList.remove('role-card-hover')}
                >
                  <div className="role-card-header">
                    <div className="role-card-icon buyer-icon">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                        <circle cx="9" cy="7" r="4"/>
                        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
                      </svg>
                    </div>
                    <h4 className="role-card-title">I&apos;m a Buyer</h4>
                  </div>
                  <p className="role-card-description">
                    Browse and purchase DRCs from the marketplace
                  </p>
                  <ul className="role-card-features">
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>Browse available DRCs</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>Filter by location, price & zone</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>View transaction history</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>Track your purchases</span>
                    </li>
                  </ul>
                  <button type="button" className="role-card-button buyer-button">
                    Continue as Buyer
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M12 5l7 7-7 7"/>
                    </svg>
                  </button>
                </div>
                <div 
                  className="role-card role-card-seller"
                  onClick={() => setRole('seller')}
                  onMouseEnter={(e) => e.currentTarget.classList.add('role-card-hover')}
                  onMouseLeave={(e) => e.currentTarget.classList.remove('role-card-hover')}
                >
                  <div className="role-card-header">
                    <div className="role-card-icon seller-icon">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                        <polyline points="9 22 9 12 15 12 15 22"/>
                      </svg>
                    </div>
                    <h4 className="role-card-title">I&apos;m a Seller</h4>
                  </div>
                  <p className="role-card-description">
                    List and manage your DRCs for sale, rent, or lease
                  </p>
                  <ul className="role-card-features">
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>List your DRCs</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>Manage listings & pricing</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>Track sales & inquiries</span>
                    </li>
                    <li>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                      <span>View transaction history</span>
                    </li>
                  </ul>
                  <button type="button" className="role-card-button seller-button">
                    Continue as Seller
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M12 5l7 7-7 7"/>
                    </svg>
                  </button>
                </div>
              </div>
              <div className="role-select-footer">
                <p className="role-select-note">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10"/>
                    <path d="M12 16v-4M12 8h.01"/>
                  </svg>
                  <span>You can switch roles anytime by logging out and back in</span>
                </p>
              </div>
            </div>
          </div>
        )}
        <Header 
          onMessagesClick={() => setMessagesModalOpen(true)}
          onDocumentsClick={() => setDocumentsModalOpen(true)}
          onProfileClick={() => setActiveTab('Overview')}
        />
        <Navigation 
          activeTab={activeTab} 
          setActiveTab={setActiveTab}
          onPostAd={handlePostAd}
          marketplaceRole={marketplaceRole}
          visibleTabs={visibleTabs}
        />
        <main className={`main-content ${activeTab === 'Overview' ? 'overview-layout' : ''}`}>
          {activeTab !== 'Overview' && (
            <Sidebar
              priceMax={priceMax}
              priceValue={effectivePriceLimit}
              onPriceChange={(v) => setPriceLimit(v)}
              cities={availableCities}
              cityFilter={sidebarCityFilter}
              onCityChange={(c) => setSidebarCityFilter(c)}
              onReset={() => {
                setPriceLimit(null)
                setSidebarCityFilter('')
              }}
            />
          )}
          <section className={`listings-area ${activeTab === 'Overview' ? 'full-width' : ''}`}>
            {renderContent()}
          </section>
        </main>
        <MessagesModal
          isOpen={messagesModalOpen}
          onClose={() => setMessagesModalOpen(false)}
        />
        <DocumentsModal
          isOpen={documentsModalOpen}
          onClose={() => setDocumentsModalOpen(false)}
        />
      </div>
    );
  };

  return (
    <Routes>
      <Route path="/login" element={
        isAuthenticated ? <Navigate to="/" replace /> : <Login />
      } />
      <Route path="/profile" element={
        <ProtectedRoute>
          <Profile />
        </ProtectedRoute>
      } />
      <Route path="/" element={
        <ProtectedRoute>
          {renderRoleBasedDashboard()}
        </ProtectedRoute>
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
