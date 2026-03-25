#!/bin/bash
#
# Complete Project Startup Script
# Starts Fabric Network, IPFS, MongoDB, Backend API, Event Listener, Frontend, and Blockchain Explorer
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FABRIC_DIR="$SCRIPT_DIR/fabric-samples/test-network"
BACKEND_DIR="$SCRIPT_DIR/drc-mrketplace-ipfs"
# Prefer newest frontend folders (fallbacks keep older setups working)
if [ -d "$BACKEND_DIR/frontend-latest" ]; then
    FRONTEND_DIR="$BACKEND_DIR/frontend-latest"
elif [ -d "$BACKEND_DIR/drc-marketplace-frontened-test" ]; then
    FRONTEND_DIR="$BACKEND_DIR/drc-marketplace-frontened-test"
else
    FRONTEND_DIR="$BACKEND_DIR/drc-marketplace-frontened"
fi
EXPLORER_DIR="$SCRIPT_DIR/fabric-samples/blockchain-explorer"

echo "🚀 Starting DRC Marketplace Complete Project..."
echo ""

# Function to check if a port is in use
check_port() {
    local port=$1
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1 ; then
        return 0
    else
        return 1
    fi
}

# Function to wait for service to be ready
wait_for_service() {
    local url=$1
    local service_name=$2
    local max_attempts=30
    local attempt=0
    
    echo "   Waiting for $service_name to be ready..."
    while [ $attempt -lt $max_attempts ]; do
        if curl -s "$url" > /dev/null 2>&1; then
            echo "   ✅ $service_name is ready"
            return 0
        fi
        attempt=$((attempt + 1))
        sleep 2
    done
    echo "   ⚠️  $service_name may not be ready yet"
    return 1
}

# Step 1: Check/Start MongoDB
echo "📋 Step 1: Checking MongoDB..."
if ! systemctl is-active --quiet mongod 2>/dev/null && ! pgrep -x mongod > /dev/null 2>&1; then
    echo "   ⚠️  MongoDB is not running. Please start MongoDB:"
    echo "      sudo systemctl start mongod"
    exit 1
fi
echo "   ✅ MongoDB is running"

# Step 2: Check/Start IPFS
echo ""
echo "📋 Step 2: Checking IPFS..."
if ! curl -s -X POST http://localhost:5001/api/v0/version > /dev/null 2>&1; then
    echo "   ⚠️  IPFS is not running. Starting IPFS..."
    if [ -f "$BACKEND_DIR/start-ipfs.sh" ]; then
        bash "$BACKEND_DIR/start-ipfs.sh" &
        sleep 5
        wait_for_service "http://localhost:5001/api/v0/version" "IPFS"
    else
        echo "   ❌ IPFS is not running and start-ipfs.sh not found. Please start IPFS manually."
        exit 1
    fi
else
    echo "   ✅ IPFS is running"
fi

# Step 3: Check/Start Fabric Network
echo ""
echo "📋 Step 3: Checking Fabric Network..."
if ! docker ps | grep -q "peer0.marketplace.example.com"; then
    echo "   ⚠️  Fabric network is not running."
    echo "   Please start the Fabric network first:"
    echo "      cd $FABRIC_DIR"
    echo "      ./network.sh up createChannel"
    echo "      # Then deploy chaincodes"
    exit 1
fi
echo "   ✅ Fabric network is running"

# Step 4: Start Backend API
echo ""
echo "📋 Step 4: Starting Backend API..."
if check_port 3000; then
    echo "   ⚠️  Backend API is already running on port 3000"
else
    echo "   📡 Starting Backend API server..."
    cd "$BACKEND_DIR"
    mkdir -p logs
    npm start > logs/backend.log 2>&1 &
    BACKEND_PID=$!
    echo "   Backend API started (PID: $BACKEND_PID)"
    sleep 3
    wait_for_service "http://localhost:3000/health" "Backend API"
fi

# Step 5: Start Event Listener
echo ""
echo "📋 Step 5: Starting Event Listener..."
cd "$BACKEND_DIR"
npm run event-listener > logs/event-listener.log 2>&1 &
EVENT_LISTENER_PID=$!
echo "   Event Listener started (PID: $EVENT_LISTENER_PID)"
sleep 2

