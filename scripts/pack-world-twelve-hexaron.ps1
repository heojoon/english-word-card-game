param([string]$SourcePath = (Join-Path $PSScriptRoot '../assets/monsters/world-12/hexaron/source/poses-generated.png'))
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;using System.Drawing;using System.Drawing.Imaging;using System.Drawing.Drawing2D;using System.IO;
public class HexaronPacker {
 public static void Pack(string source,string root){
  Directory.CreateDirectory(root+"/source");Directory.CreateDirectory(root+"/review");
  using(var original=new Bitmap(source)){
   var boxes=new Rectangle[9];double scale=1;
   for(int i=0;i<9;i++){int x0=(i%3)*512,y0=new[]{0,330,680}[i/3],x1=x0+512,y1=new[]{330,680,1024}[i/3],minx=x1,miny=y1,maxx=-1,maxy=-1;
    for(int y=y0;y<y1;y++)for(int x=x0;x<x1;x++){if(original.GetPixel(x,y).A>8){minx=Math.Min(minx,x);miny=Math.Min(miny,y);maxx=Math.Max(maxx,x);maxy=Math.Max(maxy,y);}}
    if(maxx<minx)throw new Exception("empty pose");boxes[i]=Rectangle.FromLTRB(minx,miny,maxx+1,maxy+1);scale=Math.Min(scale,Math.Min(416.0/boxes[i].Width,350.0/boxes[i].Height));
   }
   using(var review=new Bitmap(1444,1152,PixelFormat.Format32bppArgb))using(var rg=Graphics.FromImage(review)){
    rg.Clear(Color.Transparent);
    for(int row=0;row<3;row++){string action=new[]{"idle","attack","hit"}[row];Directory.CreateDirectory(root+"/source-frames/"+action);Directory.CreateDirectory(root+"/"+action);
     using(var strip=new Bitmap(1344,384,PixelFormat.Format32bppArgb))using(var sg=Graphics.FromImage(strip)){
      sg.Clear(Color.Transparent);sg.InterpolationMode=InterpolationMode.HighQualityBicubic;
      for(int col=0;col<3;col++){int i=row*3+col;using(var raw=original.Clone(boxes[i],PixelFormat.Format32bppArgb))using(var cell=new Bitmap(448,384,PixelFormat.Format32bppArgb))using(var cg=Graphics.FromImage(cell)){
       raw.Save(root+"/source-frames/"+action+"/0"+(col+1)+".png",ImageFormat.Png);
       cg.Clear(Color.Transparent);cg.InterpolationMode=InterpolationMode.HighQualityBicubic;
       int w=(int)Math.Round(boxes[i].Width*scale),h=(int)Math.Round(boxes[i].Height*scale);cg.DrawImage(raw,new Rectangle((448-w)/2,374-h,w,h));
       cell.Save(root+"/"+action+"/0"+(col+1)+".png",ImageFormat.Png);sg.DrawImageUnscaled(cell,col*448,0);rg.DrawImageUnscaled(cell,col*498,row*384);
      }}strip.Save(root+"/hexaron-sd-"+action+"-strip.png",ImageFormat.Png);
     }
    }review.Save(root+"/review/hexaron-spaced-master.png",ImageFormat.Png);
    foreach(string color in new[]{"#F7F7FF","#5751D8"})using(var bg=new Bitmap(1444,1152))using(var g=Graphics.FromImage(bg)){g.Clear(ColorTranslator.FromHtml(color));g.DrawImageUnscaled(review,0,0);bg.Save(root+"/review/hexaron-"+color.Substring(1)+".png",ImageFormat.Png);}
   }
   Console.WriteLine("shared scale="+scale+"; 9 runtime frames packed");
  }
 }
}
"@
$assetRoot=Join-Path $PSScriptRoot '../assets/monsters/world-12/hexaron'
[HexaronPacker]::Pack($SourcePath,$assetRoot)
