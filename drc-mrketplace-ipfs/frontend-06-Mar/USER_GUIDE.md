# DRC Marketplace - User Guide

## Overview

The DRC Marketplace is a blockchain-based platform for managing Development Rights Certificates (DRCs). The system supports multiple user roles with different access levels and functionalities.

## User Roles

### 1. Citizen
- **Purpose**: Create and list DRCs for sale/rent/lease
- **Features**:
  - Create DRCs
  - List DRCs on the marketplace
  - View own DRCs
  - Manage listings

### 2. Developer
- **Purpose**: Purchase and transfer DRCs
- **Features**:
  - Browse available DRCs
  - Purchase DRCs
  - Transfer DRCs to other developers
  - View transaction history

### 3. Authority (L1/L2)
- **Purpose**: Approve and manage DRC requests
- **Features**:
  - View pending requests
  - Approve/reject DRC requests
  - View approved requests
  - Access DRC issuance log
  - View blockchain audit trail
  - Generate reports

### 4. Registrar
- **Purpose**: Audit and verify transactions (Read-only)
- **Features**:
  - View blockchain audit trail
  - Access IPFS documents
  - Verify document hashes
  - Generate regulatory reports

## Getting Started

### Registration

1. Navigate to the login page
2. Click on "Register" tab
3. Fill in the registration form:
   - **Full Name**: Your full name
   - **Email**: Valid email address
   - **Password**: Minimum 8 characters
   - **Role**: Select your role (Citizen, Developer, Authority, or Registrar)
   - **Level** (Authority only): Select L1 or L2
   - **Phone** (Optional): Your phone number
4. Click "Register"
5. You will be automatically logged in

### Login

1. Navigate to the login page
2. Enter your email and password
3. Click "Login"
4. You will be redirected to your role-specific dashboard

## Dashboard Features by Role

### Authority Dashboard

#### Main Dashboard
- **Statistics Bar**: View key metrics at a glance
  - Pending Requests
  - Approved Today
  - Pending Approvals
  - Rejected Requests
  - Total DRCs Issued
  - Monthly DRCs Issued

#### Pending Requests
- View all pending DRC requests
- Approve or reject requests
- See request details (Citizen name, Land Parcel ID, Area, Submission date)

#### Approved Requests
- View all approved requests
- Filter by approval level (L1/L2)
- See approval dates and transaction IDs

#### Rejected / Sent Back
- View rejected requests
- See rejection dates
- Track sent-back requests

#### DRC Issuance Log
- Complete log of all DRC issuances
- Filter by status
- View issuance dates and details

#### Blockchain Audit Trail
- View all blockchain transactions
- See block numbers, timestamps, and actions
- Track owner IDs and transaction hashes

#### Approving a DRC
1. Navigate to "Pending Requests"
2. Click the checkmark (✓) button next to the request
3. Review the approval flow visualization
4. Click "Approve" to confirm
5. The DRC will be approved at your level (L1 or L2)

#### Rejecting a DRC
1. Navigate to "Pending Requests"
2. Click the X (✗) button next to the request
3. Enter a rejection reason
4. Click "OK" to confirm
5. The request will be moved to "Rejected / Sent Back"

### Registrar Dashboard

#### Main Dashboard
- **Overview**: Read-only access information
- **Statistics**: Total DRCs, Transactions, IPFS Documents

#### Blockchain Audit Trail
- View all blockchain transactions
- See transaction hashes
- Filter by date and action type
- Export audit data

#### IPFS Documents
- View all IPFS document hashes (CIDs)
- Select documents to view
- Verify document hashes
- Open documents via IPFS gateway

#### Viewing IPFS Documents
1. Navigate to "IPFS Documents"
2. Select a document from the list
3. Click "View via IPFS" to open in IPFS gateway
4. Click "Verify Document Hash" to verify the hash

#### Reports
1. Navigate to "Reports"
2. Click "Generate Report"
3. View status counts and monthly issuance data
4. Export reports if needed

### Citizen/Developer Dashboard

#### Overview / Buy DRCs
- Browse available DRCs
- Filter by type (Sale, Rent, Lease)
- Sort by price or date
- View DRC details

#### Sell DRCs
- View your listed DRCs
- See listing status
- Manage listings

#### Transactions
- View transaction history
- See purchase/sale summaries
- Track transaction status

#### My DRCs
- View all your DRCs
- List unlisted DRCs
- Create test DRCs
- See approval status

## Common Features

### Header Menu

All dashboards include a header with:
- **Notifications**: Click the bell icon to view notifications
- **Settings**: Click the gear icon for settings (coming soon)
- **Profile Menu**: Click your profile icon to access:
  - My Profile
  - Logout

### Logout

1. Click your profile icon in the top right
2. Click "Logout" from the dropdown menu
3. You will be redirected to the login page

### Notifications

- Click the notification bell icon
- View all notifications
- Notifications show important updates:
  - Pending requests (Authority)
  - Audit alerts (Registrar)
  - Transaction updates (Citizen/Developer)

## Best Practices

### For Authority Users
- Review requests thoroughly before approving
- Provide clear rejection reasons when rejecting
- Check the audit trail regularly for compliance
- Use the issuance log to track DRC history

### For Registrar Users
- Regularly audit blockchain transactions
- Verify IPFS document hashes
- Generate reports periodically
- Monitor system activity

### For Citizens
- Ensure DRCs are approved before listing
- Provide accurate information when creating DRCs
- Monitor listing status
- Respond to inquiries promptly

### For Developers
- Verify DRC details before purchasing
- Check transaction history regularly
- Transfer DRCs only to verified developers
- Keep track of your DRC portfolio

## Troubleshooting

### Login Issues
- Verify email and password are correct
- Check if account is active
- Contact administrator if account is locked

### Approval Issues (Authority)
- Ensure you have the correct level (L1/L2)
- Check if DRC is in pending status
- Verify blockchain connection

### Viewing Issues (Registrar)
- Check IPFS gateway availability
- Verify document hash is correct
- Ensure blockchain connection is active

### General Issues
- Refresh the page
- Clear browser cache
- Check internet connection
- Contact support if problems persist

## Security Notes

- Never share your login credentials
- Logout when finished using the system
- Report suspicious activity immediately
- Keep your password secure and change it regularly

## Support

For technical support or questions:
- Check this user guide
- Contact your system administrator
- Review the API documentation

## Version Information

- **Version**: 1.0.0
- **Last Updated**: 2024
- **Platform**: DRC Marketplace

---

**Note**: This guide covers the basic functionality. Advanced features may be added in future updates.













