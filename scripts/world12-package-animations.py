from PIL import Image, ImageDraw
from pathlib import Path
import numpy as np
import json, shutil
ROOT=Path(__file__).resolve().parents[1]
CONFIG={
'depot-sentry':('a6d03137-4143-47af-aab7-558e664c445f',[[0,445,866,1285,1774],[0,477,845,1300,1774]]),
'pulley-automaton':('c94f354a-d741-4cd2-8891-b9705909a7ce',[[0,444,901,1315,1774],[0,456,867,1300,1774]]),
'resonance-wisp':('77ba62d0-5956-4cf9-b5e5-d319538ff056',[[0,470,890,1315,1774],[0,465,890,1320,1774]]),
'bran':('be27619c-7c97-4d19-a434-7648b3965967',[[0,420,900,1320,1774],[0,460,875,1300,1774]]),
'selka':('cfbcd999-4940-41fc-8713-188b76560d0f',[[0,420,815,1255,1774],[0,455,800,1212,1774]])}
for kind,(uid,cuts) in CONFIG.items():
 folder=ROOT/'assets/monsters/world-12'/kind
 source=folder/'source';source.mkdir(exist_ok=True)
 review=folder/'review';review.mkdir(exist_ok=True)
 src=source/'animation-generated-original.png'
 im=Image.open(src).convert('RGBA');arr=np.array(im);arr[arr[:,:,3]<=16]=0;clean=Image.fromarray(arr)
 frames=[];rects=[]
 for row in range(2):
  for col in range(4):
   box=(cuts[row][col],row*443,cuts[row][col+1],443 if row==0 else 887)
   f=clean.crop(box);a=np.array(f)[:,:,3];yy,xx=np.where(a>=64)
   rect=(max(0,int(xx.min())-5),max(0,int(yy.min())-5),min(f.width,int(xx.max())+6),min(f.height,int(yy.max())+6))
   f=f.crop(rect);frames.append(f);rects.append([box[i%4]+rect[i] if i<2 else rect[i] for i in range(4)])
   f.save(source/f'pose-{len(frames):02d}.png')
 w,h=(448,384) if kind in ['bran','selka'] else (320,320)
 scale=min((w-24)/max(f.width for f in frames),(h-32)/max(f.height for f in frames))
 normalized=[]
 for i,f in enumerate(frames):
  f=f.resize((round(f.width*scale),round(f.height*scale)),Image.Resampling.LANCZOS)
  cell=Image.new('RGBA',(w,h));cell.alpha_composite(f,((w-f.width)//2,round(h*.975)-f.height));normalized.append(cell)
 states={'idle':([0,1],[600,600],['ready','breathe']), 'attack':([2,3,4],[300,250,300],['anticipation','contact','follow-through']), 'hit':([5,6,7],[140,180,900],['guard-notice','impact-recoil','complete-knockdown'])}
 for state,(ids,times,names) in states.items():
  d=folder/state;d.mkdir(exist_ok=True)
  strip=Image.new('RGBA',(w*len(ids),h));gapped=Image.new('RGBA',(w*len(ids)+50*(len(ids)-1),h))
  for j,i in enumerate(ids):
   normalized[i].save(d/f'{j+1:02d}.png');strip.alpha_composite(normalized[i],(j*w,0));gapped.alpha_composite(normalized[i],(j*(w+50),0))
  stem=f'{kind}-sd-{state}-strip';strip.save(folder/f'{stem}.png');gapped.save(review/f'{state}-source-50px.png')
  meta={'image':f'{stem}.png','frameWidth':w,'frameHeight':h,'frameCount':len(ids),'layout':'horizontal','facing':'left','anchor':{'x':.5,'y':.975},'sourceFrameGapPx':50,'frameDurationsMs':times,'durationMs':sum(times),'loop':state=='idle','finalHold':state=='hit','frames':[{'name':name,'durationMs':t,**({'hit':True,'contact':True} if state=='attack' and j==1 else {}),**({'hit':True} if state=='hit' and j==1 else {}),**({'finalHold':True} if state=='hit' and j==2 else {})} for j,(name,t) in enumerate(zip(names,times))],'source':'source/animation-generated-original.png','reviewMaster':f'review/{state}-source-50px.png','normalization':{'sharedScale':scale,'alphaFloorRemoved':16,'originalGeneratedGutters':'approximate; exact 50px normalized review master retained'}}
  if state=='attack':meta.update(contactFrame=1,contactFrameNumber=2,contactTimeMs=300)
  (folder/f'{stem}.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf-8')
  # Review at native cell and 128px gameplay height on white and Crystal Violet.
  canvas=Image.new('RGB',(w*len(ids),h*2+256),'white')
  canvas.paste(Image.new('RGB',(w*len(ids),h),'#5751D8'),(0,h))
  canvas.paste(strip,(0,0),strip);canvas.paste(strip,(0,h),strip)
  small=strip.resize((round(strip.width*128/h),128),Image.Resampling.LANCZOS)
  canvas.paste(small,(0,h*2),small);canvas.paste(Image.new('RGB',(canvas.width,128),'#5751D8'),(0,h*2+128));canvas.paste(small,(0,h*2+128),small)
  canvas.save(review/f'{state}-light-violet-mobile.jpg',quality=92)
  gif=[Image.alpha_composite(Image.new('RGBA',(w,h),'#5751D8'),normalized[i]).convert('RGB') for i in ids]
  gif[0].save(review/f'{state}-preview.gif',save_all=True,append_images=gif[1:],duration=times,loop=0)
 (source/'production-notes.json').write_text(json.dumps({'identity':f'../{kind}-sd-identity.png','tool':'built-in image_gen','generatedLayout':'4x2, idle2 attack3 hit3 row-major','sourceFrameGapPx':50,'exactGapMaster':'../review/<state>-source-50px.png','alphaCleanup':'alpha <=16 set transparent; no color key, no redrawing','runtimeReview':'frame by frame light/violet/mobile composites; browser review omitted per user instruction'},indent=2)+'\n')
 print(kind,'scale',round(scale,4),'source extents',[(f.width,f.height) for f in frames])
