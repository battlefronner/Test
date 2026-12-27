# HDR (Radiance RGBE) -> JPEG-Panorama 2048x1024, nur obere Haelfte plus Horizontband. Aufruf: python3 -I sky.py quelle.hdr ziel.jpg belichtung
import sys, numpy as np
from PIL import Image
b=open(sys.argv[1],'rb').read(); i=b.index(b'\n\n')+2; j=b.index(b'\n',i); p=b[i:j].split(); H,W=int(p[1]),int(p[3]); d=np.frombuffer(b,np.uint8); o=j+1
img=np.zeros((H,W,4),np.uint8)
for y in range(H):
    assert d[o]==2 and d[o+1]==2; o+=4
    for c in range(4):
        x=0
        while x<W:
            n=int(d[o]); o+=1
            if n>128: n-=128; img[y,x:x+n,c]=d[o]; o+=1
            else: img[y,x:x+n,c]=d[o:o+n]; o+=n
            x+=n
f=img[...,:3].astype(float)*np.exp2(img[...,3:].astype(float)-136)
m=np.median(f[:H//2].mean(-1)); f*=float(sys.argv[3])/max(m,1e-6); f=np.clip(f,0,None); f=f/(1+f*0.55)
s=np.clip(f,0,1)**(1/2.2)
Image.fromarray((s*255).astype(np.uint8)).crop((0,0,W,H//2+H//32)).save(sys.argv[2],quality=84)
