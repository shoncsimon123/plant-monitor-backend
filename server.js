const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
// Serve static files directly from the root directory (where index.html is on GitHub)
app.use(express.static(__dirname));

// Store the latest sensor data
let latestSensorData = {
    soilMoisture: null,
    lightLevel: null,
    ambientTemp: null,
    canopyTemp: null,
    humidity: null,
    timestamp: null
};

// SSE Clients
let clients = [];

// Helper to determine status based on thresholds (matching ESP32 logic)
function getStatus(metric, value) {
    if (value === null) return "Unknown";
    switch (metric) {
        case 'soilMoisture': return value < 30 ? 'Deficient' : (value > 70 ? 'High' : 'Good');
        case 'lightLevel': return value < 20 ? 'Deficient' : (value > 80 ? 'High' : 'Good');
        case 'ambientTemp':
        case 'canopyTemp': return value < 15.0 ? 'Deficient' : (value > 30.0 ? 'High' : 'Good');
        case 'humidity': return value < 40.0 ? 'Deficient' : (value > 70.0 ? 'High' : 'Good');
        default: return 'Unknown';
    }
}

// Endpoint for ESP32 to POST data
app.post('/api/sensor-data', (req, res) => {
    try {
        const data = req.body;

        // Update latest data
        latestSensorData = {
            ...latestSensorData,
            ...data,
            timestamp: new Date().toISOString()
        };

        // Enrich with status for the frontend
        const enrichedData = {
            ...latestSensorData,
            status: {
                soilMoisture: getStatus('soilMoisture', latestSensorData.soilMoisture),
                lightLevel: getStatus('lightLevel', latestSensorData.lightLevel),
                ambientTemp: getStatus('ambientTemp', latestSensorData.ambientTemp),
                canopyTemp: getStatus('canopyTemp', latestSensorData.canopyTemp),
                humidity: getStatus('humidity', latestSensorData.humidity)
            }
        };

        // Notify all connected SSE clients
        clients.forEach(client => {
            client.res.write(`data: ${JSON.stringify(enrichedData)}\n\n`);
        });

        res.status(200).json({ message: 'Data received successfully' });
        console.log(`[${new Date().toLocaleTimeString()}] Received data from ESP32`);
    } catch (error) {
        console.error('Error processing sensor data:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// SSE Endpoint for frontend to subscribe to updates
app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Send an initial connected event
    res.write(`data: ${JSON.stringify({ type: 'connected', message: 'SSE Connection Established' })}\n\n`);

    // Add this client to the pool
    const clientId = Date.now();
    const newClient = { id: clientId, res };
    clients.push(newClient);
    console.log(`Client ${clientId} connected to stream. Total clients: ${clients.length}`);

    // If we have data immediately available, send it so the UI populates right away
    if (latestSensorData.timestamp) {
        const enrichedData = {
            ...latestSensorData,
            status: {
                soilMoisture: getStatus('soilMoisture', latestSensorData.soilMoisture),
                lightLevel: getStatus('lightLevel', latestSensorData.lightLevel),
                ambientTemp: getStatus('ambientTemp', latestSensorData.ambientTemp),
                canopyTemp: getStatus('canopyTemp', latestSensorData.canopyTemp),
                humidity: getStatus('humidity', latestSensorData.humidity)
            }
        };
        res.write(`data: ${JSON.stringify(enrichedData)}\n\n`);
    }

    // Remove client when they disconnect
    req.on('close', () => {
        console.log(`Client ${clientId} disconnected`);
        clients = clients.filter(client => client.id !== clientId);
    });
});


app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log(`1. Ensure ESP32 is sending POST requests to /api/sensor-data`);
    console.log(`2. Dashboard available at http://localhost:${PORT}/index.html`);
});
