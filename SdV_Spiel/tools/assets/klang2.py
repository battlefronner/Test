# Ergaenzt assets/snd um vielfaeltigere Geraeusche (fx2) und aufgenommene/gesetzte Musik. Quellen: siehe assets/QUELLEN.md, alles CC0.
# Aufruf: python3 -I klang2.py <ordner mit sound-effect-N und music-N> <ziel>
import sys, json, subprocess, glob, numpy as np
from concurrent.futures import ThreadPoolExecutor
E,Z=sys.argv[1:3]; SR=44100
def lade(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).copy()
def huelle(x,w=441): n=len(x)//w*w; return np.sqrt((x[:n]**2).reshape(-1,w).mean(1)+1e-12)
def teile(x,still,db,mini):
    e=huelle(x); a=e>e.max()*10**(db/20); out=[]; s=None; l=0; g=int(still*100)
    for i,v in enumerate(a):
        if v:
            if s is None: s=i
            l=i
        elif s is not None and i-l>g: out.append((s,l)); s=None
    if s is not None: out.append((s,l))
    r=[]
    for i,(s,l) in enumerate(out):  # Ausklang bis -46 dB oder bis zum naechsten Einsatz behalten
        if (l-s)/100<mini: continue
        z=out[i+1][0]-3 if i+1<len(out) else len(e); k=l+1
        while k<z and e[k]>e.max()*10**(-46/20): k+=1
        r.append(x[max(0,s*441-220):(k+1)*441])
    return r
def kappe(x): t=teile(x,9e9,-38,0); return t[0] if t else x
g=lambda m: sorted(glob.glob(E+'/sound-effect'+m,recursive=True))
FA='-11/fantasy-weapons-and-apparel-sfx-library/**/'; IM='-8/medieval-sound-effects-weapon-impacts/**/'; TX='-8/medieval-sound-effects-weapon-textures/**/'; SW='-9/20-sword-sound-effects-attacks-and-clashes/'
FX={ # name: (dateien, anzahl, hoechstlaenge s, pegel, an pausen trennen)
 's_stein':(g('-11/fantozzis*/**/flac/*Stone*'),6,.45,.45,0),'s_weg':(g('-11/fantozzis*/**/flac/*Sand*'),6,.45,.42,0),'s_gras':(g('-9/footsteps-0/*.ogg')+g('-11/different-steps*/*/leaves*'),12,.42,.36,1),'s_kies':(g('-11/different-steps*/*/gravel*')+g('-12/42-snow*/**/*ravel*'),10,.42,.42,1),
 's_matsch':(g('-11/different-steps*/*/mud*')+g('-12/8-wet*/**/*.flac'),6,.4,.4,1),'s_holz':(g('-11/different-steps*/*/wood*')+g('-11/fantasy-w*/**/boots-leather-step*'),8,.4,.45,1),
 'ruestung':(g('-11/footsteps-leather*/**/*.*'),8,.45,.3,0),'leder':(g(FA+'quiver-leather-squeeze*')+g(FA+'sheath-squeeze*'),10,.6,.3,0),
 'klinge':(g(FA+'sword-knife-clash*')[::3],14,1.0,.75,0),'klinge_schwer':(g(IM+'Axe*Blade on Blade*')+g(IM+'Mace*'),9,1.2,.8,1),'schaft':(g(IM+'*aft*'),8,.9,.75,1),'schild':(g('-9/10-impactshield*/*/*.ogg'),10,.9,.85,0),
 'schwung':(g(TX+'Sabre Swing*')+g(TX+'Seax Swing*')+g(TX+'Katana Swing*'),9,.6,.55,1),'schwung_schwer':(g(TX+'Axe Swing*')+g(TX+'Spear Swing*'),7,.7,.65,1),
 'ziehen':(g(TX+'Sabre Draw Fast*')+g(FA+'seax-unsheathe*'),5,1.1,.5,1),'stecken':(g(TX+'Sabre Sheath Fast*')+g(FA+'seax-sheathe*'),5,1.1,.45,1),
 'bogen':(g(TX+'English Longbow Shoot*')+g(TX+'Scythian Recurve Shoot*'),5,.8,.6,1),'armbrust':(g(TX+'Crossbow Shoot*'),3,.9,.75,1),'spannen':(g(TX+'Crossbow Lever*')+g(TX+'Crossbow Set Nut*')+g(TX+'Crossbow Place*'),5,.9,.45,1),'pfeil':(g(TX+'*Pass.wav'),5,.8,.5,1),
 'schmerz_m':(g('-12/15-vocal*/**/*.flac'),12,1.0,.6,0),'ruf_m':(g('-11/male-grunt*/**/*grunt*')+g('-11/male-grunt*/**/yell[1-6].wav'),10,.8,.6,0),'tod_m':(g('-11/grunts-male*/**/*.wav'),7,1.9,.65,1),
 'eule':(g('-11/birdcricket*/**/birdNight*'),2,2.5,.3,0),'hund':(g('-11/dog-sounds/**/Dog Bark*.wav'),4,1.2,.4,0)}
