import { recordVisit } from '../services/streak.service.js';
import { localDate } from '../services/seasonCalendar.js';

export const getYYYYMMDD = date => localDate(date instanceof Date ? date : new Date(date));
export const checkAndUpdateStreak = async userId => Number((await recordVisit(userId)).days_count);