# Step 6: Start Frontend
echo ""
echo "📋 Step 6: Starting Frontend..."
if check_port 5173; then
    echo "   ⚠️  Frontend is already running on port 5173"
else
    echo "   🎨 Starting Frontend development server..."
    # Vite 7 requires Node 20.19+ or 22.12+
    NODE_MAJOR="$(node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1)"
    if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 20 ]; then
        echo "   ❌ Frontend not started: Node.js 20.19+ (or 22.12+) required."
        echo "      Current Node: $(node -v 2>/dev/null || echo 'not found')"
        echo "      Frontend dir: $FRONTEND_DIR"
        echo "      Upgrade Node.js, then run: (cd \"$FRONTEND_DIR\" && npm run dev)"
    else
        cd "$FRONTEND_DIR"
        npm run dev > ../logs/frontend.log 2>&1 &
        FRONTEND_PID=$!
        echo "   Frontend started (PID: $FRONTEND_PID)"
        sleep 3
    fi
fi

# Step 7: Start Blockchain Explorer
echo ""
echo "📋 Step 7: Starting Blockchain Explorer..."
if check_port 8080; then
    echo "   ⚠️  Blockchain Explorer is already running on port 8080"
else
    echo "   🔍 Starting Blockchain Explorer..."
    cd "$EXPLORER_DIR"
    
    # Check if database is set up
    if ! PGPASSWORD=password psql -h localhost -U hppoc -d fabricexplorer -c "SELECT 1" > /dev/null 2>&1; then
        echo "   ⚠️  Explorer database not set up. Setting up database..."
        bash setup-database.sh
    fi
    
    # Start explorer
    npm start > "$SCRIPT_DIR/logs/explorer.log" 2>&1 &
    EXPLORER_PID=$!
    echo "   Blockchain Explorer started (PID: $EXPLORER_PID)"
    sleep 5
    wait_for_service "http://localhost:8080/api/auth/login" "Blockchain Explorer"
fi

echo ""
echo "✅ All services started successfully!"
echo ""
echo "📊 Service Status:"
echo "   Backend API:         http://localhost:3000"
echo "   Frontend:            http://localhost:5173"
echo "   Blockchain Explorer: http://localhost:8080"
echo "   IPFS Gateway:        http://localhost:8081"
echo ""
echo "📝 Logs:"
echo "   Backend:            $BACKEND_DIR/logs/backend.log"
echo "   Event Listener:     $BACKEND_DIR/logs/event-listener.log"
echo "   Frontend:           $BACKEND_DIR/logs/frontend.log"
echo "   Explorer:           $SCRIPT_DIR/logs/explorer.log"
echo ""
echo "🔐 Blockchain Explorer Credentials:"
echo "   Username: exploreradmin"
echo "   Password: exploreradminpw"
echo ""
echo "🛑 To stop all services, press Ctrl+C"
echo ""

# Store PIDs for cleanup
echo "$BACKEND_PID" > /tmp/drc-backend.pid 2>/dev/null || true
echo "$EVENT_LISTENER_PID" > /tmp/drc-event-listener.pid 2>/dev/null || true
echo "$FRONTEND_PID" > /tmp/drc-frontend.pid 2>/dev/null || true
echo "$EXPLORER_PID" > /tmp/drc-explorer.pid 2>/dev/null || true

# Wait for user interrupt
trap "echo ''; echo '🛑 Stopping services...'; \
      kill \$(cat /tmp/drc-backend.pid 2>/dev/null) 2>/dev/null || true; \
      kill \$(cat /tmp/drc-event-listener.pid 2>/dev/null) 2>/dev/null || true; \
      kill \$(cat /tmp/drc-frontend.pid 2>/dev/null) 2>/dev/null || true; \
      kill \$(cat /tmp/drc-explorer.pid 2>/dev/null) 2>/dev/null || true; \
      rm -f /tmp/drc-*.pid; \
      exit 0" INT TERM

# Keep script running until it stops
wait


