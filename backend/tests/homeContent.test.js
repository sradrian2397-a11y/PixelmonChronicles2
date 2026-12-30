import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOME_SECTIONS, validateHomeSection, validateHomeUpdate, homePublicContent, homeCalendar } from '../services/homeContentRules.js';
import { createHomeContent } from '../services/homeContent.service.js';

const defaults=JSON.parse(readFileSync(new URL('../data/home-content-v11.json',import.meta.url),'utf8'));
const fresh=()=>JSON.parse(JSON.stringify(defaults));
const season=(week=1,status='active')=>({
    status,start_date:'2027-01-04',end_date:'2027-04-03',duration_days:90,
    day:status==='active'?(week-1)*7+1:null,week:status==='active'?week:null,
    progression_week:status==='active'?Math.min(week,6):null,max_level:100,next_week_date:'2027-01-11',
    weeks:[15,25,40,60,80,100].map((max_level,i)=>({week_number:i+1,max_level})),
    ultraspace_week:4, private_pokemon_types:['secret']
});
test('seed validates, preserves original lore, all sixteen mods and local download',()=>{
    for(const key of HOME_SECTIONS) assert.deepEqual(validateHomeSection(key,defaults[key]),defaults[key]);
    assert.equal(defaults.mods.items.length,16);
    assert.equal(defaults.mods.packUrl,'/download/Mods_Pixelmon_Chronicles.zip');
    assert.equal(defaults.mods.curseforgeCode,'');
    assert.match(defaults.intro.text,/Arceus/);
    assert.deepEqual(defaults.weekly.weeks.map(w=>w.week),[1,2,3,4,5,6,7]);
    assert.ok(defaults.weekly.weeks.every(w=>!w.published&&!w.text));
});
test('unpublished text and hidden mod links are absent from public result, published future norms are visible',()=>{
    const s=fresh();
    s.general={text:'PRIVATE GENERAL',published:false};
    s.intro.published=false;
    s.intro.text='PRIVATE STORY';
    s.mods.items.push({name:'PRIVATE MOD',url:'https://example.com/private',visible:false});
    s.weekly.weeks[2].text='PRIVATE WEEK 3';
    s.weekly.weeks[6]={week:7,text:'Public rule seven',published:true};
    const out=homePublicContent(s);
    assert.equal(out.intro,null);
    assert.equal(out.general,'');
    assert.equal(out.mods.items.length,16);
    assert.equal(out.weekly[2].text,'');
    assert.equal(out.weekly[6].text,'Public rule seven');
    assert.doesNotMatch(JSON.stringify(out),/PRIVATE|example\.com\/private/);
    assert.ok(out.mods.items.every(m=>!Object.hasOwn(m,'visible')));
});
test('calendar separates seven editorial weeks from six level caps and exposes no secret fields',()=>{
    assert.equal(homeCalendar(season(6)).ruleWeek,6);
    assert.equal(homeCalendar(season(7)).ruleWeek,7);
    assert.equal(homeCalendar(season(13)).ruleWeek,7);
    assert.equal(homeCalendar(season(13)).week,13);
    assert.equal(homeCalendar(season(13)).progression_week,6);
    assert.equal(homeCalendar(season(1,'draft')).ruleWeek,1);
    assert.equal(homeCalendar(season(1,'scheduled')).ruleWeek,1);
    assert.equal(homeCalendar(season(1,'finished')).ruleWeek,7);
    const out=JSON.stringify(homeCalendar(season(7)));
    assert.doesNotMatch(out,/ultraspace|private_pokemon|secret/);
});
test('rejects unknown sections, invalid revisions, oversized text and unpublished shape tricks',()=>{
    const fail=(f)=>assert.throws(f,{status:400});
    fail(()=>validateHomeSection('unknown',{}));
    fail(()=>validateHomeUpdate('general',{revision:0,content:defaults.general}));
    fail(()=>validateHomeUpdate('general',{revision:'1',content:defaults.general}));
    fail(()=>validateHomeUpdate('general',{revision:1,content:defaults.general,role:'admin'}));
    fail(()=>validateHomeSection('general',{text:'',published:true}));
    fail(()=>validateHomeSection('general',{text:'x'.repeat(16001),published:false}));
    fail(()=>validateHomeSection('general',{text:'test',published:'true'}));
    fail(()=>validateHomeSection('general',{text:'\u0000',published:false}));
    fail(()=>validateHomeSection('mods',{items:Array(201).fill(defaults.mods.items[0]),packUrl:'',curseforgeCode:''}));
});
test('weekly section accepts exactly seven ordered entries and no duplicates',()=>{
    const bad=fresh().weekly;
    bad.weeks.push({week:8,text:'',published:false});
    assert.throws(()=>validateHomeSection('weekly',bad),{status:400});
    bad.weeks.pop();bad.weeks[1].week=1;
    assert.throws(()=>validateHomeSection('weekly',bad),{status:400});
});
test('URL allowlist blocks javascript/data/http, credentials, local traversal and arbitrary local URLs',()=>{
    const base=()=>({items:[{name:'Mod',url:'',visible:true}],packUrl:'',curseforgeCode:''});
    for(const url of ['javascript:alert(1)','data:text/html,hi','http://example.com','https://user:pass@example.com','//example.com','/download/x.zip','https://example.com/\npath','https://example.com/'+ 'á'.repeat(1000)]){
        const input=base();input.items[0].url=url;
        assert.throws(()=>validateHomeSection('mods',input),{status:400});
    }
    for(const url of ['/download/../secrets.zip','/download/%2e%2e.zip','/img/a.zip','/download/file.exe','/download//evil.zip']){
        const input=base();input.packUrl=url;
        assert.throws(()=>validateHomeSection('mods',input),{status:400});
    }
    const input=base();input.items[0].url='https://example.com/mod';input.packUrl='/download/pack.zip';
    assert.deepEqual(validateHomeSection('mods',input),input);
});
function mock({role='administrador',revision=1,missing=false,legacyMods=false}={}) {
    const rows=HOME_SECTIONS.filter(k=>!missing||k!=='weekly').map(section_key=>({section_key,payload:JSON.stringify(defaults[section_key]),revision}));
    if(legacyMods){
        const row=rows.find(r=>r.section_key==='mods');
        const legacy=JSON.parse(row.payload);
        delete legacy.curseforgeCode;
        row.payload=JSON.stringify(legacy);
    }
    const calls=[];
    const execute=async(sql,params)=>{
        calls.push({sql,params});
        if(sql.startsWith('SELECT rol'))return [[{rol:role}]];
        if(sql.startsWith('SELECT section_key'))return [rows];
        if(sql.startsWith('UPDATE chronicles_home_content')){
            const [payload,section,expected]=params;
            const row=rows.find(r=>r.section_key===section&&r.revision===expected);
            if(!row)return [{affectedRows:0}];
            row.payload=payload;row.revision++;
            return [{affectedRows:1}];
        }
        throw new Error('Unexpected SQL '+sql);
    };
    const db={execute,beginTransaction:async()=>calls.push('begin'),commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>calls.push('release')};
    const pool={execute,getConnection:async()=>db};
    return {calls,rows,api:createHomeContent({pool,getSeason:async()=>({state:season(9)})})};
}
test('public service reads only content and public calendar, and admin response holds revisions',async()=>{
    const {api,calls}=mock();
    const publicData=await api.publicHome();
    assert.equal(publicData.season.ruleWeek,7);
    assert.equal(publicData.content.mods.items.length,16);
    assert.ok(!JSON.stringify(publicData).includes('revision'));
    const admin=await api.getAdmin('2');
    assert.equal(admin.sections.mods.revision,1);
    assert.equal(admin.sections.mods.content.items[0].visible,true);
    assert.ok(calls.every(c=>typeof c==='object'&&c.sql.startsWith('SELECT')));
});
test('database role, not the token role, controls both admin reads and writes',async()=>{
    const {api,calls}=mock({role:'usuario'});
    await assert.rejects(api.getAdmin('2'),{status:403});
    await assert.rejects(api.updateAdmin('2','general',{revision:1,content:{text:'New',published:true}}),{status:403});
    assert.ok(calls.includes('rollback'));
    assert.ok(!calls.some(c=>c.sql?.startsWith('UPDATE')));
});
test('save locks user, changes only requested section, commits and increments revision; stale update rejected',async()=>{
    const {api,calls,rows}=mock();
    const oldMods=rows.find(r=>r.section_key==='mods').payload;
    const input={revision:1,content:{text:'A new rule',published:true}};
    const updated=await api.updateAdmin('2','general',input);
    assert.deepEqual(updated,{section:'general',revision:2,content:input.content});
    assert.equal(rows.find(r=>r.section_key==='mods').payload,oldMods);
    assert.ok(calls.some(c=>c.sql?.endsWith('FOR UPDATE')));
    assert.ok(calls.includes('commit'));
    await assert.rejects(api.updateAdmin('2','general',input),{status:409});
    assert.ok(calls.includes('rollback'));
    assert.equal(rows.find(r=>r.section_key==='general').revision,2);
});
test('incomplete installation fails closed and never invents or writes data',async()=>{
    const {api,calls}=mock({missing:true});
    await assert.rejects(api.publicHome(),{status:503});
    assert.ok(calls.every(c=>c.sql?.startsWith('SELECT')));
});

