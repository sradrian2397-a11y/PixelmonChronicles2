import test from 'node:test';
import assert from 'node:assert/strict';
import { localDate, seasonState, validateSchedule } from '../services/seasonCalendar.js';
const levels = [15,25,40,60,80,100];
const weeks = levels.map((max_level,i) => ({week_number:i+1,max_level}));
const season = {code:'test',name:'Test',start_date:'2027-03-25',duration_days:90};
test('borrador y programada', () => {
    assert.equal(seasonState({...season,start_date:null},weeks,'2027-03-24').status,'draft');
    assert.equal(seasonState(season,weeks,'2027-03-24').status,'scheduled');
});
test('día 1, 7 y 8; cambio horario de verano', () => {
    assert.equal(seasonState(season,weeks,'2027-03-25').day,1);
    assert.equal(seasonState(season,weeks,'2027-03-31').week,1);
    assert.equal(seasonState(season,weeks,'2027-04-01').week,2);
    assert.equal(seasonState(season,weeks,'2027-04-01').max_level,25);
    assert.equal(localDate(new Date('2027-03-28T22:30:00Z')),'2027-03-29');
});
test('endgame retiene reglas de semana 6; cierre día 91', () => {
    const s = seasonState(season,weeks,'2027-05-06');
    assert.equal(s.week,7); assert.equal(s.progression_week,6); assert.equal(s.max_level,100);
    assert.equal(seasonState(season,weeks,'2027-06-22').day,90);
    assert.equal(seasonState(season,weeks,'2027-06-23').status,'finished');
});
test('valida fechas, duración y niveles', () => {
    const valid = {start_date:'2027-04-01',duration_days:90,max_levels:levels};
    assert.deepEqual(validateSchedule(valid,'2027-03-25'),valid);
    for(const bad of [{start_date:'2027-02-30'},{start_date:'2027-03-24'},{duration_days:41},{max_levels:[15,25,40,60,80,101]},{max_levels:[15,25,20,60,80,100]}])
        assert.throws(() => validateSchedule({...valid,...bad},'2027-03-25'));
});
