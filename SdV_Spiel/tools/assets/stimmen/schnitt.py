# Aufnahme an Pausen zerlegen, jedes Stueck erkennen, der bekannten Zeilenfolge zuordnen
import sys,json,re,difflib,subprocess,numpy as np,soundfile as sf,sherpa_onnx
SP,n=sys.argv[1:3]; W=SP+'/asr/sherpa-onnx-whisper-small/small-' # Arbeitsordner mit roh/, zeilen.json (rollen.mjs) und Spracherkennung
R=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=W+'encoder.int8.onnx',decoder=W+'decoder.int8.onnx',tokens=W+'tokens.txt',language='de',num_threads=1)
p=subprocess.run(['ffmpeg','-v','error','-i',f'{SP}/stimme/roh/{n}.mp3','-ac','1','-ar','48000','-f','f32le','-'],capture_output=True).stdout; x=np.frombuffer(p,np.float32); H=480
e=np.array([np.sqrt((x[i:i+H]**2).mean()) for i in range(0,len(x)-H,H)]); on=np.where(e>e.max()*.018)[0]; seg=[]
for i in on:
    if seg and i-seg[-1][1]<22: seg[-1][1]=i
    else: seg.append([i,i])
seg=[s for s in seg if s[1]-s[0]>6]; norm=lambda t:re.sub(r'[^a-zäöüß]','',t.lower())
def hoer(a,b):
    y=x[max(0,(a-8)*H):(b+15)*H]; s=R.create_stream(); s.accept_waveform(16000,y[::3].copy() if len(y) else y); R.decode_stream(s); return norm(s.result.text)
T=[hoer(*s) for s in seg]; Z=json.load(open(SP+'/zeilen.json'))[n]; m,N=len(seg),len(Z); best={(0,0):(0,None)}
for i in range(m+1):
    for j in range(N+1):
        if (i,j) not in best: continue
        s=best[i,j][0]
        def setz(k,v,w):
            if v>best.get(k,(-9,))[0]: best[k]=(v,w)
        if i<m: setz((i+1,j),s-.3,(i,j,None))
        if j<N:
            for k in range(1,min(12,m-i)+1): setz((i+k,j+1),s+difflib.SequenceMatcher(None,norm(Z[j]),''.join(T[i:i+k]),autojunk=False).ratio(),(i,j,i+k-1))
i,j=m,N; out=[]
if (m,N) not in best: print(n,'KEINE ZUORDNUNG',m,N); sys.exit(1)
while (i,j)!=(0,0):
    _,(a,c,z)=best[i,j]
    if z is not None:
        q=difflib.SequenceMatcher(None,norm(Z[c]),''.join(T[a:z+1]),autojunk=False).ratio(); lo=max(0,seg[a][0]-5); hi=seg[z][1]+20
        if z+1<m: hi=min(hi,seg[z+1][0]-1)
        y=x[lo*H:hi*H].copy(); y[-960:]*=np.linspace(1,0,960)[:len(y[-960:])]; g=0.09/max(1e-4,np.sqrt((y[np.abs(y)>.01]**2).mean())); y=np.clip(y*min(g,.92/np.abs(y).max()),-1,1); sf.write(f'{SP}/stimme/aus/{n}_{c}.wav',y,48000); out.append((c,round(q,2),round(len(y)/48000,1),'' if q>.85 else Z[c][:60]+' | '+''.join(T[a:z+1])[:80]))
    i,j=a,c
sch=[o for o in out if o[1]<=.85]; print(n,'Zeilen',len(out),'/',N,'Stuecke',m,'schwach',len(sch)); [print('   ',*o) for o in sch]