test('legacy V11 mods are read compatibly without writing, losing entries or incrementing revision',async()=>{
    const {api,rows,calls}=mock({legacyMods:true,revision:7});
    const oldPayload=rows.find(r=>r.section_key==='mods').payload;
    const admin=await api.getAdmin('2');
    assert.equal(admin.sections.mods.revision,7);
    assert.deepEqual(admin.sections.mods.content,defaults.mods);
    const publicData=await api.publicHome();
    assert.equal(publicData.content.mods.curseforgeCode,'');
    assert.equal(rows.find(r=>r.section_key==='mods').payload,oldPayload);
    assert.ok(calls.every(c=>c.sql?.startsWith('SELECT')));
});
test('CurseForge code accepts optional printable code, preserves exact case, and validates length and type',()=>{
    for(const code of ['', 'aB7-c_88', '  aB7-c_88  ','ABC+/=']){
        const result=validateHomeSection('mods',{...defaults.mods,curseforgeCode:code});
        assert.equal(result.curseforgeCode,code.trim());
    }
    for(const code of [null,22,{},'x'.repeat(129),'two words','A\nB','A\u0000B','A\u007fB','A\u200bB']){
        assert.throws(()=>validateHomeSection('mods',{...defaults.mods,curseforgeCode:code}),{status:400});
    }
});
test('old V11 write shape cannot erase a newly added code',()=>{
    const {curseforgeCode,...legacy}=defaults.mods;
    assert.equal(curseforgeCode,'');
    assert.throws(()=>validateHomeUpdate('mods',{revision:1,content:legacy}),{status:400});
    assert.throws(()=>validateHomeSection('mods',{...legacy,unknown:'secret'},{allowLegacyMods:true}),{status:400});
});
test('admin can persist and clear code in the existing mods payload, without changing other sections or losing the mod list',async()=>{
    const {api,rows,calls}=mock({legacyMods:true});
    const original=rows.filter(r=>r.section_key!=='mods').map(r=>({...r}));
    const first=await api.updateAdmin('2','mods',{revision:1,content:{...defaults.mods,curseforgeCode:'Ab12-CD'}});
    assert.equal(first.revision,2);
    assert.equal((await api.publicHome()).content.mods.curseforgeCode,'Ab12-CD');
    const stored=JSON.parse(rows.find(r=>r.section_key==='mods').payload);
    assert.deepEqual(stored.items,defaults.mods.items);
    assert.equal(stored.packUrl,defaults.mods.packUrl);
    await assert.rejects(api.updateAdmin('2','mods',{revision:1,content:{...defaults.mods,curseforgeCode:''}}),{status:409});
    const second=await api.updateAdmin('2','mods',{revision:2,content:{...defaults.mods,curseforgeCode:''}});
    assert.equal(second.revision,3);
    assert.equal((await api.publicHome()).content.mods.curseforgeCode,'');
    assert.deepEqual(rows.filter(r=>r.section_key!=='mods'),original);
    assert.equal(calls.filter(c=>c.sql?.startsWith('UPDATE chronicles_home_content')&&c.params[1]==='mods').length,3);
});
test('regular user cannot write a code including one that looks valid',async()=>{
    const {api,calls}=mock({role:'usuario'});
    await assert.rejects(api.updateAdmin('2','mods',{revision:1,content:{...defaults.mods,curseforgeCode:'ABC123'}}),{status:403});
    assert.ok(!calls.some(c=>c.sql?.startsWith('UPDATE')));
});
