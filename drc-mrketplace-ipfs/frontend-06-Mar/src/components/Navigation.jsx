import React from 'react'

const Navigation = ({ activeTab, setActiveTab, onPostAd, marketplaceRole, visibleTabs }) => {
  const tabs = visibleTabs && visibleTabs.length > 0
    ? visibleTabs
    : ['Overview', 'Buy DRCs', 'Sell DRCs', 'My DRCs', 'Transactions']
  const showPostAd = marketplaceRole !== 'buyer'

  return (
    <nav className="nav-bar">
      <div className="nav-tabs">
        {tabs.map(tab => (
          <button
            key={tab}
            className={`nav-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>
      {showPostAd && (
        <button className="post-ad-btn" onClick={onPostAd}>Post Ad</button>
      )}
    </nav>
  )
}

export default Navigation

