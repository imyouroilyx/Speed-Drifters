// File: index.js (Full Version - PERFORMANCE FIX)
require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Events, ActionRowBuilder, StringSelectMenuBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const sqlite3 = require('sqlite3').verbose();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const dbPath = path.resolve(__dirname, 'speed_drifters.db');

function getLevelFromExp(exp) {
    if (exp >= 2000) return { name: 'Elite Overdrive', tier: 5, threshold: 'MAX' };
    if (exp >= 700) return { name: 'Phantom Riders', tier: 4, threshold: 2000 };
    if (exp >= 300) return { name: 'Steel Speedsters', tier: 3, threshold: 700 };
    if (exp >= 50) return { name: 'Novice Racers', tier: 2, threshold: 300 };
    return { name: 'Beginner Racers', tier: 1, threshold: 50 };
}
function calculateCrashChance(tier) {
    const crashChances = { 1: 40, 2: 35, 3: 30, 4: 25, 5: 20 };
    return crashChances[tier] || 40;
}

client.commands = new Collection();
const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
        console.log(`[INFO] Loaded command /${command.data.name}`);
    } else {
        console.log(`[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`);
    }
}

client.once(Events.ClientReady, () => {
    console.log('--------------------------------------');
    console.log(`🚀 Ready! Logged in as ${client.user.tag}`);
    console.log('Bot is now online and ready to race!');
    console.log('--------------------------------------');
});

client.on(Events.InteractionCreate, async interaction => {
    if (interaction.isChatInputCommand() || interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) { console.error(`No command matching ${interaction.commandName} was found.`); return; }
        try {
            if (interaction.isAutocomplete()) {
                await command.autocomplete(interaction);
            } else {
                if (interaction.commandName === 'raceauto') {
                    const subcommand = interaction.options.getSubcommand();
                    if (subcommand === 'start') await handleRaceAutoStart(interaction);
                    else if (subcommand === 'submit') await handleRaceAutoSubmit(interaction);
                } else if (interaction.commandName === 'race') {
                    const subcommand = interaction.options.getSubcommand();
                    if (subcommand === 'submit') {
                        await handleRaceSubmit(interaction);
                    } else {
                        await command.execute(interaction);
                    }
                } else {
                    await command.execute(interaction);
                }
            }
        } catch (error) {
            console.error(error);
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ content: 'There was an error executing this command!', ephemeral: true });
            } else {
                await interaction.reply({ content: 'There was an error executing this command!', ephemeral: true });
            }
        }
    } else if (interaction.isButton()) {
        if (interaction.customId === 'join_race_button') {
            handleJoinRaceButton(interaction);
        } else if (interaction.customId.startsWith('carlist_')) {
            handleCarListPage(interaction);
        }
    } else if (interaction.isStringSelectMenu()) {
        if (interaction.customId === 'car_select_dropdown') handleCarSelection(interaction);
        if (interaction.customId === 'mycar_select_active_car') handleMyCarSelect(interaction);
    }
});

// --- ALL HANDLER FUNCTIONS ---

async function handleMyCarSelect(interaction) {
    const selectedLicensePlate = interaction.values[0];
    const userId = interaction.user.id;
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);
    db.run('UPDATE racers SET active_license_plate = ? WHERE user_id = ?', [selectedLicensePlate, userId], function(err) {
        if (err) { db.close(); return interaction.update({ content: '❌ เกิดข้อผิดพลาดในการตั้งค่ารถ', components: [], ephemeral: true }); }
        db.close();
        interaction.update({ content: `✅ คุณได้ตั้งค่ารถทะเบียน \`${selectedLicensePlate}\` เป็นรถประจำตัวเรียบร้อยแล้ว`, components: [] });
    });
}

