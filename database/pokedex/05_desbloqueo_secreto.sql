-- Configuración privada. No añade tipos por defecto ni modifica el calendario.
CREATE TABLE IF NOT EXISTS chronicles_pokedex_type_weeks (
 season_id INT UNSIGNED NOT NULL,
 type_code ENUM('NORMAL','FIRE','WATER','ELECTRIC','GRASS','ICE','FIGHTING','POISON','GROUND','FLYING','PSYCHIC','BUG','ROCK','GHOST','DRAGON','DARK','STEEL','FAIRY') NOT NULL,
 week_number TINYINT UNSIGNED NOT NULL,
 PRIMARY KEY (season_id,type_code),
 CONSTRAINT fk_pdx_unlock_week FOREIGN KEY (season_id,week_number)
 REFERENCES chronicles_season_weeks(season_id,week_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
