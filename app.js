const evtSource = new EventSource('/api/stream');

// DOM Elements mapped to their metric keys
const DOM_MAP = {
    soilMoisture: {
        val: document.getElementById('val-soilMoisture'),
        status: document.getElementById('status-soilMoisture'),
        bar: document.getElementById('bar-soilMoisture'),
        max: 100
    },
    lightLevel: {
        val: document.getElementById('val-lightLevel'),
        status: document.getElementById('status-lightLevel'),
        bar: document.getElementById('bar-lightLevel'),
        max: 100
    },
    ambientTemp: {
        val: document.getElementById('val-ambientTemp'),
        status: document.getElementById('status-ambientTemp'),
        bar: document.getElementById('bar-ambientTemp'),
        max: 50 // Assuming 50C is upper bound for visualization
    },
    canopyTemp: {
        val: document.getElementById('val-canopyTemp'),
        status: document.getElementById('status-canopyTemp'),
        bar: document.getElementById('bar-canopyTemp'),
        max: 50
    },
    humidity: {
        val: document.getElementById('val-humidity'),
        status: document.getElementById('status-humidity'),
        bar: document.getElementById('bar-humidity'),
        max: 100
    }
};

const lastUpdatedEl = document.getElementById('last-updated');
const connectionDot = document.getElementById('connection-dot');
const connectionStatus = document.getElementById('connection-status');
const overallStatusText = document.getElementById('overall-status-text');
const overallStatusDesc = document.getElementById('overall-status-desc');

// Utility to apply classes
function applyStatusClass(element, statusStr) {
    // Remove old classes
    element.classList.remove('status-good', 'status-deficient', 'status-high', 'status-unknown');

    let colorClass = 'status-unknown';
    let rgbColor = '100, 116, 139'; // Slate

    if (statusStr === 'Good') {
        colorClass = 'status-good';
        rgbColor = '16, 185, 129'; // Emerald
    } else if (statusStr === 'Deficient') {
        colorClass = 'status-deficient';
        rgbColor = '59, 130, 246'; // Blue
    } else if (statusStr === 'High') {
        colorClass = 'status-high';
        rgbColor = '244, 63, 94'; // Rose
    }

    element.classList.add(colorClass);
    return rgbColor;
}

// Handle incoming data
evtSource.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.type === 'connected') {
        console.log("Connected to Stream");
        connectionDot.classList.add('active');
        connectionStatus.textContent = "Live Telemetry Active";
        return; // Ignore the initial 'connected' message string
    }

    // Update Timestamp
    if (data.timestamp) {
        const date = new Date(data.timestamp);
        lastUpdatedEl.textContent = `Last Updated: ${date.toLocaleTimeString()} (${date.toLocaleDateString()})`;
    }

    // Array to hold status results to calculate overall health
    let isHealthy = true;
    let issues = [];

    // Iterate through all 5 metrics
    Object.keys(DOM_MAP).forEach(metric => {
        if (data[metric] !== undefined && data[metric] !== null) {
            const domConfig = DOM_MAP[metric];
            const rawValue = data[metric];
            const statusStr = data.status[metric]; // Extract enriched status

            // Update Number
            domConfig.val.textContent = rawValue.toFixed(1);

            // Trigger micro-animation on text change
            domConfig.val.classList.remove('value-update');
            void domConfig.val.offsetWidth; // Trigger reflow
            domConfig.val.classList.add('value-update');

            // Update Badge
            domConfig.status.textContent = statusStr;
            const rgbColor = applyStatusClass(domConfig.status, statusStr);

            // Update Progress Bar
            const widthPercent = (rawValue / domConfig.max) * 100;
            domConfig.bar.style.width = `${Math.min(Math.max(widthPercent, 0), 100)}%`;
            domConfig.bar.style.backgroundColor = `rgb(${rgbColor})`;

            // Track health for Overall summary
            if (statusStr !== 'Good') {
                isHealthy = false;
                issues.push(`${metric.replace(/([A-Z])/g, ' $1').toLowerCase()} is ${statusStr.toLowerCase()}`);
            }
        }
    });

    // Update Overall Summary
    if (data.timestamp) {
        if (isHealthy) {
            overallStatusText.textContent = "Optimal";
            overallStatusText.className = "text-gradient"; // Back to green gradient
            overallStatusDesc.textContent = "All vitals are within nominal ranges. Your plant is thriving.";
        } else {
            overallStatusText.textContent = "Attention Required";
            // Make text red/warning instead of gradient
            overallStatusText.className = "text-accent";
            overallStatusText.style.color = "var(--status-high)";
            overallStatusText.style.background = "none";
            overallStatusText.style.webkitTextFillColor = "var(--status-high)";

            // Format issues
            overallStatusDesc.textContent = `Issues detected: ${issues.join(', ')}. Action recommended based on thresholds.`;
        }
    }
};

evtSource.onerror = (error) => {
    console.error("EventSource failed:", error);
    connectionDot.classList.remove('active');
    connectionStatus.textContent = "Connection Lost. Reconnecting...";
};