async function handleRaceAutoStart(interaction) {
    await interaction.deferReply({ ephemeral: false });
    const userId = interaction.user.id;
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);

    const generateRandomStat = (base, cap) => base + (Math.random() * (cap - base));

    const playerQuery = 'SELECT * FROM racers r JOIN cars c ON r.active_license_plate = c.license_plate WHERE r.user_id = ?';
    db.get(playerQuery, [userId], (err, playerData) => {
        if (err) { db.close(); return interaction.editReply(`${interaction.user}, ❌ เกิดข้อผิดพลาดในการดึงข้อมูลของคุณ`); }
        if (!playerData) { db.close(); return interaction.editReply(`${interaction.user}, ❌ ไม่พบข้อมูลของคุณหรือรถประจำตัว! ใช้ \`/register\` และ \`/mycar select\` ก่อน`); }

        db.get('SELECT * FROM race_auto_sessions WHERE user_id = ?', [userId], (err, session) => {
            if (session) { db.close(); return interaction.editReply(`${interaction.user}, ❌ คุณกำลังอยู่ในการแข่งขัน Quick Race อยู่แล้ว!`); }

            const playerPerf = playerData.min_speed + playerData.max_speed;
            const perfMargin = 50;
            const minPerf = playerPerf - perfMargin;
            const maxPerf = playerPerf + perfMargin;

            const generateAiOpponent = (callback) => {
                let modelQuery = 'SELECT * FROM car_models WHERE (base_min_speed + base_max_speed) BETWEEN ? AND ? ORDER BY RANDOM() LIMIT 1';
                db.get(modelQuery, [minPerf, maxPerf], (err, model) => {
                    if (err || !model) {
                        db.get('SELECT * FROM car_models ORDER BY RANDOM() LIMIT 1', [], (err, fallbackModel) => {
                            if (err || !fallbackModel) return callback(new Error('ไม่พบรถต้นแบบในระบบเพื่อสร้างคู่แข่ง'));
                            createOpponentFromModel(fallbackModel, callback);
                        });
                    } else {
                        createOpponentFromModel(model, callback);
                    }
                });
            };

            const createOpponentFromModel = (model, callback) => {
                const minSpeed = Math.round(generateRandomStat(model.base_min_speed, model.max_min_speed_cap));
                let maxSpeed = Math.round(generateRandomStat(model.base_max_speed, model.max_max_speed_cap));
                if (maxSpeed < minSpeed) maxSpeed = minSpeed;
                const opponentData = {
                    license_plate: 'VIRTUAL-AI',
                    model_name: `[AI] ${model.model_name}`,
                    min_speed: minSpeed,
                    max_speed: maxSpeed,
                    acceleration_chance: generateRandomStat(model.base_accel_chance, model.max_accel_cap)
                };
                callback(null, opponentData);
            };

            const choice = Math.random();
            if (choice < 0.6) {
                const opponentCarQuery = 'SELECT * FROM cars WHERE owner_id != ? AND (min_speed + max_speed) BETWEEN ? AND ? ORDER BY RANDOM() LIMIT 1';
                db.get(opponentCarQuery, [userId, minPerf, maxPerf], (err, opponent) => {
                    if (err || !opponent) {
                        generateAiOpponent((err, opponentData) => {
                            if (err) { db.close(); return interaction.editReply(`${interaction.user}, ❌ เกิดข้อผิดพลาด: ${err.message}`); }
                            insertOpponentAndStart(interaction, userId, opponentData, db);
                        });
                    } else {
                        insertOpponentAndStart(interaction, userId, opponent, db);
                    }
                });
            } else {
                generateAiOpponent((err, opponentData) => {
                    if (err) { db.close(); return interaction.editReply(`${interaction.user}, ❌ เกิดข้อผิดพลาด: ${err.message}`); }
                    insertOpponentAndStart(interaction, userId, opponentData, db);
                });
            }
        });
    });
}

function insertOpponentAndStart(interaction, userId, opponent, db) {
    const sql = `INSERT INTO race_auto_sessions (user_id, submissions_count, player_total_score, opponent_total_score, opponent_license_plate, opponent_model_name, opponent_min_speed, opponent_max_speed, opponent_accel_chance) VALUES (?, 0, 0, 0, ?, ?, ?, ?, ?)`;
    const params = [userId, opponent.license_plate, opponent.model_name, opponent.min_speed, opponent.max_speed, opponent.acceleration_chance];
    db.run(sql, params, (err) => {
        if (err) { console.error(err); db.close(); return interaction.editReply(`${interaction.user}, ❌ เกิดข้อผิดพลาดในการเริ่มเซสชั่น`); }
        db.close();
        interaction.editReply(`${interaction.user}, 🏁 **Quick Race เริ่มต้นขึ้น!**\nคุณจะต้องแข่งกับ AI ที่ขับ **${opponent.model_name} (\`${opponent.license_plate}\`)**\n\nใช้คำสั่ง \`/raceauto submit\` เพื่อส่งผลงานรอบที่ 1/5`);
    });
}

