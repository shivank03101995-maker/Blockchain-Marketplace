#!/bin/bash
# Script to update .env file with correct Fabric network configuration

ENV_FILE="/home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo "Error: .env file not found at $ENV_FILE"
    exit 1
fi

echo "Updating .env file with correct Fabric network configuration..."

# Backup original .env
cp "$ENV_FILE" "${ENV_FILE}.backup"

# Update Fabric configuration
sed -i 's/FABRIC_NETWORK_NAME=.*/FABRIC_NETWORK_NAME=drc-marketplace-network/' "$ENV_FILE"
sed -i 's/FABRIC_CHANNEL_NAME=.*/FABRIC_CHANNEL_NAME=drc-marketplace/' "$ENV_FILE"
sed -i 's/FABRIC_CHAINCODE_NAME=.*/FABRIC_CHAINCODE_NAME=drc-marketplace-chaincode/' "$ENV_FILE"
sed -i 's/FABRIC_GATEWAY_PEER=.*/FABRIC_GATEWAY_PEER=peer0.marketplace.example.com:10051/' "$ENV_FILE"
sed -i 's/FABRIC_MSP_ID=.*/FABRIC_MSP_ID=MarketplaceMSP/' "$ENV_FILE"

# Add FABRIC_CONNECTION_PROFILE if not exists
if ! grep -q "FABRIC_CONNECTION_PROFILE" "$ENV_FILE"; then
    echo "" >> "$ENV_FILE"
    echo "# Fabric Connection Profile Path" >> "$ENV_FILE"
    echo "FABRIC_CONNECTION_PROFILE=./connection-profile.json" >> "$ENV_FILE"
else
    sed -i 's|FABRIC_CONNECTION_PROFILE=.*|FABRIC_CONNECTION_PROFILE=./connection-profile.json|' "$ENV_FILE"
fi

echo "✅ .env file updated successfully!"
echo "📝 Backup saved to ${ENV_FILE}.backup"
echo ""
echo "Updated values:"
echo "  - FABRIC_CHANNEL_NAME=drc-marketplace"
echo "  - FABRIC_CHAINCODE_NAME=drc-marketplace-chaincode"
echo "  - FABRIC_MSP_ID=MarketplaceMSP"
echo "  - FABRIC_GATEWAY_PEER=peer0.marketplace.example.com:10051"
echo "  - FABRIC_CONNECTION_PROFILE=./connection-profile.json"

