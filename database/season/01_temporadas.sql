-- Chronicles 2: solo tablas nuevas. MariaDB 10.4+, utf8mb4.
CREATE TABLE IF NOT EXISTS chronicles_seasons (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    start_date DATE DEFAULT NULL,
    duration_days SMALLINT UNSIGNED NOT NULL DEFAULT 90,
    PRIMARY KEY (id),
    UNIQUE KEY uq_chronicles_season_code (code),
    CONSTRAINT chk_chronicles_duration CHECK (duration_days BETWEEN 42 AND 366)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS chronicles_season_weeks (
    season_id INT UNSIGNED NOT NULL,
    week_number TINYINT UNSIGNED NOT NULL,
    max_level TINYINT UNSIGNED NOT NULL,
    PRIMARY KEY (season_id, week_number),
    CONSTRAINT fk_chronicles_week_season FOREIGN KEY (season_id)
        REFERENCES chronicles_seasons(id),
    CONSTRAINT chk_chronicles_week CHECK (week_number BETWEEN 1 AND 6),
    CONSTRAINT chk_chronicles_level CHECK (max_level BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Reejecutar la migración no modifica una fecha ni niveles ya configurados.
INSERT INTO chronicles_seasons (code, name, duration_days)
VALUES ('chronicles-2', 'Pixelmon Chronicles 2', 90)
ON DUPLICATE KEY UPDATE code = VALUES(code);

INSERT INTO chronicles_season_weeks (season_id, week_number, max_level)
SELECT s.id, w.week_number, w.max_level
FROM chronicles_seasons s
CROSS JOIN (
  SELECT 1 AS week_number, 15 AS max_level UNION ALL
  SELECT 2, 25 UNION ALL SELECT 3, 40 UNION ALL
  SELECT 4, 60 UNION ALL SELECT 5, 80 UNION ALL SELECT 6, 100
) w
WHERE s.code = 'chronicles-2'
ON DUPLICATE KEY UPDATE week_number = VALUES(week_number);