async function handleRaceAutoSubmit(interaction) {
    await interaction.deferReply({ ephemeral: false });
    const userId = interaction.user.id;
    const roleplayLink = interaction.options.getString('url');

    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);
    db.get('SELECT * FROM race_auto_sessions WHERE user_id = ?', [userId], (err, session) => {
        if (!session) { db.close(); return interaction.editReply(`${interaction.user}, ❌ คุณยังไม่ได้เริ่ม Quick Race!`); }
        if (session.submissions_count >= 5) { db.close(); return interaction.editReply(`${interaction.user}, 🏁 คุณแข่ง Quick Race ครบ 5 รอบแล้ว!`); }
        db.get('SELECT * FROM racers r JOIN cars c ON r.active_license_plate = c.license_plate WHERE r.user_id = ?', [userId], (err, playerData) => {
            if (!playerData) { db.close(); return interaction.editReply(`${interaction.user}, ❌ ไม่พบข้อมูลรถประจำตัวของคุณ`); }

            const playerLevelInfo = getLevelFromExp(playerData.exp);
            const playerCrashChance = calculateCrashChance(playerLevelInfo.tier);
            let playerAction = "";
            let opponentAction = "";

            let playerScore = Math.floor(Math.random() * (playerData.max_speed - playerData.min_speed + 1)) + playerData.min_speed;
            if (Math.random() * 100 <= playerData.acceleration_chance) {
                playerScore = Math.round(playerScore * 1.5);
                playerAction = " 🚀 **อัตราเร่งทำงาน!**";
            }
            if (Math.random() * 100 <= playerCrashChance) {
                playerScore = Math.round(playerScore / 2);
                playerAction = " 💥 **ชนเข้าอย่างจัง!**";
            }

            const opponentCrashChance = calculateCrashChance(playerLevelInfo.tier);
            let opponentScore = Math.floor(Math.random() * (session.opponent_max_speed - session.opponent_min_speed + 1)) + session.opponent_min_speed;
            if (Math.random() * 100 <= session.opponent_accel_chance) {
                opponentScore = Math.round(opponentScore * 1.5);
                opponentAction = " 🚀 **อัตราเร่งทำงาน!**";
            }
            if (Math.random() * 100 <= opponentCrashChance) {
                opponentScore = Math.round(opponentScore / 2);
                opponentAction = " 💥 **ชนเข้าอย่างจัง!**";
            }

            const newSubmissionsCount = session.submissions_count + 1;
            const newPlayerTotal = session.player_total_score + playerScore;
            const newOpponentTotal = session.opponent_total_score + opponentScore;

            db.run('UPDATE race_auto_sessions SET submissions_count = ?, player_total_score = ?, opponent_total_score = ? WHERE user_id = ?', [newSubmissionsCount, newPlayerTotal, newOpponentTotal, userId], (err) => {
                if (err) { db.close(); return interaction.editReply(`${interaction.user}, ❌ เกิดข้อผิดพลาดในการบันทึกคะแนน`); }
                let replyMessage = `${interaction.user}\n**รอบที่ ${newSubmissionsCount}/5:**\n` +
                                   `> คุณได้ **${playerScore}** แต้ม${playerAction}\n` +
                                   `> AI ได้ **${opponentScore}** แต้ม${opponentAction}`;

                if (roleplayLink) { replyMessage += `\n> 🔗 [Roleplay Link](${roleplayLink})`; }

                if (newSubmissionsCount === 5) {
                    replyMessage += `\n\n**--- จบการแข่งขัน! ---**\n**คะแนนรวมของคุณ:** ${newPlayerTotal}\n**คะแนนรวมของ AI:** ${newOpponentTotal}\n\n`;
                    if (newPlayerTotal > newOpponentTotal) {
                        replyMessage += "🏆 **ยินดีด้วย, คุณชนะ!** ได้รับ 5 EXP!";
                        db.run('UPDATE racers SET exp = exp + 5, wins = wins + 1 WHERE user_id = ?', [userId]);
                    } else if (newOpponentTotal > newPlayerTotal) {
                        replyMessage += "💔 **คุณแพ้...** พยายามใหม่ครั้งหน้านะ!";
                    } else {
                        replyMessage += "🤝 **เสมอ!** เป็นการแข่งขันที่สูสีมาก!";
                    }
                    db.run('DELETE FROM race_auto_sessions WHERE user_id = ?', [userId]);
                }
                db.close();
                interaction.editReply(replyMessage);
            });
        });
    });
}

