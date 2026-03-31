#!/bin/bash
#
# Start All Services Script
# Starts Backend API, Event Listener, and Frontend
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR"
# Prefer the actively maintained frontend first, then keep older fallbacks working.
if [ -d "$SCRIPT_DIR/New_frontend" ]; then
    FRONTEND_DIR="$SCRIPT_DIR/New_frontend"
elif [ -d "$SCRIPT_DIR/frontend-latest" ]; then
    FRONTEND_DIR="$SCRIPT_DIR/frontend-latest"
elif [ -d "$SCRIPT_DIR/drc-marketplace-frontened-test" ]; then
    FRONTEND_DIR="$SCRIPT_DIR/drc-marketplace-frontened-test"
else
    FRONTEND_DIR="$SCRIPT_DIR/drc-marketplace-frontened"
fi

echo "🚀 Starting DRC Marketplace Services..."
echo ""

# Check if services are already running
check_port() {
    local port=$1
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1 ; then
        return 0
    else
        return 1
    fi
}

# Check prerequisites
echo "📋 Checking prerequisites..."

# Check IPFS
if ! curl -s -X POST http://localhost:5001/api/v0/version > /dev/null 2>&1; then
    echo "⚠️  IPFS is not running. Starting IPFS..."
    if [ -f "$BACKEND_DIR/start-ipfs.sh" ]; then
        bash "$BACKEND_DIR/start-ipfs.sh" &
        sleep 3
    else
        echo "❌ IPFS is not running and start-ipfs.sh not found. Please start IPFS manually."
        exit 1
    fi
fi
echo "✅ IPFS is running"

# Check MongoDB
if ! systemctl is-active --quiet mongod 2>/dev/null && ! pgrep -x mongod > /dev/null 2>&1; then
    echo "⚠️  MongoDB is not running. Please start MongoDB:"
    echo "   sudo systemctl start mongod"
    exit 1
fi
echo "✅ MongoDB is running"

# Check Fabric Network
if ! docker ps | grep -q "peer0.marketplace.example.com"; then
    echo "⚠️  Fabric network is not running. Please start the Fabric network first."
    exit 1
fi
echo "✅ Fabric network is running"

echo ""
echo "🔧 Starting services..."
echo ""

# Start Backend API
if check_port 3000; then
    echo "⚠️  Backend API is already running on port 3000"
else
    echo "📡 Starting Backend API server..."
    cd "$BACKEND_DIR"
    npm start > logs/backend.log 2>&1 &
    BACKEND_PID=$!
    echo "   Backend API started (PID: $BACKEND_PID)"
    echo "   Logs: logs/backend.log"
    sleep 2
fi

# Start Event Listener
echo "👂 Starting Event Listener..."
cd "$BACKEND_DIR"
npm run event-listener > logs/event-listener.log 2>&1 &
EVENT_LISTENER_PID=$!
echo "   Event Listener started (PID: $EVENT_LISTENER_PID)"
echo "   Logs: logs/event-listener.log"
sleep 2

# Start Frontend
if check_port 5173; then
    echo "⚠️  Frontend is already running on port 5173"
else
    echo "🎨 Starting Frontend development server..."
    # Vite 7 requires Node 20.19+ or 22.12+
    NODE_MAJOR="$(node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1)"
    if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 20 ]; then
        echo "❌ Frontend not started: Node.js 20.19+ (or 22.12+) required."
        echo "   Current Node: $(node -v 2>/dev/null || echo 'not found')"
        echo "   Frontend dir: $FRONTEND_DIR"
        echo "   Upgrade Node.js, then run: (cd \"$FRONTEND_DIR\" && npm run dev)"
    else
        cd "$FRONTEND_DIR"
        npm run dev > ../logs/frontend.log 2>&1 &
        FRONTEND_PID=$!
        echo "   Frontend started (PID: $FRONTEND_PID)"
        echo "   Logs: logs/frontend.log"
        sleep 3
    fi
fi

echo ""
echo "✅ All services started!"
echo ""
echo "📊 Service Status:"
echo "   Backend API:      http://localhost:3000"
echo "   Frontend:         http://localhost:5173"
echo "   API Health:       http://localhost:3000/health"
echo ""
echo "📝 Logs:"
echo "   Backend:          $BACKEND_DIR/logs/backend.log"
echo "   Event Listener:   $BACKEND_DIR/logs/event-listener.log"
echo "   Frontend:         $BACKEND_DIR/logs/frontend.log"
echo ""
echo "🛑 To stop all services, press Ctrl+C or run:"
echo "   pkill -f 'node.*server.js'"
echo "   pkill -f 'node.*eventListener.js'"
echo "   pkill -f 'vite'"
echo ""

# Wait for user interrupt
trap "echo ''; echo '🛑 Stopping services...'; kill $BACKEND_PID $EVENT_LISTENER_PID $FRONTEND_PID 2>/dev/null || true; exit 0" INT TERM

# Keep script running
wait
