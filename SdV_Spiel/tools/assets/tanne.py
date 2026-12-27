# Zweig- und Baumatlas aus gerenderten Bildern der CC0-Tanne "fir_sapling_medium" (Poly Haven). Aufruf: python3 -I tanne.py <bildordner> <ziel.webp>
import sys, numpy as np
from PIL import Image, ImageFilter
S,Z=sys.argv[1:3]
A=Image.new('RGBA',(1024,1024),(0,0,0,0)); A.paste(Image.open(S+'/b0.png').convert('RGBA').crop((0,0,512,1024)),(0,0))
B=Image.new('RGBA',(512,512),(0,0,0,0))
for i,rot,flip in [(12,14,0),(9,-16,1),(5,8,1),(12,-10,1),(5,-6,0)]:
    m=Image.open(S+'/b%d.png'%i).convert('RGBA'); m=m.transpose(Image.FLIP_LEFT_RIGHT) if flip else m
    B.alpha_composite(m.rotate(rot,center=(256,505),resample=Image.BICUBIC))
A.paste(B,(512,0))
a=np.asarray(A).astype(float); rgb=a[...,:3]; al=a[...,3:]/255; acc=rgb*al; w=al.copy()
def blur(x,r):
    for ax in (0,1):
        p=np.pad(x,[(r+1,r) if k==ax else (0,0) for k in range(3)],mode='edge').cumsum(ax); n=x.shape[ax]
        x=(np.take(p,range(2*r+1,2*r+1+n),ax)-np.take(p,range(0,n),ax))/(2*r+1)
    return x
for r in (2,4,8,16,32):  # Farbe in durchsichtige Bereiche ausweiten: keine dunklen Saeume
    b,bw=blur(acc,r),blur(w,r); m=w<0.05; acc=np.where(m,b,acc); w=np.where(m,bw,w)
c=acc/np.maximum(w,1e-3); l=c.mean(-1,keepdims=True); c=np.clip((l+(c-l)*0.75)*1.25,0,255)
al2=np.asarray(Image.fromarray((al[...,0]*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)))
Image.fromarray(np.dstack([c,al2]).astype(np.uint8)).save(Z,quality=86,exact=True)
