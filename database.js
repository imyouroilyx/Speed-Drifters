// File: database.js (FINAL STRUCTURE - UPDATED)
const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./speed_drifters.db', sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
    if (err) return console.error(err.message);
    console.log('✅ Connected to the Speed Drifters SQLite database.');
});
db.serialize(() => {
    console.log('🚀 Initializing database tables...');
    db.run('CREATE TABLE IF NOT EXISTS racers (user_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, level INTEGER DEFAULT 1, exp INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, active_license_plate TEXT)', (err) => { if (err) console.error("Error creating 'racers' table:", err.message); else console.log("Table 'racers' is ready."); });
    db.run('CREATE TABLE IF NOT EXISTS car_models (model_name TEXT PRIMARY KEY, base_min_speed INTEGER NOT NULL, base_max_speed INTEGER NOT NULL, max_min_speed_cap INTEGER NOT NULL, max_max_speed_cap INTEGER NOT NULL, base_accel_chance REAL NOT NULL, max_accel_cap REAL NOT NULL)', (err) => { if (err) console.error("Error creating 'car_models' table:", err.message); else console.log("Table 'car_models' is ready."); });
    db.run('CREATE TABLE IF NOT EXISTS cars (license_plate TEXT PRIMARY KEY, owner_id TEXT NOT NULL, model_name TEXT NOT NULL, min_speed INTEGER NOT NULL, max_speed INTEGER NOT NULL, acceleration_chance REAL NOT NULL, FOREIGN KEY (owner_id) REFERENCES racers(user_id), FOREIGN KEY (model_name) REFERENCES car_models(model_name))', (err) => { if (err) console.error("Error creating 'cars' table:", err.message); else console.log("Table 'cars' is ready."); });
    db.run('CREATE TABLE IF NOT EXISTS race_lobbies (channel_id TEXT PRIMARY KEY, message_id TEXT, status TEXT NOT NULL, max_players INTEGER NOT NULL, weather TEXT NOT NULL, prize_mode TEXT NOT NULL, prize_xp INTEGER, prize_money INTEGER)', (err) => { if (err) console.error("Error creating 'race_lobbies' table:", err.message); else console.log("Table 'race_lobbies' is ready."); });
    
    // --- MODIFIED LINE ---
    db.run('CREATE TABLE IF NOT EXISTS race_participants (id INTEGER PRIMARY KEY AUTOINCREMENT, lobby_channel_id TEXT NOT NULL, user_id TEXT NOT NULL, license_plate TEXT NOT NULL, total_score INTEGER DEFAULT 0, submissions_count INTEGER DEFAULT 0, crash_count INTEGER DEFAULT 0, UNIQUE(lobby_channel_id, user_id))', (err) => { if (err) console.error("Error creating 'race_participants' table:", err.message); else console.log("Table 'race_participants' is ready."); });
    
    db.run('CREATE TABLE IF NOT EXISTS race_auto_sessions (user_id TEXT PRIMARY KEY, submissions_count INTEGER NOT NULL, player_total_score INTEGER NOT NULL, opponent_total_score INTEGER NOT NULL, opponent_license_plate TEXT NOT NULL, opponent_model_name TEXT NOT NULL, opponent_min_speed INTEGER NOT NULL, opponent_max_speed INTEGER NOT NULL, opponent_accel_chance REAL NOT NULL)', (err) => { if (err) console.error("Error creating 'race_auto_sessions' table:", err.message); else console.log("Table 'race_auto_sessions' is ready."); });
    console.log('🏁 Database initialization complete.');
});
db.close((err) => {
    if (err) return console.error(err.message);
    console.log('✅ Connection closed after setup.');
});