async function handleRaceSubmit(interaction) {
    await interaction.deferReply({ ephemeral: false });
    const userId = interaction.user.id;
    const channelId = interaction.channelId;
    const roleplayLink = interaction.options.getString('url');

    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);

    db.get('SELECT * FROM race_lobbies WHERE channel_id = ?', [channelId], (err, lobby) => {
        if (err || !lobby) {
            db.close();
            return interaction.editReply({ content: '❌ ไม่สามารถใช้คำสั่งนี้ได้ที่นี่! ต้องใช้ในช่องที่เป็นล็อบบี้การแข่งขันเท่านั้น', ephemeral: true });
        }

        const participantQuery = `
            SELECT p.*, c.*, r.exp
            FROM race_participants p
            JOIN cars c ON p.license_plate = c.license_plate
            JOIN racers r ON p.user_id = r.user_id
            WHERE p.lobby_channel_id = ? AND p.user_id = ?
        `;
        db.get(participantQuery, [channelId, userId], (err, participantData) => {
            if (err) { db.close(); return interaction.editReply('❌ เกิดข้อผิดพลาดในการดึงข้อมูลผู้เข้าแข่งขัน'); }
            if (!participantData) { db.close(); return interaction.editReply('❌ คุณยังไม่ได้เข้าร่วมการแข่งขันในสนามนี้!'); }

            if (participantData.crash_count >= 3) {
                db.close();
                return interaction.editReply(` ${interaction.user}, disqualified แล้ว จะขับต่อได้ไง?`);
            }

            const playerLevelInfo = getLevelFromExp(participantData.exp);
            const playerCrashChance = calculateCrashChance(playerLevelInfo.tier);
            let actionMessage = "";
            let hasCrashed = false;

            let score = Math.floor(Math.random() * (participantData.max_speed - participantData.min_speed + 1)) + participantData.min_speed;
            if (Math.random() * 100 <= participantData.acceleration_chance) {
                score = Math.round(score * 1.5);
                actionMessage = "🚀 **อัตราเร่งทำงาน!**";
            }
            if (Math.random() * 100 <= playerCrashChance) {
                score = Math.round(score / 2);
                actionMessage = "💥 **ชนเข้าอย่างจัง!**";
                hasCrashed = true;
            }

            if (hasCrashed) {
                const newCrashCount = participantData.crash_count + 1;
                db.run('UPDATE race_participants SET crash_count = ? WHERE lobby_channel_id = ? AND user_id = ?', [newCrashCount, channelId, userId], function(err) {
                    if (err) { db.close(); return interaction.editReply('❌ เกิดข้อผิดพลาดในการอัปเดตจำนวนการชน'); }

                    let replyMessage = `${interaction.user} ได้ **${score}** แต้ม ${actionMessage}`;
                    if (newCrashCount >= 3) {
                        replyMessage += `\n\n**ชนครบ 3 ครั้ง!** ${interaction.user} ถูกบังคับให้ออกจากสนามแข่งขัน (Disqualified)!`;
                    } else {
                        replyMessage += ` (ชนไปแล้ว ${newCrashCount}/3 ครั้ง)`;
                    }
                    if(roleplayLink) replyMessage += `\n> 🔗 [Roleplay Link](${roleplayLink})`;
                    db.close();
                    interaction.editReply(replyMessage);
                });
            } else {
                let replyMessage = `${interaction.user} ได้ **${score}** แต้ม ${actionMessage}`;
                replyMessage += ` (ชนไปแล้ว ${participantData.crash_count}/3 ครั้ง)`;
                if(roleplayLink) replyMessage += `\n> 🔗 [Roleplay Link](${roleplayLink})`;
                db.close();
                interaction.editReply(replyMessage);
            }
        });
    });
}

