import React from 'react'

const Sidebar = ({
  priceMax = 0,
  priceValue = 0,
  onPriceChange,
  cities = [],
  cityFilter = '',
  onCityChange,
  onReset,
}) => {
  const safeMax = Number.isFinite(Number(priceMax)) ? Math.max(0, Number(priceMax)) : 0
  const safeValue = Number.isFinite(Number(priceValue)) ? Math.min(Math.max(0, Number(priceValue)), safeMax) : 0

  const formatMoney = (n) => {
    const value = Number(n) || 0
    return value.toLocaleString('en-IN')
  }

  // Calculate percentage for the blue fill
  const fillPercentage = safeMax > 0 ? (safeValue / safeMax) * 100 : 0

  return (
    <aside className="sidebar">
      <div className="search-section">
        <h3>Search</h3>
        <div className="search-box">
          <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#999" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/>
            <path d="m21 21-4.35-4.35"/>
          </svg>
          <input type="text" placeholder="Search Location, ID or Owner" />
        </div>
        <button className="quick-buy-btn">Quick Buy</button>
      </div>

      <div className="filters-section">
        <h3>Filters</h3>
        
        <div className="filter-group">
          <label>Location</label>
          <div className="select-wrapper">
            <select
              value={cityFilter}
              onChange={(e) => onCityChange?.(e.target.value)}
            >
              <option value="">All Cities</option>
              {cities.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
            <svg className="select-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2">
              <path d="m6 9 6 6 6-6"/>
            </svg>
          </div>
        </div>

        <div className="filter-group">
          <label>Price (0 to Max)</label>
          <div className="range-slider">
            <input 
              type="range" 
              min="0" 
              max={safeMax}
              step="1"
              value={safeValue}
              onChange={(e) => onPriceChange?.(Number(e.target.value))}
              className="slider" 
              style={{ '--fill-percentage': `${fillPercentage}%` }}
            />
            <div className="range-values">
              <span>₹ 0</span>
              <span>₹ {formatMoney(safeMax)}</span>
            </div>
            <div className="range-values" style={{ marginTop: '6px' }}>
              <span>Up to ₹ {formatMoney(safeValue)}</span>
              <span />
            </div>
          </div>
        </div>

        <button
          type="button"
          className="reset-btn"
          onClick={() => {
            if (onReset) return onReset()
            onPriceChange?.(safeMax)
            onCityChange?.('')
          }}
        >
          Reset
        </button>
      </div>
    </aside>
  )
}

export default Sidebar

