# Setzt aus den Aufnahmen von laubkarten.cjs zwei Bilder: tex/laubkarten.webp (2x2 Zweigbueschel) und tex/laubbaum.webp (3x2 ganze Baeume). Aufruf: python3 -I laubatlas.py <aufnahmen> <assets>
import sys, numpy as np
from PIL import Image, ImageOps
q,z=sys.argv[1:3]; L=lambda n:Image.open(f'{q}/{n}.png').convert('RGBA')
def ton(im,ziel,satt,farbe=(1,1,1)):
    a=np.asarray(im).astype(float); m=a[...,3]>128; rgb=a[...,:3]; g=rgb.mean(-1,keepdims=True); rgb=g+(rgb-g)*satt; k=ziel/rgb[m].mean(); a[...,:3]=np.clip(rgb*k*farbe,0,255); return Image.fromarray(a.astype('uint8'))
def dunkel(im,k): a=np.asarray(im).astype(float); a[...,:3]*=k; return Image.fromarray(a.astype('uint8'))
def zwei(o,u): b=dunkel(u,0.62); b.alpha_composite(o); return b
K=[zwei(L('ki1_1'),L('ki1_0')),zwei(ImageOps.mirror(L('ki1_0')),L('ki2_2')),zwei(L('ki2_2'),ImageOps.mirror(L('ki1_1'))),zwei(ImageOps.mirror(L('ki1_1')),L('ki2_0'))]
o=Image.new('RGBA',(2048,2048))
for i,k in enumerate(K): o.paste(ton(k,112,0.62).resize((1008,1008),Image.LANCZOS),(i%2*1024+8,i//2*1024+8))
o.save(f'{z}/tex/laubkarten.webp',quality=86,method=6)
o=Image.new('RGBA',(1536,1024)); H=[]
for i,n in enumerate(['i1_0','i2_0','j1_0','i1_1','i2_1','j1_1']):
    im=ton(L(n),104,0.6); b=im.getbbox(); H.append([round(v/im.width,3) for v in b]); s=im.resize((496,496),Image.LANCZOS); o.paste(s,(i%3*512+8,i//3*512+8))
print(H); o.save(f'{z}/tex/laubbaum.webp',quality=88,method=6)
# Gras, Buesche und Kraeuter: tex/kraut.webp, 2048 x 1536 in Feldern zu 512 (Belegung siehe KRAUTFELD in src/game/natur.js)
import random; random.seed(5)
def zu(n): im=L(n); return im.crop(im.getbbox())
def feld(teile,b,h,ziel,satt,ton3=None):
    f=Image.new('RGBA',(b,h))
    for n,x,br,ho,sp,hell in teile:
        im=dunkel(zu(n),hell); im=ImageOps.mirror(im) if sp else im; w,ht=int(br*b),int(ho*h); im=im.resize((w,ht),Image.LANCZOS); lage=Image.new('RGBA',(b,h)); lage.paste(im,(int(x*b-w/2),h-ht-1)); f.alpha_composite(lage)
    f=ton(f,ziel,satt)
    if ton3: a=np.asarray(f).astype(float); a[...,:3]=np.clip(a[...,:3]*ton3,0,255); f=Image.fromarray(a.astype('uint8'))
    return f
o=Image.new('RGBA',(2048,1536))
o.paste(Image.open(f'{q}/gras_gemalt.png').convert('RGBA'),(0,0)) # Gras: eigene Zeichnung; die Aufnahmen waren klein zu dunkel und ohne lesbare Halme
o.paste(feld([('u3_2',0.5,0.98,0.97,1,0.55),('u3_4',0.5,0.98,0.7,0,0.8),('u3_0',0.5,0.9,0.95,0,1)],512,512,70,0.8),(1024,0))
o.paste(feld([(f'u2_{i%4}',0.12+0.76*((i*5)%11)/10,0.26,0.62+0.34*random.random(),i%2,0.55+0.045*i) for i in range(11)],512,512,64,0.62),(1536,0))
o.paste(feld([('u4_0',0.5,0.9,0.95,1,0.7),('u4_4',0.5,0.96,0.9,0,1)],512,512,46,0.6),(0,512))
o.paste(feld([('u9_1',0.5,0.9,0.75,1,0.75),('u9_2',0.34,0.6,0.92,0,0.9),('u9_2',0.68,0.55,0.8,1,1)],512,512,104,0.7),(512,512))
o.paste(feld([('u9_1',0.45,0.8,0.7,0,0.8),('u9_2',0.6,0.6,0.9,1,1),('u9_2',0.3,0.5,0.75,0,0.9)],512,512,92,0.9,(0.74,0.80,1.28)),(1024,512))
o.paste(feld([(f'u6_{[2,3,4,1,6][i%5]}',0.24+0.52*((i*4)%9)/8,0.42,0.42+0.56*random.random()*(1-abs(((i*4)%9)/4-1)*0.5),i%2,0.6+0.05*i) for i in range(9)],512,512,88,0.25,(1.10,1.0,0.78)),(1536,512))
o.paste(feld([('u7_1',0.3,0.62,0.8,0,0.7),('u7_0',0.68,0.62,0.95,1,0.85),('u7_2',0.48,0.7,0.9,0,1)],512,512,84,0.62),(0,1024))
o.paste(Image.open(f'{q}/farn_gemalt.png').convert('RGBA'),(512,1024)) # Farn: eigene Zeichnung
o.save(f'{z}/tex/kraut.webp',quality=88,method=6)
# Tannen: tex/nadelzweig.webp (2x2 Aeste von oben, Ansatz unten Mitte) und tex/nadelbaum.webp (drei Baeume nebeneinander, je zwei Ansichten untereinander, Stamm in der Feldmitte)
from PIL import ImageFilter
RAU=np.asarray(Image.effect_noise((700,700),90).filter(ImageFilter.GaussianBlur(3))).astype(float); RAU=(RAU-RAU.min())/(RAU.max()-RAU.min())
def ast(n,sp=False): # gerade Schnittkanten des Ausschnitts fein ausfransen
    a=np.asarray(L(n)).copy(); h,w=a.shape[:2]; y,x=np.mgrid[0:h,0:w]
    if n[0]=='f': a[np.maximum((np.abs(np.arctan2(x-w/2,h-y))-0.46)/0.24,(np.hypot(x-w/2,h-y)/h-0.82)/0.17)>RAU]=0
    im=Image.fromarray(a); return ImageOps.mirror(im) if sp else im
def lagen(*T): b=dunkel(T[0],0.55); [b.alpha_composite(dunkel(t,0.55+0.45*(i+1)/(len(T)-1))) for i,t in enumerate(T[1:])]; return b
Z=[lagen(ast('fa_ast_16'),ast('fa_ast_13'),ast('sa_ast_8'),ast('sa_ast_4')),lagen(ast('fa_ast_17',1),ast('fa_ast_5'),ast('sa_ast_9',1),ast('sa_ast_19')),lagen(ast('fa_ast_18'),ast('sa_ast_8',1),ast('sa_ast_1'),ast('sa_ast_4',1)),lagen(ast('fa_ast_13',1),ast('fa_ast_6'),ast('sa_ast_19',1),ast('sa_ast_7'))]
o=Image.new('RGBA',(1536,1536))
for i,k in enumerate(Z): o.paste(ton(k,92,0.62).resize((752,752),Image.LANCZOS),(i%2*768+8,i//2*768+8))
o.save(f'{z}/tex/nadelzweig.webp',quality=86,method=6)
o=Image.new('RGBA',(1536,2048))
for i,n in enumerate(['sa','fa','fb']):
    for j in (0,1):
        im=ton(L(f'{n}_{j}'),92,0.62); a=np.asarray(im)[...,3]>128; ys=np.where(a.any(1))[0]; o0,u0=ys[0],ys[-1]; k=np.where(a[int(u0-(u0-o0)*0.06)])[0].mean(); hb=(u0-o0)*(0.30 if n=='sa' else 0.248); o.paste(im.crop((int(k-hb),o0,int(k+hb),u0)).resize((496,1008),Image.LANCZOS),(i*512+8,j*1024+8))
o.save(f'{z}/tex/nadelbaum.webp',quality=88,method=6)