async function handleJoinRaceButton(interaction) {
    const userId = interaction.user.id;
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);
    db.get('SELECT * FROM racers WHERE user_id = ?', [userId], (err, racer) => {
        if (err) { console.error(err); db.close(); return interaction.reply({ content: 'เกิดข้อผิดพลาด โปรดลองอีกครั้ง', ephemeral: true }); }
        if (!racer) { db.close(); return interaction.reply({ content: `${interaction.user}, ไม่ได้ลงทะเบียนแล้วจะรีบมาแข่งทำไมจ๊ะ?`, ephemeral: false }); }
        db.all('SELECT * FROM cars WHERE owner_id = ?', [userId], async (err, cars) => {
            if (err) { console.error(err); db.close(); return interaction.reply({ content: 'เกิดข้อผิดพลาด โปรดลองอีกครั้ง', ephemeral: true }); }
            if (cars.length === 0) { db.close(); return interaction.reply({ content: `${interaction.user}, ทุกคนมาดูนี่เร็ว พวกบ้านนอกไม่มีรถแต่สะเออะอยากมาลงแข่ง`, ephemeral: false }); }
            db.close();
            const carOptions = cars.map(car => ({
                label: `${car.model_name} (${car.license_plate})`,
                description: `Speed: ${car.min_speed}-${car.max_speed} | Accel: ${car.acceleration_chance}%`,
                value: car.license_plate,
            }));
            const carSelectMenu = new StringSelectMenuBuilder().setCustomId('car_select_dropdown').setPlaceholder('เลือกรถที่จะใช้ในการแข่งขันนี้').addOptions(carOptions);
            const row = new ActionRowBuilder().addComponents(carSelectMenu);
            await interaction.reply({ content: 'กรุณาเลือกรถที่จะใช้ในการแข่งขันจากเมนูด้านล่าง:', components: [row], ephemeral: true });
        });
    });
}

async function handleCarSelection(interaction) {
    await interaction.deferReply({ ephemeral: true });
    const userId = interaction.user.id;
    const channelId = interaction.channelId;
    const selectedLicensePlate = interaction.values[0];
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE);
    db.get('SELECT * FROM race_participants WHERE lobby_channel_id = ? AND user_id = ?', [channelId, userId], (err, participant) => {
        if (err) { console.error(err); db.close(); return interaction.editReply('เกิดข้อผิดพลาด โปรดลองอีกครั้ง'); }
        if (participant) { db.close(); return interaction.editReply('คุณได้เข้าร่วมการแข่งขันนี้ไปแล้ว'); }
        const sql = `INSERT INTO race_participants (lobby_channel_id, user_id, license_plate) VALUES (?, ?, ?)`;
        db.run(sql, [channelId, userId, selectedLicensePlate], async function(err) {
            if (err) { console.error(err); db.close(); return interaction.editReply('เกิดข้อผิดพลาดขณะลงทะเบียนเข้าร่วม'); }
            db.close();
            await interaction.editReply(`✅ คุณได้เข้าร่วมการแข่งขันด้วยรถทะเบียน \`${selectedLicensePlate}\` สำเร็จแล้ว!`);
            await updateLobbyEmbed(interaction.channel);
        });
    });
}

