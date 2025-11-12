// File: migrate.js
// This script is for applying changes to an existing database without deleting it.

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./speed_drifters.db', sqlite3.OPEN_READWRITE, (err) => {
    if (err) {
        return console.error('Error opening database:', err.message);
    }
    console.log('✅ Connected to the Speed Drifters database for migration.');
});

db.serialize(() => {
    console.log('🚀 Starting database migration...');

    // Migration: Add the 'wins' column to the 'racers' table if it doesn't exist
    const migrationSql = `ALTER TABLE racers ADD COLUMN wins INTEGER DEFAULT 0`;

    db.run(migrationSql, (err) => {
        if (err) {
            // It's common for this to error if the column already exists. We can safely ignore that.
            if (err.message.includes('duplicate column name')) {
                console.log("Migration unnecessary: 'wins' column already exists in 'racers' table.");
            } else {
                // For other errors, we should see them.
                console.error('Error during migration:', err.message);
            }
        } else {
            console.log("✅ Migration successful: 'wins' column added to 'racers' table.");
        }
    });

    console.log('🏁 Migration process complete.');
});

db.close((err) => {
    if (err) {
        return console.error('Error closing database:', err.message);
    }
    console.log('Connection closed.');
});