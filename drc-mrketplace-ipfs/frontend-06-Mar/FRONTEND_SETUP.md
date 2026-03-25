# DRC Marketplace Frontend Setup

## Overview

The frontend is a React + Vite application that connects to the DRC Marketplace API backend.

## Features

✅ **Authentication**
- Login/Signup page
- JWT token management
- Protected routes
- User context management

✅ **API Integration**
- Connected to backend API at `http://localhost:3000`
- Fetches real DRC listings
- Fetches user's assets
- Supports all DRC operations

✅ **Pages**
- Login/Signup page
- Overview/Buy DRCs
- Sell DRCs
- Transactions
- My DRCs

## Setup

1. **Install dependencies:**
```bash
cd drc-marketplace-frontened
npm install
```

2. **Configure environment:**
The `.env` file in this folder includes `VITE_GOOGLE_MAPS_API_KEY`. Paste your Google Maps API key there (get one at [Google Cloud Console](https://console.cloud.google.com/apis/credentials); enable Maps JavaScript API and Places API). If the key is empty, the Create DRC map is disabled but the rest of the app works.

3. **Start development server:**
```bash
npm run dev
```

The frontend will run on `http://localhost:5173` (or another port if 5173 is busy).

## Usage

1. **Start the backend API first:**
```bash
cd ../drc-mrketplace-api
npm run start:all
```

2. **Start the frontend:**
```bash
cd drc-marketplace-frontened
npm run dev
```

3. **Access the application:**
- Open `http://localhost:5173` in your browser
- You'll be redirected to `/login` if not authenticated
- Sign up or login with your credentials
- After login, you'll see the main dashboard

## Authentication

### User Roles
- **Citizen**: Can list DRCs for sale
- **Developer**: Can buy and transfer DRCs
- **Authority**: Can approve and suspend DRCs (L1 or L2)

### Test Accounts

You can create accounts through the signup page, or use curl:

```bash
# Register a citizen
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "citizen@example.com",
    "password": "password123",
    "role": "citizen",
    "name": "John Citizen"
  }'

# Register a developer
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "developer@example.com",
    "password": "password123",
    "role": "developer",
    "name": "Jane Developer"
  }'
```

## Project Structure

```
src/
├── components/          # Reusable components
│   ├── Header.jsx       # App header with user info
│   ├── Navigation.jsx   # Tab navigation
│   ├── DRCCard.jsx      # DRC listing card
│   ├── SellDRCCard.jsx  # Sell listing card
│   ├── TransactionCard.jsx
│   └── ProtectedRoute.jsx # Route protection
├── context/
│   └── AuthContext.jsx  # Authentication context
├── pages/
│   └── Login.jsx        # Login/Signup page
├── services/
│   └── api.js           # API service layer
├── App.jsx              # Main app component
└── main.jsx             # Entry point
```

## API Integration

The frontend uses the API service (`src/services/api.js`) which:
- Manages JWT tokens
- Handles API requests
- Provides methods for all endpoints

### Available API Methods

```javascript
import api from './services/api'

// Authentication
await api.login(email, password)
await api.signup(userData)
await api.getCurrentUser()
api.logout()

// DRC Operations
await api.getListings()
await api.getMyAssets()
await api.listDRC(drcId, price)
await api.buyDRC(drcId)
await api.transferDRC(drcId, recipientEmail)
await api.createTestDRC(drcData)
```

## Environment Variables

Create a `.env` file (already created):
```
VITE_API_URL=http://localhost:3000
```

## Troubleshooting

### CORS Errors
Make sure the backend has CORS enabled and allows requests from the frontend origin.

### Authentication Issues
- Check that the backend is running
- Verify the API URL in `.env`
- Check browser console for errors
- Clear localStorage and try again

### API Connection Issues
- Verify backend is running on `http://localhost:3000`
- Check network tab in browser dev tools
- Verify API endpoints are correct

## Build for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## Development

The app uses:
- **React 19** for UI
- **Vite** for build tooling
- **React Router** for routing
- **Context API** for state management

Hot module replacement (HMR) is enabled for fast development.


