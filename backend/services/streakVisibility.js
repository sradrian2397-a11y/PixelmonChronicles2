// Visibility is based on the player's earned login days, not the season's calendar date.
// During setup the catalog stays secret, including after resetting the season to demo.
export function streakVisibility(state,daysCount){
 const duration=Number(state.duration_days);
 if(!Number.isSafeInteger(duration)||duration<1||duration>366)throw Error('Duración de temporada inválida');
 const raw=Number(daysCount);
 const earned=Number.isSafeInteger(raw)&&raw>=0?Math.min(duration,raw):0;
 const revealedThrough=['active','finished'].includes(state.status)?earned:0;
 return {
  revealedThrough,
  visibleWeek:Math.max(1,Math.ceil(earned/7)),
  totalWeeks:Math.ceil(duration/7),
 };
}
export async function visibleStreakRewards(db,seasonId,revealedThrough){
 if(!Number.isSafeInteger(revealedThrough)||revealedThrough<0||revealedThrough>366)throw Error('Límite de recompensas inválido');
 if(!revealedThrough)return [];
 const [rows]=await db.execute('SELECT day_number,reward_data FROM chronicles_streak_rewards WHERE season_id=? AND day_number<=? ORDER BY day_number',[seasonId,revealedThrough]);
 // Defensive second filter: only authorized days may enter the response.
 return rows.filter(r=>Number.isSafeInteger(Number(r.day_number))&&Number(r.day_number)>=1&&Number(r.day_number)<=revealedThrough);
}
