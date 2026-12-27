# Baut assets/snd aus CC0-Aufnahmen (OpenGameArt-Spiegel, siehe QUELLEN.md). Aufruf: python3 -I klang.py <ext> <ziel>
# fx.mp3 = alle kurzen Geraeusche hintereinander, fx.json = {name: [[start, dauer], ...]}; Schleifen einzeln.
import sys, os, json, subprocess, glob, numpy as np
E,Z=sys.argv[1:3]; SR=44100; os.makedirs(Z,exist_ok=True); P=E+'/opengameart-sound-effect'
def lade(f,kan=1):
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac',str(kan),'-ar',str(SR),'-f','f32le','-'],capture_output=True); assert r.returncode==0,(f,r.stderr[:200]); return np.frombuffer(r.stdout,np.float32).reshape(-1,kan).copy()
def huelle(x,w=441): n=len(x)//w*w; return np.sqrt((x[:n]**2).reshape(-1,w).mean(1)+1e-12)
def kappe(x,db=-42):  # Stille vorn und hinten weg
    e=huelle(x); t=e.max()*10**(db/20); i=np.where(e>t)[0]; return x[max(0,i[0]*441-200):(i[-1]+2)*441]
def teile(x,still=0.16,db=-30,mini=0.12):  # an Pausen trennen
    e=huelle(x); a=e>e.max()*10**(db/20); out=[]; s=None; l=0; g=int(still*100)
    for i,v in enumerate(a):
        if v: 
            if s is None: s=i
            l=i
        elif s is not None and i-l>g: out.append((s,l)); s=None
    if s is not None: out.append((s,l))
    return [x[max(0,s*441-300):(l+4)*441] for s,l in out if (l-s)/100>mini]
def norm(x,pegel=0.7): return x*(pegel/max(1e-4,np.abs(x).max()))
def rand(x,ein=0.003,aus=0.03): x=x.copy(); a=min(len(x),int(ein*SR)); b=min(len(x),int(aus*SR)); x[:a]*=np.linspace(0,1,a); x[-b:]*=np.linspace(1,0,b); return x
g=lambda m: sorted(glob.glob(P+m))
SW='-9/20-sword-sound-effects-attacks-and-clashes/'; ST='-11/different-steps-on-wood-stone-leaves-gravel-and-mud/[[]kdd]DifferentSteps_0/'; MG='/150-combat-sound-effects/150gameeffectsounds/04_magic_spells/'
FX={ # name: (dateien, hoechstzahl, laenge, pegel, trennen)
 'schwung':(g(SW+'sword_-*/*/*.ogg'),6,0.7,.5,0),'klinge':(g(SW+'sword_clash*/*.ogg'),7,1.1,.7,0),'treffer':(g('-12/37-hitspunches/*/hits/*.flac'),6,0.6,.8,0),'fleisch':(g('-12/8-wet-squish*/*/impsplat/*.flac'),6,0.7,.75,0),
 'metall':(g('-9/27-metal-audio*/*/*/dull_metal*.wav'),5,0.9,.6,0),'schmerz_m':(g('-11/grunts-male*/*.wav'),7,1.2,.7,1),'schmerz_f':(g('-8/female-hurt*/*.ogg'),5,1.1,.65,1),'zombie':(g('-12/zombies-sound-pack/*/*/*.wav'),7,2.4,.6,0),'untier':(g('-9/16-monster-growls/*/*.ogg'),6,2,.65,0),
 's_stein':(g(ST+'stone*'),7,.4,.45,1),'s_holz':(g(ST+'wood0*'),7,.4,.45,1),'s_laub':(g(ST+'leaves*'),7,.4,.4,1),'s_matsch':(g(ST+'mud*'),7,.4,.45,1),'s_kies':(g(ST+'gravel*'),7,.4,.45,1),'s_metall':(g('-11/footsteps-leather*/*/*/step_metal*'),4,.4,.25,0),
 'schuss':(g('-11/gunshot-sounds/*/*/shotty.wav')+g('-11/gunshot-sounds/*/*/mosin.wav'),2,1.8,.9,0),'bogen':(g('-11/fantasy-sound-effects*/*/*/tube-plastic-whoosh*'),2,.5,.5,0),'pfeil':(g('-11/fantasy-sound-effects*/*/*/arrow-feathers*'),1,.6,.5,0),
 'muenze':(g('-11/fantasy-sound-effects*/*/*/*coin*'),4,.8,.5,0),'tuer':(g('-12/door-open-door-close-set/*/*/flac/*Open*'),4,1.4,.5,0),'eisentor':(g('-9/iron-door/*.ogg'),1,2.5,.6,0),
 'feuerzauber':(g(MG+'Fire Spell*'),4,1.8,.7,0),'erdzauber':(g(MG+'Earth Spell*'),3,1.8,.7,0),'heilung':(g(MG+'Healing Spell*'),4,2.2,.45,0),'blitz':(g(MG+'E*Zap*'),2,1.2,.6,0),'kraehe':(g('-10/crow-caw/*.wav')+g('/crow/*.ogg'),3,1.6,.35,1),'heulen':(g('-10/80-cc0-creature-sfx/*/howl.ogg'),1,4,.4,0),'donner':(g('-9/100-cc0-sfx-2/*/*thunder*'),1,5,.7,0),'glocke':(g('-10/100-cc0-sfx/*/bell_0*'),2,4,.4,0),'amboss':(g('-10/100-cc0-metal-and-wood-sfx/*/hammer_0*'),4,.9,.35,0)}
