// This is the updated backend server.
// It now includes logic to calculate last seen time and predict a user's location.

const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const csv = require('csv-parser');

const app = express();
const port = 3000;

app.use(cors());

// In-memory data storage
let profiles = [];
let activities = [];

// Helper function to read a CSV file
const loadCSVData = (filePath, dataArray) => {
    return new Promise((resolve, reject) => {
        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (row) => dataArray.push(row))
            .on('end', () => {
                console.log(`- ${path.basename(filePath)} loaded successfully.`);
                resolve();
            })
            .on('error', reject);
    });
};

// --- API ENDPOINTS ---

app.get('/api/profiles', (req, res) => {
    res.json(profiles);
});

app.get('/api/all-activities', (req, res) => {
    res.json(activities);
});

// MODIFIED ENDPOINT: Now includes alert and prediction logic
app.get('/api/activity/:entity_id', (req, res) => {
    const { entity_id } = req.params;
    const personActivities = activities
        .filter(a => a.entity_id === entity_id)
        .sort((a, b) => new Date(b.event_timestamp.replace(' ', 'T') + 'Z') - new Date(a.event_timestamp.replace(' ', 'T') + 'Z'));

    // --- Alert & Prediction Logic ---
    let lastSeenTimestamp = null;
    let predictedLocation = 'Unknown';

    if (personActivities.length > 0) {
        // The first activity in the sorted list is the latest one
        lastSeenTimestamp = personActivities[0].event_timestamp;

        // Simple Prediction: Find the most frequent location
        const locationCounts = personActivities.reduce((acc, activity) => {
            const location = activity.event_location;
            if (location && location !== 'Campus System') {
                acc[location] = (acc[location] || 0) + 1;
            }
            return acc;
        }, {});

        if (Object.keys(locationCounts).length > 0) {
            predictedLocation = Object.keys(locationCounts).reduce((a, b) => locationCounts[a] > locationCounts[b] ? a : b);
        }
    }

    res.json({
        activities: personActivities,
        last_seen: lastSeenTimestamp,
        predicted_location: predictedLocation
    });
});


// --- SERVER INITIALIZATION ---
const dataFolderPath = path.join(__dirname, 'Data files');
const requiredFiles = ['student or staff profiles.csv', 'merge_campus_data.csv'];

try {
    if (!fs.existsSync(dataFolderPath)) throw new Error(`Could not find the "Data files" directory.`);
    for (const file of requiredFiles) {
        if (!fs.existsSync(path.join(dataFolderPath, file))) {
            throw new Error(`Could not find: "${file}" inside the "Data files" folder.`);
        }
    }
} catch (error) {
    console.error('--- SETUP ERROR ---');
    console.error(error.message);
    process.exit(1);
}

console.log('Starting server and loading data...');
Promise.all([
    loadCSVData(path.join(dataFolderPath, 'student or staff profiles.csv'), profiles),
    loadCSVData(path.join(dataFolderPath, 'merge_campus_data.csv'), activities)
]).then(() => {
    app.listen(port, () => {
        console.log('\nData loaded. Server is now running!');
        console.log(`You can now open the dashboard.html file in your browser.`);
        console.log(`Backend is listening at http://localhost:${port}`);
    });
}).catch(error => {
    console.error('Failed to load CSV data:', error);
    process.exit(1);
});

