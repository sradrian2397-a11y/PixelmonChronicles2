SELECT id, code, name, start_date, duration_days FROM chronicles_seasons;
SELECT s.code, w.week_number, w.max_level
FROM chronicles_season_weeks w JOIN chronicles_seasons s ON s.id = w.season_id
ORDER BY s.id, w.week_number;