async function updateLobbyEmbed(channel) {
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);
    const channelId = channel.id;

    db.get('SELECT * FROM race_lobbies WHERE channel_id = ?', [channelId], (err, lobby) => {
        if (err || !lobby) {
            return db.close();
        }

        const participantsQuery = `
            SELECT p.user_id, c.model_name, c.license_plate
            FROM race_participants p
            JOIN cars c ON p.license_plate = c.license_plate
            WHERE p.lobby_channel_id = ?
            ORDER BY p.id ASC
        `;

        db.all(participantsQuery, [channelId], async (err, participants) => {
            if (err) {
                console.error("Error fetching participants with cars:", err);
                return db.close();
            }

            try {
                const lobbyMessage = await channel.messages.fetch(lobby.message_id);
                if (!lobbyMessage) return db.close();

                const originalEmbed = lobbyMessage.embeds[0];
                const newEmbed = new EmbedBuilder(originalEmbed.toJSON());

                const participantCount = participants.length;
                let participantList = 'ยังไม่มีใครเข้าร่วม';

                if (participantCount > 0) {
                    participantList = participants.map((p, index) =>
                        `${index + 1}. <@${p.user_id}> - *${p.model_name}* (\`${p.license_plate}\`)`
                    ).join('\n');
                }

                newEmbed.setFields(
                    { name: '👥 จำนวนที่รับ', value: `${participantCount} / ${lobby.max_players}`, inline: true },
                    originalEmbed.fields[1], // Weather
                    originalEmbed.fields[2], // Prize
                    { name: '👤 ผู้เข้าร่วม (Participants)', value: participantList }
                );

                await lobbyMessage.edit({ embeds: [newEmbed] });

            } catch (error) {
                console.error("Failed to fetch or edit lobby message:", error);
            } finally {
                db.close();
            }
        });
    });
}

async function handleCarListPage(interaction) {
    await interaction.deferUpdate();
    
    const [prefix, action, currentPageStr] = interaction.customId.split('_');
    const currentPage = parseInt(currentPageStr);
    const carsPerPage = 10;
    
    let newPage = currentPage;
    if (action === 'next') newPage++;
    if (action === 'prev') newPage--;
    
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);
    const sql = `
        SELECT c.license_plate, c.model_name, r.display_name as owner_name, r.user_id
        FROM cars c
        JOIN racers r ON c.owner_id = r.user_id
        ORDER BY r.display_name, c.model_name
    `;

    db.all(sql, [], async (err, allCars) => {
        if (err) {
            db.close();
            return; // On button error, just stop.
        }
        if (allCars.length === 0) {
            db.close();
            return;
        }

        // --- PERFORMANCE FIX ---
        // Fetch only the members required for the current page of cars
        const userIds = allCars.map(car => car.user_id);
        const guildMembers = await interaction.guild.members.fetch({ user: userIds });
        db.close();

        const totalPages = Math.ceil(allCars.length / carsPerPage);
        const embed = generateCarListEmbed(allCars, newPage, carsPerPage, guildMembers);
        const row = generateCarListButtons(newPage, totalPages);
        
        await interaction.editReply({ embeds: [embed], components: [row] });
    });
}

function generateCarListEmbed(allCars, page, carsPerPage, guildMembers) {
    const startIndex = (page - 1) * carsPerPage;
    const pageCars = allCars.slice(startIndex, startIndex + carsPerPage);

    const carListString = pageCars.map(car => {
        const member = guildMembers.get(car.user_id);
        const nameToShow = member ? member.displayName : car.owner_name;
        return `🚗 **${car.model_name}** (\`${car.license_plate}\`) - **เจ้าของ:** ${nameToShow}`;
    }).join('\n');

    return new EmbedBuilder()
        .setTitle('ทะเบียนรถทั้งหมด (Global Car List)')
        .setColor('#f1c40f')
        .setDescription(carListString)
        .setFooter({ text: `หน้า ${page} / ${Math.ceil(allCars.length / carsPerPage)}` });
}

function generateCarListButtons(page, totalPages) {
    const prevButton = new ButtonBuilder()
        .setCustomId(`carlist_prev_${page}`)
        .setLabel('ย้อนกลับ')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('◀️')
        .setDisabled(page === 1);

    const nextButton = new ButtonBuilder()
        .setCustomId(`carlist_next_${page}`)
        .setLabel('ถัดไป')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('▶️')
        .setDisabled(page === totalPages);

    return new ActionRowBuilder().addComponents(prevButton, nextButton);
}

// --- Bot Login ---
const token = process.env.DISCORD_TOKEN;
if (!token) { console.error("Error: DISCORD_TOKEN not found in .env file."); process.exit(1); }
client.login(token);