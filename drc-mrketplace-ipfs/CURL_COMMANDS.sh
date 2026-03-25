#!/bin/bash

# DRC Marketplace API - Complete curl commands
# Base URL
BASE_URL="http://localhost:3000"

echo "=== DRC Marketplace API - curl Commands ==="
echo ""

# Step 1: Register a Citizen User
echo "1. Register Citizen User:"
echo "curl -X POST $BASE_URL/auth/signup \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -d '{\"email\":\"citizen@example.com\",\"password\":\"password123\",\"role\":\"citizen\",\"name\":\"John Citizen\"}'"
echo ""

# Step 2: Login to get token
echo "2. Login to get JWT token:"
echo "curl -X POST $BASE_URL/auth/login \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -d '{\"email\":\"citizen@example.com\",\"password\":\"password123\"}'"
echo ""

# Step 3: List DRC (replace YOUR_TOKEN with actual token from step 2)
echo "3. List DRC for sale:"
echo "curl -X POST $BASE_URL/api/drc/list \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -H \"Authorization: Bearer YOUR_TOKEN_HERE\" \\"
echo "  -d '{\"drcId\":\"DRC-001\",\"price\":100000}'"
echo ""

echo "=== Complete Automated Script ==="
echo ""

# Automated version that extracts token
echo "#!/bin/bash"
echo "BASE_URL=\"http://localhost:3000\""
echo ""
echo "# Register user"
echo "echo \"Registering user...\""
echo "SIGNUP_RESPONSE=\$(curl -s -X POST \$BASE_URL/auth/signup \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -d '{\"email\":\"citizen@example.com\",\"password\":\"password123\",\"role\":\"citizen\",\"name\":\"John Citizen\"}')"
echo ""
echo "# Extract token (if signup successful)"
echo "TOKEN=\$(echo \$SIGNUP_RESPONSE | grep -o '\"token\":\"[^\"]*' | cut -d'\"' -f4)"
echo ""
echo "# If token not found, try login"
echo "if [ -z \"\$TOKEN\" ]; then"
echo "  echo \"User exists, logging in...\""
echo "  LOGIN_RESPONSE=\$(curl -s -X POST \$BASE_URL/auth/login \\"
echo "    -H \"Content-Type: application/json\" \\"
echo "    -d '{\"email\":\"citizen@example.com\",\"password\":\"password123\"}')"
echo "  TOKEN=\$(echo \$LOGIN_RESPONSE | grep -o '\"token\":\"[^\"]*' | cut -d'\"' -f4)"
echo "fi"
echo ""
echo "# List DRC"
echo "echo \"Listing DRC...\""
echo "curl -X POST \$BASE_URL/api/drc/list \\"
echo "  -H \"Content-Type: application/json\" \\"
echo "  -H \"Authorization: Bearer \$TOKEN\" \\"
echo "  -d '{\"drcId\":\"DRC-001\",\"price\":100000}'"
echo ""


