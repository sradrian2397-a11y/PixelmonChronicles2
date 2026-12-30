SELECT s.code, COUNT(r.day_number) AS rewards, MIN(r.day_number) AS first_day, MAX(r.day_number) AS last_day
FROM chronicles_seasons s LEFT JOIN chronicles_streak_rewards r ON r.season_id=s.id
WHERE s.code='chronicles-2' GROUP BY s.code;
SELECT COUNT(*) AS progress_rows FROM chronicles_streak_progress;
SELECT COUNT(*) AS claim_rows FROM chronicles_streak_claims;
