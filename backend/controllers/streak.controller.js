import { recordVisit, playerStreak, claimReward, adminStreak, saveReward } from '../services/streak.service.js';
const handle = fn => async (req,res) => {
  try { res.json(await fn(req)); }
  catch(e) {
    if ([400,401,403,409].includes(e.status)) return res.status(e.status).json({message:e.message});
    console.error('[streak]',e.code || e.name);
    res.status(500).json({message:'No se pudo completar la operación.'});
  }
};
export const getStreak=handle(req=>playerStreak(req.user.id));
export const visitStreak=handle(async req=>{await recordVisit(req.user.id); return playerStreak(req.user.id);});
export const claimStreak=handle(req=>claimReward(req.user.id,req.body?.dayToClaim,req.body?.test??false));
export const getAdminStreak=handle(req=>adminStreak(req.user.id));
export const manageReward=handle(req=>saveReward(req.user.id,req.body?.day,req.body?.reward_data));
