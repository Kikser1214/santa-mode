# Cuts the raw captures to public/guide/*.webp: 1200x675, and 750x840 (-t) for phones held upright. <= 70 KB each.
import io, os
from PIL import Image, ImageEnhance
RAW='shots/guide/raw/'; OUT='public/guide/'
INK=(10,16,38)
def cut(name,size,box=(0,0,1,1),pop=1.0):
    im=Image.open(RAW+name+'.png').convert('RGB')
    x0,y0,x1,y1=box; W,H=im.size
    x0*=W;x1*=W;y0*=H;y1*=H
    # keep the shape: trim the longer side around the middle of the box
    a=size[0]/size[1]; w,h=x1-x0,y1-y0
    if w/h>a: d=(w-h*a)/2; x0+=d;x1-=d
    else: d=(h-w/a)/2; y0+=d;y1-=d
    im=im.crop((round(x0),round(y0),round(x1),round(y1))).resize(size,Image.LANCZOS)
    if pop!=1.0: im=ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(pop)).enhance(pop)
    return im
def save(im,name):
    for q in range(90,30,-3):
        b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6)
        if b.tell()<=70*1024: break
    open(OUT+name+'.webp','wb').write(b.getvalue()); print(name,im.size,b.tell()//1024,'KB q',q)
W=(1200,675); T=(750,840)
save(cut('gifts',W,pop=1.08),'gifts'); save(cut('gifts-t',T,(0,.06,1,1),1.08),'gifts-t')
save(cut('choice',W,pop=1.08),'choice'); save(cut('choice-t',T,(.03,.06,.99,.94),1.16),'choice-t')
save(cut('trouble-0',W,pop=1.1),'trouble'); save(cut('trouble-0-t',T,pop=1.1),'trouble-t')
save(cut('numbers',W,(0,0,.8,.8),1.05),'numbers'); save(cut('numbers-t',T,(0,0,.85,.85),1.05),'numbers-t')
save(cut('mail',W),'mail'); save(cut('mail-t',T),'mail-t')
save(cut('night-8',W,(.07,.14,.93,1),1.08),'night'); save(cut('night-8-t',T,(.08,.16,.92,1),1.08),'night-t')
def four(size,parts,name):
    g=10; w=(size[0]-g)//2; h=(size[1]-g)//2
    S=Image.new('RGB',size,INK)
    for i,(n,box,pop) in enumerate(parts):
        at=((i%2)*(w+g),(i//2)*(h+g))
        if box: S.paste(cut(n,(w,h),box,pop),at); continue
        # only the stamp: what is written under it is left out
        k=cut(n,(w,round(w*.72)),(.3,-.005,.7,.395)); S.paste(k.resize((1,1)).resize((w,h)),at)
        S.paste(k.getpixel((3,k.height-3)),(at[0],at[1],at[0]+w,at[1]+h)); S.paste(k,at)
    save(S,name)
four(W,[('summer',(.1,.12,.9,.95),1.06),('letter',(.18,.18,.82,.76),1),('night-8',(.22,.28,.78,.86),1.08),('grade-0',(.14,.005,.64,.393),1)],'year')
four(T,[('summer-t',(.1,.1,.9,1),1.06),('mail-t',(.0,.13,1,.8),1),('night-8-t',(.18,.22,.82,.9),1.08),('grade-0',None,1)],'year-t')
