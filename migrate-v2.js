// File: migrate-v2.js
// This script adds support for the raceauto feature.

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./speed_drifters.db', sqlite3.OPEN_READWRITE, (err) => {
    if (err) return console.error('Error opening database:', err.message);
    console.log('✅ Connected to the Speed Drifters database for migration v2.');
});

db.serialize(() => {
    console.log('🚀 Starting database migration v2...');

    // Migration 1: Add 'active_license_plate' to racers table
    db.run(`ALTER TABLE racers ADD COLUMN active_license_plate TEXT`, (err) => {
        if (err) {
            if (err.message.includes('duplicate column name')) {
                console.log("Migration unnecessary: 'active_license_plate' column already exists in 'racers'.");
            } else {
                console.error("Error migrating 'racers' table:", err.message);
            }
        } else {
            console.log("✅ Migration successful: 'active_license_plate' column added to 'racers'.");
        }
    });

    // Migration 2: Create 'race_auto_sessions' table
    db.run(
        'CREATE TABLE IF NOT EXISTS race_auto_sessions (' +
        'user_id TEXT PRIMARY KEY, ' +
        'submissions_count INTEGER NOT NULL, ' +
        'player_total_score INTEGER NOT NULL, ' +
        'opponent_total_score INTEGER NOT NULL, ' +
        'opponent_license_plate TEXT NOT NULL, ' +
        'opponent_model_name TEXT NOT NULL, ' +
        'opponent_min_speed INTEGER NOT NULL, ' +
        'opponent_max_speed INTEGER NOT NULL, ' +
        'opponent_accel_chance REAL NOT NULL' +
        ')', (err) => {
        if (err) console.error("Error creating 'race_auto_sessions' table:", err.message);
        else console.log("✅ Migration successful: 'race_auto_sessions' table is ready.");
    }
);

    console.log('🏁 Migration process v2 complete.');
});

db.close((err) => {
    if (err) return console.error('Error closing database:', err.message);
    console.log('Connection closed.');
});