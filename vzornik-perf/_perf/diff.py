import sys,glob,os
from PIL import Image, ImageChops, ImageStat
a_dir,b_dir=sys.argv[1],sys.argv[2]
rows=[]
for f in sorted(glob.glob(a_dir+'/*.png')):
    n=os.path.basename(f)
    if n in('full-viewport.png','section.png'): continue
    g=os.path.join(b_dir,n)
    if not os.path.exists(g): print(n.ljust(34),'chybí'); continue
    A=Image.open(f).convert('RGB'); B=Image.open(g).convert('RGB')
    if A.size!=B.size: print(n.ljust(34),'rozměr',A.size,B.size); continue
    d=ImageChops.difference(A,B); ext=d.getextrema(); mx=max(e[1] for e in ext)
    m=ImageStat.Stat(d).mean; mean=sum(m)/3
    g1=d.convert('L'); big=sum(g1.histogram()[3:])/ (A.size[0]*A.size[1])
    print(n.ljust(34),'max',mx,'střední %.4f'%mean,'pixelů s odchylkou >2: %.3f %%'%(100*big))
