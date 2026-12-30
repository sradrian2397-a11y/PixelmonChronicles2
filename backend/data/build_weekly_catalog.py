"""Generate private rarity and level-gate metadata using Pixelmon's actual species/spawn definitions."""
import json,re,sys
from zipfile import ZipFile
from collections import defaultdict,Counter
z=ZipFile(sys.argv[1])
species=[json.loads(z.read(n)) for n in z.namelist() if re.fullmatch(r'data/pixelmon/species/[^/]+\.json',n)]
byname={s['name'].lower():s for s in species}
ultrabeasts={s['dex'] for s in species if any('ultrabeast' in (f.get('tags') or []) for f in s['forms'])}
paradoxes=set(range(984,996))|{1005,1006,1009,1010,1020,1021,1022,1023}
pseudos={149,248,373,376,445,635,706,784,887,998}
spawn=defaultdict(list)
for n in z.namelist():
 if not n.startswith('data/pixelmon/spawning/') or not n.endswith('.json'):continue
 data=json.loads(z.read(n))
 for r in data.get('spawnInfos',[]):
  spec=r.get('spec',''); match=re.search(r'(?:^|\s)species:(\S+)',spec) if isinstance(spec,str) else None
  if match and r.get('typeID')=='pokemon' and isinstance(r.get('minLevel'),int) and r['minLevel']>0:
   name=match.group(1).lower()
   if name in byname:spawn[byname[name]['dex']].append(r['minLevel'])
parents=defaultdict(set);edges=defaultdict(list);nodes={}
def base(s):return next((f for f in s['forms'] if f['name'] in s.get('defaultForms',[])),s['forms'][0])
def allowed(f):return not set(f.get('tags') or [])&{'temp','mega','gmax'}
for s in species:
 for f in s['forms']:
  if not allowed(f):continue
  node=(s['dex'],f['name']);nodes[node]=f
for s in species:
 for f in s['forms']:
  if not allowed(f):continue
  for e in f.get('evolutions',[]) or []:
   target=(e.get('to') or '').split(' form:')[0].strip().lower()
   t=byname.get(target)
   if not t or t['dex']==s['dex']:continue
   parents[t['dex']].add(s['dex'])
   chosen=re.search(r'(?:^|\s)form:([^\s]+)',e.get('to',''))
   tf=chosen.group(1).lower() if chosen else base(t)['name']
   if (t['dex'],tf) not in nodes:continue
   level=e.get('level')
   level=level if isinstance(level,int) and 1<=level<=100 else None
   edges[(t['dex'],tf)].append({'dex':s['dex'],'form':f['name'],'level':level})
def depth(dex,seen=frozenset()):
 if dex in seen:return 1
 return min(3,max([1]+[depth(p,seen|{dex})+1 for p in parents[dex] if p not in seen]))
# Shedinja is generated alongside Ninjask by the mod, not in the normal evolution list.
if (292,'base') in nodes and (290,'base') in nodes:
 parents[292].add(290);edges[292,'base'].append({'dex':290,'form':'base','level':20})
# Both tower forms evolve from Kubfu; when a target form is implicit,
# use the verified family and same conservative non-level threshold.
if (892,'singlestrike') in nodes and (891,'base') in nodes and not edges[892,'singlestrike']:
 edges[892,'singlestrike'].append({'dex':891,'form':'base','level':1})
out=[]
for s in sorted(species,key=lambda s:s['dex']):
 dex=s['dex']
 if not dex:continue
 default=base(s);stage=depth(dex);forms=[]
 for f in s['forms']:
  tags=set(f.get('tags') or [])|set(default.get('tags') or [])
  if tags&{'temp','mega','gmax'}:continue
  normal=any(p.get('name')=='none' and p.get('sprite') for g in f.get('genderProperties',[]) for p in g.get('palettes',[]))
  if not normal and f is default:continue
  capture=f.get('catchRate') or default.get('catchRate') or 255
  special=bool(tags&{'legendary','mythical'})
  rarity='SR' if special else 'UR' if dex in paradoxes else 'S' if dex in pseudos else 'UR' if stage>=3 else 'R' if stage==2 else 'UC' if capture<=90 else 'C'
  incoming=edges[dex,f['name']]
  # Cosmetic alternates inherit the known default lineage only when they have no explicit predecessor.
  if not incoming and f is not default and edges[dex,default['name']]:
   incoming=edges[dex,default['name']]
  # Non-level evolutions do not add a level requirement. Inherit the previous stage's threshold.
  requirements=[{**e,'level':e['level'] if e['level'] else 1} for e in incoming]
  forms.append({'form':f['name'],'rarity':rarity,'stage':stage,'catch':capture,'parents':requirements})
 if forms:out.append({'dex':dex,'species':s['name'],'paradox':dex in paradoxes,'ultrabeast':dex in ultrabeasts,'spawnMin':min(spawn[dex],default=None),'forms':forms})
with open(sys.argv[2],'w',encoding='utf-8') as f:json.dump(out,f,ensure_ascii=False,separators=(',',':'))
print('Especies:',len(out),'Formas:',sum(len(p['forms']) for p in out),'Paradoja:',[(p['species'],p['spawnMin']) for p in out if p['paradox']])
