-- MariaDB/XAMPP. No modifica fechas ni recompensas.
-- 0 = Ultraespacio cerrado hasta que se configure desde Administracion de temporada.
ALTER TABLE chronicles_seasons ADD COLUMN IF NOT EXISTS ultraspace_week TINYINT UNSIGNED NOT NULL DEFAULT 0;
SHOW COLUMNS FROM chronicles_seasons LIKE 'ultraspace_week';
