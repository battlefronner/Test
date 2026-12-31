# Geschnittene Zeilen (aus/) als Opus in ein Paket: assets/snd/stimmen.bin + stimmen.json {rollen, z: {Text: {Stimme: [ab, laenge, dauer]}}}
# Aufruf: node rollen.mjs zeilen.json; je Stimme schnitt.py; dann packen.py <Arbeitsordner> <Spielordner>
import sys,json,subprocess,os,soundfile as sf
SP,ZIEL=sys.argv[1:3]; Z=json.load(open(SP+'/zeilen.json')); z={}; b=bytearray()
def dazu(text,v,datei,filt='anull'):
    d=subprocess.run(['ffmpeg','-v','error','-i',datei,'-af',filt,'-ac','1','-c:a','libopus','-b:a','40k','-f','ogg','-'],capture_output=True,check=True).stdout
    z.setdefault(text,{})[v]=[len(b),len(d),round(float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',datei],capture_output=True,text=True).stdout),2)]; b.extend(d)
for v,L in Z.items():
    f='asetrate=48000*0.86,aresample=48000,atempo=1.08' if v=='helmut' else 'anull' # Zyklopen: Brustkorb von 2,7 m
    for i,t in enumerate(L):
        p=f'{SP}/stimme/aus/{v}_{i}.wav'
        if v=='helmut': subprocess.run(['ffmpeg','-v','error','-y','-i',p,'-af',f,p[:-4]+'t.wav'],check=True); p=p[:-4]+'t.wav'
        dazu(t,v,p)
dazu('vorspann','leo',SP+'/stimme/roh/leo.mp3','loudnorm=I=-19')
R=json.loads(subprocess.run(['node','--input-type=module','-e','import {ROLLEN} from "'+os.path.dirname(os.path.abspath(__file__))+'/rollen.mjs"; const o={}; for (const v in ROLLEN) if (v!=="emily") for (const r of ROLLEN[v]) o[r]=v; console.log(JSON.stringify(o))'],capture_output=True,text=True,cwd=ZIEL,check=True).stdout)
open(ZIEL+'/assets/snd/stimmen.bin','wb').write(b); json.dump({'rollen':R,'z':z},open(ZIEL+'/assets/snd/stimmen.json','w'),ensure_ascii=False,separators=(',',':')); print(len(z),'Texte',sum(map(len,z.values())),'Aufnahmen',len(b)//1024,'KB')
