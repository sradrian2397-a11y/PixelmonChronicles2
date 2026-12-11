import { Rcon } from 'rcon-client';
import { pool } from './config/db.js';

// ⚠️ CONFIGURACIÓN DE TU SERVIDOR LOCAL
const RCON_CONFIG = {
    host: "127.0.0.1", 
    port: 25575, // El puerto que pusiste en server.properties
    password: "probandorcon" // 🔥 CAMBIA ESTO por tu contraseña real
};

async function processPendingGacha() {
    try {
        // 1. Buscamos usuarios con comandos pendientes en la base de datos
        const [users] = await pool.query(
            'SELECT id, minecraftuser, pending_gacha FROM users WHERE pending_gacha IS NOT NULL AND pending_gacha != ""'
        );

        if (users.length === 0) return; // Si no hay nada, no hace nada

        // 2. Conectamos a Minecraft
        const rcon = await Rcon.connect(RCON_CONFIG);
        console.log("🔌 Conectado a Minecraft por RCON");

        for (const user of users) {
            // Separamos los comandos por si el usuario tiró varias veces
            const commands = user.pending_gacha.split('||');
            let success = true;

            for (let cmd of commands) {
                if (!cmd.trim()) continue;

                // 🔥 AQUÍ REEMPLAZAMOS %player% POR EL NICK REAL
                const finalCommand = cmd.replace(/%player%/g, user.minecraftuser);
                
                console.log(`⚡ Enviando a Minecraft: ${finalCommand}`);
                
                // Enviamos el comando al juego
                await rcon.send(finalCommand);
            }

            if (success) {
                // 3. Limpiamos la base de datos para que no se le vuelva a dar
                await pool.query('UPDATE users SET pending_gacha = NULL WHERE id = ?', [user.id]);
                console.log(`✅ Recompensa entregada a ${user.minecraftuser}`);
            }
        }

        rcon.end(); // Cerramos la conexión
    } catch (error) {
        // Si el servidor está apagado, esto evitará que el script explote
        if (error.code === 'ECONNREFUSED') return; 
        console.error("❌ Error en RCON:", error);
    }
}

// Bucle infinito cada 3 segundos
console.log("🤖 Worker de Minecraft iniciado y escuchando la base de datos...");
setInterval(processPendingGacha, 3000);