using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

internal static class IconBuilder
{
    private static byte[] Layer(int size)
    {
        using(var image = new Bitmap(size,size,PixelFormat.Format32bppArgb))
        using(var g = Graphics.FromImage(image))
        using(var shape = new GraphicsPath())
        using(var color = new LinearGradientBrush(new Rectangle(0,0,64,64),
            Color.FromArgb(82,174,255),Color.FromArgb(21,88,211),65f))
        using(var line = new Pen(Color.White,4.4f))
        using(var output = new MemoryStream())
        {
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.ScaleTransform(size/64f,size/64f);
            shape.AddArc(0,0,32,32,180,90);
            shape.AddArc(32,0,32,32,270,90);
            shape.AddArc(32,32,32,32,0,90);
            shape.AddArc(0,32,32,32,90,90);shape.CloseFigure();
            g.FillPath(color,shape);
            line.StartCap=line.EndCap=LineCap.Round;line.LineJoin=LineJoin.Round;
            g.DrawArc(line,12,12,40,40,0,272);
            g.DrawLines(line,new Point[]{new Point(32,21),new Point(32,33),new Point(40,38)});
            g.FillEllipse(Brushes.White,41.7f,12.7f,6.6f,6.6f);
            g.FillEllipse(Brushes.White,49,21,4,4);
            image.Save(output,ImageFormat.Png);
            return output.ToArray();
        }
    }
    public static void Main(string[] args)
    {
        int[] sizes = {16,24,32,48,64,128,256};
        using (var file = new BinaryWriter(File.Create(args[0])))
        {
            file.Write((short)0);file.Write((short)1);file.Write((short)sizes.Length);
            int offset=6+16*sizes.Length;
            byte[][] layers=new byte[sizes.Length][];
            for(int n=0;n<sizes.Length;n++)
            {
                layers[n]=Layer(sizes[n]);
                file.Write((byte)sizes[n]);file.Write((byte)sizes[n]);file.Write((short)0);
                file.Write((short)1);file.Write((short)32);file.Write(layers[n].Length);
                file.Write(offset);offset+=layers[n].Length;
            }
            foreach(var bytes in layers)file.Write(bytes);
        }
    }
}
