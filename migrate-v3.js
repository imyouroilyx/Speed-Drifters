// File: migrate-v3.js
// This script adds the crash_count column for the new race submission system.

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./speed_drifters.db', sqlite3.OPEN_READWRITE, (err) => {
    if (err) return console.error('Error opening database:', err.message);
    console.log('✅ Connected to the database for migration v3.');
});

db.serialize(() => {
    console.log('🚀 Starting database migration v3...');

    const migrationSql = `ALTER TABLE race_participants ADD COLUMN crash_count INTEGER DEFAULT 0`;

    db.run(migrationSql, (err) => {
        if (err) {
            if (err.message.includes('duplicate column name')) {
                console.log("Migration unnecessary: 'crash_count' column already exists in 'race_participants'.");
            } else {
                console.error("Error migrating 'race_participants' table:", err.message);
            }
        } else {
            console.log("✅ Migration successful: 'crash_count' column added to 'race_participants'.");
        }
    });

    console.log('🏁 Migration process v3 complete.');
});

db.close((err) => {
    if (err) return console.error('Error closing database:', err.message);
    console.log('Connection closed.');
});