def bau(n):
    fs,mx,L,pg,tr=FX[n]; st=[]
    for f in fs[:40]:
        try: x=lade(f)
        except Exception: continue
        if len(x)<800 or np.abs(x).max()<1e-3: continue
        # tiefes Rumpeln entfernen
        for q in ([y for y in teile(x,.12,-26,.04)] if tr else [kappe(x)]):
            if len(q)>900: st.append(q)
    if not st: return n,[]
    if len(st)>mx: st=[st[int(i*len(st)/mx)] for i in range(mx)]
    out=[]
    for q in st:
        q=q[:int(L*SR)].copy(); q-=q.mean(); e=huelle(q); laut=np.sort(e)[-max(1,len(e)//5):].mean() # Lautheit angleichen statt nur Spitzen
        q*=min(pg/max(1e-4,np.abs(q).max()),pg*.42/max(1e-4,laut)); a=min(90,len(q)//4); b=min(len(q)//3,int(.05*SR)); q[:a]*=np.linspace(0,1,a); q[-b:]*=np.linspace(1,0,b)**2; out.append(q)
    return n,out
with ThreadPoolExecutor(8) as ex: alle=dict(ex.map(bau,FX))
ton=[np.zeros(2205)]; t=.05; tab={}
for n in FX:
    if not alle[n]: print('LEER',n); continue
    tab[n]=[]
    for q in alle[n]: tab[n].append([round(t,4),round(len(q)/SR,4)]); ton+= [q,np.zeros(2646)]; t+=(len(q)+2646)/SR
    print(n,len(tab[n]),[d for _,d in tab[n]])
x=np.concatenate(ton).astype(np.float32); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-b:a','96k',Z+'/fx2.mp3'],input=x.tobytes(),check=True); json.dump(tab,open(Z+'/fx2.json','w'),separators=(',',':')); print('fx2',round(t,1),'s')
if len(sys.argv)>3: sys.exit()
MU={'reise':'59/medieval-exploration/Exploration.wav','kampf':'59/medieval-battle/battle_1.wav','nacht':'68/dark-forest-theme/GameMusic_ForestTheme_24_0.mp3','gruft':'29/ancient-caverns-horror-ambient-loop/caverns_0.ogg','stadt':'48/dark-castle-part-i/dark_castle_-_part1.wav','schenke':'69/medieval-the-old-tower-inn/The_Old_Tower_Inn.mp3'}
def mus(k): subprocess.run(['ffmpeg','-v','error','-y','-i',E+'/music-'+MU[k],'-af','loudnorm=I=-19:TP=-2:LRA=9','-ar','44100','-ac','2','-b:a','96k','-map','0:a','-map_metadata','-1',Z+'/m_'+k+'.mp3'],check=True)
with ThreadPoolExecutor(6) as ex: list(ex.map(mus,MU))
