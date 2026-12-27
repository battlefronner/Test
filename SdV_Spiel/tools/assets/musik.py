# Eigene Musik, vollstaendig errechnet (keine fremden Aufnahmen): d-Moll/phrygisch, Streicherflaechen, Zupfsaite, Trommeln.
# Rundlauf-Rechnung: Ausklang wird an den Anfang gelegt, die Stuecke schleifen nahtlos. Aufruf: python3 -I musik.py <ziel>
import sys, subprocess, numpy as np
Z=sys.argv[1]; SR=32000; rng=np.random.default_rng(7)
f=lambda m: 440*2**((m-69)/12)
def neu(s): return np.zeros((int(s*SR),2))
def leg(B,x,t,l=0.,g=1.):
    n=len(B); i=(int(t*SR)+np.arange(len(x)))%n; p=(l+1)*np.pi/4; np.add.at(B[:,0],i,x*g*np.cos(p)); np.add.at(B[:,1],i,x*g*np.sin(p))
def streich(m,d,hell=1.,an=1.4,ab=1.8):
    t=np.arange(int((d+ab)*SR))/SR; x=np.zeros(len(t)); h=f(m)
    for v in (-.06,.03,.07):
        ph=2*np.pi*h*2**(v/12)*t+ .9*np.sin(2*np.pi*(4.6+v)*t+rng.random()*6)*np.minimum(1,t/2)*.35
        for k in range(1,15):
            if h*k>7000: break
            fo=1/(1+((h*k-450)/500)**2)+.5/(1+((h*k-1300)/500)**2)+.12; x+=np.sin(k*ph+rng.random()*6)*fo*hell**(k-1)/k**.75
    e=np.minimum(1,t/an)**1.5*np.minimum(1,np.maximum(0,(d+ab-t)/ab))**1.5; return x*e*.07
def zupf(m,d=3.5,d2=.996):
    n=int(SR/f(m)); b=rng.uniform(-1,1,n); b=np.convolve(np.r_[b,b],np.ones(5)/5,'same')[:n]; out=np.empty(int(d*SR)); 
    for i in range(0,len(out),n): out[i:i+n]=b[:len(out)-i]; b=d2*(.5*b+.5*np.roll(b,1))
    t=np.arange(len(out))/SR; return out*np.exp(-t*1.1)*.5
def trommel(h=62,d=1.1,k=.4):
    t=np.arange(int(d*SR))/SR; x=np.sin(2*np.pi*(h*t+h*.9*(1-np.exp(-t*28))/28))*np.exp(-t*5.2); r=rng.normal(size=len(t)); r=np.convolve(r,np.ones(24)/24,'same'); return x+r*np.exp(-t*30)*k*3
def hall(B,l=2.6,g=.34):
    n=int(l*SR); t=np.arange(n)/SR; Y=np.zeros_like(B); N=len(B)
    for c in (0,1):
        ir=rng.normal(size=n)*np.exp(-t*2.4); ir=np.convolve(ir,np.ones(6)/6,'same'); ir/=np.sqrt((ir**2).sum()); Z0=np.zeros(N); Z0[:n]=ir[:N]; Y[:,c]=np.fft.irfft(np.fft.rfft(B[:,c])*np.fft.rfft(Z0),N)
    return B+g*Y
def aus(B,name,ziel=.13):
    B=hall(B); B-=B.mean(0); B*=ziel/np.sqrt((B**2).mean()); B=np.tanh(B*1.1)/1.1; print(name,len(B)/SR,'s Spitze',abs(B).max().round(2)); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-b:a','96k',Z+'/m_'+name+'.mp3'],input=B.astype(np.float32).tobytes(),check=True)
# Reise: langsame Zupffigur ueber Bordun; Folge d - B - g - A (Moll mit Leitton)
T=6.; A=[(38,[62,65,69]),(34,[58,62,65]),(31,[55,58,62]),(33,[57,61,64]),(38,[62,65,69]),(36,[60,64,67]),(34,[58,62,65]),(33,[57,61,64]),(38,[62,65,69]),(39,[63,67,70]),(31,[55,58,62]),(33,[57,61,64])]
B=neu(T*len(A)); mel=[74,None,72,69,None,70,67,69,65,None,67,64]
for i,(b,ak) in enumerate(A):
    leg(B,streich(b,T,.8),i*T,0,1.5); leg(B,streich(b+12,T,.7),i*T,-.3,.8)
    for j,n in enumerate(ak): leg(B,streich(n-12 if j==0 else n,T,.55,2.2,2.6),i*T,(j-1)*.5,.42)
    for j,k in enumerate([0,1,2,1,2,0,1,2]):
        if (i*8+j)%7==6: continue
        leg(B,zupf(ak[k]+(12 if j==4 and i%3==1 else 0)),i*T+j*T/8+rng.normal()*.012,.35-.1*j,.42 if j%4 else .55)
    if i%2==0 and mel[i]: leg(B,streich(mel[i],T*.8,.6,1.8,2.4),i*T+.6,.2,.5)
    if mel[i] and i%2: leg(B,streich(mel[i],T*.6,.6,1.5,2.4),i*T+1.5,-.2,.45)
aus(B,'reise')
# Nacht und Tiefe: reibende Flaechen, ferne Schlaege
B=neu(64.)
for i in range(8):
    b=[26,26,27,26,25,26,31,27][i]; leg(B,streich(b+12,8.5,.75,3,4),i*8,0,1.6); leg(B,streich(b+19,8.5,.5,4,4),i*8,.4,.55); leg(B,streich([62,63,61,58,57,63,62,61][i],6,.35,3.5,4),i*8+1.5,-.5,.36)
    leg(B,trommel(44,2.4,.15),i*8,0,.55); 
    if i%3==1: leg(B,zupf([74,75,70][i//3],4),i*8+4.2,.6,.24); leg(B,zupf([73,74,69][i//3],4),i*8+5.1,.6,.18)
aus(B,'nacht',.10)
# Kampf: 7/8-Trommeln, treibende tiefe Streicher
bpm=132; e=60/bpm/2; takt=7*e; n=32; B=neu(takt*n)
for i in range(n):
    b=[38,38,39,38,34,34,33,33][i//2%8]
    for j,v in enumerate([1,.35,.5,.9,.3,.75,.45]): leg(B,trommel(58 if v>.7 else 84,.8,.5),i*takt+j*e+rng.normal()*.004,(j%3-1)*.35,v*.75)
    for j in range(7): leg(B,streich(b+(12 if j in(2,5) else 0)+(1 if j==6 and i%4==3 else 0),e*.7,.85,.02,.09),i*takt+j*e,-.2+.05*j,1.5 if j in(0,3,5) else .95)
    if i%4==0: leg(B,streich([62,63,58,57,62,65,63,61][i//4],takt*3.3,.75,.25,.8),i*takt,.3,1.1); leg(B,streich([69,70,65,64,69,72,70,69][i//4],takt*3.3,.7,.35,.8),i*takt,-.3,.8)
aus(B,'kampf',.17)
