-- Solo tablas nuevas. El historial anterior queda intacto.
CREATE TABLE IF NOT EXISTS chronicles_streak_progress (
 season_id INT UNSIGNED NOT NULL,
 user_id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 days_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
 last_visit DATE DEFAULT NULL,
 PRIMARY KEY (season_id,user_id),
 CONSTRAINT fk_cs_progress_season FOREIGN KEY (season_id) REFERENCES chronicles_seasons(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE IF NOT EXISTS chronicles_streak_rewards (
 season_id INT UNSIGNED NOT NULL,
 day_number SMALLINT UNSIGNED NOT NULL,
 reward_data JSON NOT NULL,
 PRIMARY KEY (season_id,day_number),
 CONSTRAINT fk_cs_reward_season FOREIGN KEY (season_id) REFERENCES chronicles_seasons(id),
 CONSTRAINT chk_cs_reward_day CHECK (day_number BETWEEN 1 AND 366)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE IF NOT EXISTS chronicles_streak_claims (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
 season_id INT UNSIGNED NOT NULL,
 user_id VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 day_number SMALLINT UNSIGNED NOT NULL,
 reward_data JSON NOT NULL,
 status ENUM('pending','processing','delivered','error') NOT NULL DEFAULT 'pending',
 claimed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (id),
 UNIQUE KEY uq_cs_claim (season_id,user_id,day_number),
 KEY ix_cs_claim_status (status,id),
 CONSTRAINT fk_cs_claim_progress FOREIGN KEY (season_id,user_id) REFERENCES chronicles_streak_progress(season_id,user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Catálogo inicial de 90 días. No sobrescribe recompensas configuradas.
INSERT INTO chronicles_streak_rewards (season_id,day_number,reward_data)
SELECT id, 1, '{"pokedolares":300,"items":[{"code":"poke_ball","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 2, '{"pokedolares":400,"items":[{"code":"poke_ball","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 3, '{"pokedolares":500,"items":[{"code":"potion","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 4, '{"pokedolares":600,"items":[{"code":"poke_ball","quantity":5}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 5, '{"pokedolares":700,"items":[{"code":"poke_ball","quantity":5},{"code":"potion","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 6, '{"pokedolares":800,"items":[{"code":"premier_ball","quantity":5},{"code":"fresh_water","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 7, '{"pokedolares":1000,"items":[{"code":"poke_ball","quantity":10}],"keys":[1,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 8, '{"pokedolares":500,"items":[{"code":"great_ball","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 9, '{"pokedolares":650,"items":[{"code":"super_potion","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 10, '{"pokedolares":800,"items":[{"code":"great_ball","quantity":3},{"code":"revive","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 11, '{"pokedolares":950,"items":[{"code":"great_ball","quantity":5}],"keys":[1,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 12, '{"pokedolares":1100,"items":[{"code":"super_potion","quantity":5},{"code":"ether","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 13, '{"pokedolares":1250,"items":[{"code":"great_ball","quantity":5},{"code":"revive","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 14, '{"pokedolares":1500,"items":[{"code":"great_ball","quantity":8},{"code":"super_potion","quantity":3}],"keys":[0,1,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 15, '{"pokedolares":750,"items":[{"code":"ultra_ball","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 16, '{"pokedolares":1000,"items":[{"code":"hyper_potion","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 17, '{"pokedolares":1250,"items":[{"code":"ultra_ball","quantity":3},{"code":"revive","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 18, '{"pokedolares":1500,"items":[{"code":"ultra_ball","quantity":5}],"keys":[0,1,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 19, '{"pokedolares":1750,"items":[{"code":"hyper_potion","quantity":5},{"code":"ether","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 20, '{"pokedolares":2000,"items":[{"code":"ultra_ball","quantity":6},{"code":"max_revive","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 21, '{"pokedolares":2250,"items":[{"code":"ultra_ball","quantity":8},{"code":"hyper_potion","quantity":4}],"keys":[0,1,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 22, '{"pokedolares":1000,"items":[{"code":"dusk_ball","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 23, '{"pokedolares":1300,"items":[{"code":"quick_ball","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 24, '{"pokedolares":1600,"items":[{"code":"full_restore","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 25, '{"pokedolares":1900,"items":[{"code":"dusk_ball","quantity":5},{"code":"quick_ball","quantity":2}],"keys":[0,1,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 26, '{"pokedolares":2200,"items":[{"code":"full_restore","quantity":4}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 27, '{"pokedolares":2600,"items":[{"code":"quick_ball","quantity":6},{"code":"max_revive","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 28, '{"pokedolares":3000,"items":[{"code":"dusk_ball","quantity":8},{"code":"quick_ball","quantity":5}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 29, '{"pokedolares":1500,"items":[{"code":"ultra_ball","quantity":5},{"code":"full_restore","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 30, '{"pokedolares":1800,"items":[{"code":"quick_ball","quantity":5}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 31, '{"pokedolares":2200,"items":[{"code":"max_revive","quantity":3},{"code":"full_restore","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 32, '{"pokedolares":2600,"items":[{"code":"dusk_ball","quantity":8}],"keys":[0,1,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 33, '{"pokedolares":3000,"items":[{"code":"ultra_ball","quantity":10},{"code":"ether","quantity":4}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 34, '{"pokedolares":3500,"items":[{"code":"quick_ball","quantity":8},{"code":"max_revive","quantity":4}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 35, '{"pokedolares":4000,"items":[{"code":"ultra_ball","quantity":12},{"code":"full_restore","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 36, '{"pokedolares":2000,"items":[{"code":"protein","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 37, '{"pokedolares":2500,"items":[{"code":"calcium","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 38, '{"pokedolares":3000,"items":[{"code":"carbos","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 39, '{"pokedolares":3500,"items":[{"code":"protein","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 40, '{"pokedolares":4000,"items":[{"code":"calcium","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 41, '{"pokedolares":4500,"items":[{"code":"carbos","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 42, '{"pokedolares":5000,"items":[{"code":"protein","quantity":6},{"code":"calcium","quantity":5},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 43, '{"pokedolares":2000,"items":[{"code":"protein","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 44, '{"pokedolares":2500,"items":[{"code":"protein","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 45, '{"pokedolares":3000,"items":[{"code":"protein","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 46, '{"pokedolares":3500,"items":[{"code":"protein","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 47, '{"pokedolares":4000,"items":[{"code":"protein","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 48, '{"pokedolares":4500,"items":[{"code":"protein","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 49, '{"pokedolares":5000,"items":[{"code":"protein","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 50, '{"pokedolares":2000,"items":[{"code":"calcium","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 51, '{"pokedolares":2500,"items":[{"code":"calcium","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 52, '{"pokedolares":3000,"items":[{"code":"calcium","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 53, '{"pokedolares":3500,"items":[{"code":"calcium","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 54, '{"pokedolares":4000,"items":[{"code":"calcium","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 55, '{"pokedolares":4500,"items":[{"code":"calcium","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 56, '{"pokedolares":5000,"items":[{"code":"calcium","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 57, '{"pokedolares":2000,"items":[{"code":"carbos","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 58, '{"pokedolares":2500,"items":[{"code":"carbos","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 59, '{"pokedolares":3000,"items":[{"code":"carbos","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 60, '{"pokedolares":3500,"items":[{"code":"carbos","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 61, '{"pokedolares":4000,"items":[{"code":"carbos","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 62, '{"pokedolares":4500,"items":[{"code":"carbos","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 63, '{"pokedolares":5000,"items":[{"code":"carbos","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 64, '{"pokedolares":2000,"items":[{"code":"protein","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 65, '{"pokedolares":2500,"items":[{"code":"protein","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 66, '{"pokedolares":3000,"items":[{"code":"protein","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 67, '{"pokedolares":3500,"items":[{"code":"protein","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 68, '{"pokedolares":4000,"items":[{"code":"protein","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 69, '{"pokedolares":4500,"items":[{"code":"protein","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 70, '{"pokedolares":5000,"items":[{"code":"protein","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 71, '{"pokedolares":2000,"items":[{"code":"calcium","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 72, '{"pokedolares":2500,"items":[{"code":"calcium","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 73, '{"pokedolares":3000,"items":[{"code":"calcium","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 74, '{"pokedolares":3500,"items":[{"code":"calcium","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 75, '{"pokedolares":4000,"items":[{"code":"calcium","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 76, '{"pokedolares":4500,"items":[{"code":"calcium","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 77, '{"pokedolares":5000,"items":[{"code":"calcium","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 78, '{"pokedolares":2000,"items":[{"code":"carbos","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 79, '{"pokedolares":2500,"items":[{"code":"carbos","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 80, '{"pokedolares":3000,"items":[{"code":"carbos","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 81, '{"pokedolares":3500,"items":[{"code":"carbos","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 82, '{"pokedolares":4000,"items":[{"code":"carbos","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 83, '{"pokedolares":4500,"items":[{"code":"carbos","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 84, '{"pokedolares":5000,"items":[{"code":"carbos","quantity":11},{"code":"mint_timid","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 85, '{"pokedolares":2000,"items":[{"code":"protein","quantity":2}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 86, '{"pokedolares":2500,"items":[{"code":"protein","quantity":3}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 87, '{"pokedolares":3000,"items":[{"code":"protein","quantity":3},{"code":"mint_adamant","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 88, '{"pokedolares":3500,"items":[{"code":"protein","quantity":5},{"code":"ultra_ball","quantity":6}],"keys":[0,0,1,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 89, '{"pokedolares":4000,"items":[{"code":"protein","quantity":5},{"code":"mint_modest","quantity":1}],"keys":[0,0,0,0]}' FROM chronicles_seasons WHERE code='chronicles-2'
UNION ALL
SELECT id, 90, '{"pokedolares":5000,"items":[{"code":"protein","quantity":5},{"code":"mint_jolly","quantity":1}],"keys":[0,0,0,1]}' FROM chronicles_seasons WHERE code='chronicles-2'
ON DUPLICATE KEY UPDATE day_number = VALUES(day_number);