ton=[]; tab={}; t=0.05; ton.append(np.zeros(int(.05*SR)))
for n,(fs,mx,L,pg,tr) in FX.items():
    if not fs: print('LEER',n); continue
    st=[]
    for f in fs:
        x=lade(f)[:,0]
        if np.abs(x).max()<1e-3: continue
        for q in (teile(x) if tr else [kappe(x)]): st.append(q)
        if len(st)>=mx*(3 if tr else 1): break
    if tr and len(st)>mx: st=[st[int(i*len(st)/mx)] for i in range(mx)]
    tab[n]=[]
    for q in st[:mx]:
        q=rand(norm(q[:int(L*SR)],pg)); tab[n].append([round(t,4),round(len(q)/SR,4)]); ton.append(q); ton.append(np.zeros(int(.06*SR))); t+=len(q)/SR+int(.06*SR)/SR
    print(n,len(tab[n]),[d for _,d in tab[n]])
def mp3(x,f,kb,kan): subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac',str(kan),'-i','-','-b:a',kb,f],input=x.astype(np.float32).tobytes(),check=True)
mp3(np.concatenate(ton),Z+'/fx.mp3','80k',1); json.dump(tab,open(Z+'/fx.json','w'),separators=(',',':'))
LO={'wind':'-9/mild-wind-background-noise/*.wav','regen':'-8/amb-rain-loop-1/*.ogg','grillen':'-10/sound-effects-pack/*/Ambience/night-crickets*','voegel':'-10/ambient-bird-sounds/*.ogg','feuer':'-9/fireplace-sound-loop/*.wav','menge':'-9/crowd-shoutingspeaking-ambience/*.ogg','tropfen':'-12/dripping-water-loop/*.flac','wellen':'-10/sea-and-river-wave-sounds/*.mp3','duester':'-11/dark-ambiences/*/*/ambience-1.wav','trab':'-10/horse-trotting/*.ogg'}
for n,m in LO.items():
    x=lade(g(m)[0],1)[:,0]; L=int((4 if n=='trab' else 26)*SR); a=max(0,(len(x)-L)//2) if len(x)>L*1.3 else 0; x=x[a:a+L]; k=min(int(1.5*SR),len(x)//5) if n!='trab' else 400
    y=x[:-k].copy(); r=np.linspace(0,1,k); y[:k]=x[:k]*np.sqrt(r)+x[-k:]*np.sqrt(1-r)  # nahtlos in sich geblendet
    rms=np.sqrt((y**2).mean()); y=np.clip(y*(0.1/rms),-.95,.95); mp3(y,Z+'/l_'+n+'.mp3','56k',1); print('schleife',n,round(len(y)/SR,2),'s')
