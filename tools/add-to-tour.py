# Adds a slide to the tour and renumbers its files. From the SlideLab folder:
#   python3 tools/add-to-tour.py <after id | first> <id> 'Name' <deck>/slides/<file>.tsx
import re,glob,os,sys
after,i,name,src=sys.argv[1:5]
p='decks/tour/components/list.ts'; s=open(p).read()
items=re.findall(r"\{ topic: '(.*?)', id: '(.*?)', name: '(.*?)' \}",s)
assert i not in [x[1] for x in items],'this id is taken: '+i
srcs={}
for f in glob.glob('decks/tour/slides/*.tsx'):
    m=re.search(r"from '\.\./\.\./(.*?)'.*?stop\('(.*?)'",open(f).read(),re.S)
    if m: srcs[m[2]]=m[1]; os.remove(f)
k=-1 if after=='first' else [x[1] for x in items].index(after)
items.insert(k+1,(items[max(k,0)][0],i,name)); srcs[i]=src; assert os.path.exists('decks/'+src)
a=s.index('export const LIST'); s=s[:a]+"export const LIST = [\n"+''.join(f"  {{ topic: '{t}', id: '{b}', name: '{n}' }},\n" for t,b,n in items)+s[s.index('] as const'):]
open(p,'w').write(s)
for k,(t,b,n) in enumerate(items,1): open(f'decks/tour/slides/{k*10:03d}-{b}.tsx','w').write(f"import slide from '../../{srcs[b]}'\nimport {{ stop }} from '../components/tour.ts'\n\nexport default stop('{b}', slide)\n")
print(i,'is number',[x[1] for x in items].index(i)+1,'of',len(items))
