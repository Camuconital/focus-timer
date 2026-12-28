using System;
using System.IO;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using Path = System.Windows.Shapes.Path;
using System.Windows.Threading;
using Forms = System.Windows.Forms;
using FilePath = System.IO.Path;

namespace FocusTimer
{
    internal sealed class Capsule : Window
    {
        readonly Action<string> send;
        readonly Grid root, grip, hoverBox;
        readonly Button toggle, log, reset;
        readonly Popup details;
        readonly TextBlock remaining, topic, elapsed, elapsedLabel, fresh, status;
        readonly Path arc, glyph;
        readonly DispatcherTimer show = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(155) };
        readonly DispatcherTimer hide = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(270) };
        readonly string positionPath = FilePath.Combine(Program.DataFolder, "capsule-position.txt");
        readonly string[,] colors = {
            {"#18253c","#f6faff","#8fc9ff"}, {"#f7f9ff","#1d304a","#2566c9"},
            {"#2867bd","#ffffff","#9be6ff"}, {"#b9e6d6","#17483c","#117857"},
            {"#dbd1f6","#443265","#7352c3"}
        };
        IntPtr Handle => new WindowInteropHelper(this).Handle;
        System.Drawing.Point origin;
        int offsetX,offsetY,currentPalette=-1;
        bool pinned, dragging, hasPosition, disposing, preventHover;

        internal Capsule(Action<string> callback, bool testing)
        {
            send = callback;
            Title = testing ? "Focus Timer · 测试胶囊" : "Focus Timer · 悬浮窗";
            WindowStyle=WindowStyle.None;
            ResizeMode=ResizeMode.NoResize;
            AllowsTransparency=true;
            Background=Brushes.Transparent;
            WindowStartupLocation=WindowStartupLocation.Manual;
            ShowActivated=false;
            // Give UI tests a separately addressable window. The normal capsule
            // has no taskbar entry and never replaces the user's foreground app.
            ShowInTaskbar=testing;
            Topmost=true;
            Width=207; Height=70;
            using (var resource=Program.Self.GetManifestResourceStream("Capsule.xaml"))
                root=(Grid)XamlReader.Load(resource);
            Content=root;
            details=Lookup<Popup>("Details");
            details.PlacementTarget=root;
            hoverBox=Lookup<Grid>("HoverBox");
            grip=Lookup<Grid>("Grip");
            toggle=Lookup<Button>("Toggle"); log=Lookup<Button>("LogTime");
            reset=Lookup<Button>("ResetWatch"); elapsedLabel=Lookup<TextBlock>("ElapsedLabel");
            remaining=Lookup<TextBlock>("Remaining"); topic=Lookup<TextBlock>("Subject");
            elapsed=Lookup<TextBlock>("Elapsed"); fresh=Lookup<TextBlock>("Fresh");
            status=Lookup<TextBlock>("Status");
            arc=Lookup<Path>("Arc"); glyph=Lookup<Path>("Glyph");

            show.Tick += (s,e) => {
                show.Stop();
                if (IsVisible && IsMouseOver && !dragging && !preventHover) OpenDetails();
            };
            hide.Tick += (s,e) => {
                hide.Stop();
                if (!IsMouseOver && !hoverBox.IsMouseOver && !pinned) CloseDetails();
            };
            MouseEnter += (s,e) => {hide.Stop();show.Stop();if(!preventHover)show.Start();};
            MouseLeave += (s,e) => {preventHover=false;show.Stop();hide.Start();};
            hoverBox.MouseEnter += (s,e) => hide.Stop();
            hoverBox.MouseLeave += (s,e) => {hide.Stop();hide.Start();};
            grip.MouseLeftButtonDown += BeginMove;
            grip.MouseMove += Moving;
            grip.MouseLeftButtonUp += EndMove;
            grip.LostMouseCapture += (s,e)=>{dragging=false;};
            grip.KeyDown += (s,e) => {
                if (e.Key==Key.Return || e.Key==Key.Space) PinOrDismiss();
                if (e.Key==Key.Escape) CloseDetails();
            };
            MouseRightButtonUp += (s,e)=>PinOrDismiss();
            toggle.Click += (s,e) => send("toggle");
            log.Click += (s,e) => Act("save");
            reset.Click += (s,e) => send((string)reset.Tag);
            Lookup<Button>("Open").Click += (s,e)=>Act("show");
            Lookup<Button>("HidePill").Click += (s,e)=>Act("visibility");
            Closing += (s,e) => {
                if (disposing || Application.Current == null || Application.Current.Dispatcher.HasShutdownStarted) return;
                e.Cancel=true; Act("visibility");
            };
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged += OnDisplayChange;
        }

        T Lookup<T>(string name) where T:class
        {
            return root.FindName(name) as T ?? throw new InvalidOperationException("Missing control: " + name);
        }

        void Act(string command) { CloseDetails(); send(command); }
        void OpenDetails()
        {
            if (!IsVisible || dragging) return;
            details.IsOpen=true;
        }
        void CloseDetails()
        {
            show.Stop(); hide.Stop(); details.IsOpen=false; pinned=false;
        }
        void PinOrDismiss()
        {
            if (pinned) CloseDetails();
            else {pinned=true;OpenDetails();}
        }

        void BeginMove(object sender, MouseButtonEventArgs e)
        {
            if (e.ChangedButton != MouseButton.Left || !Native.GetWindowRect(Handle,out Native.Rect r)) return;
            origin=Forms.Cursor.Position;
            offsetX=origin.X-r.Left; offsetY=origin.Y-r.Top;
            dragging=false;grip.CaptureMouse(); e.Handled=true;
        }

        void Moving(object sender, MouseEventArgs e)
        {
            if (!grip.IsMouseCaptured || e.LeftButton!=MouseButtonState.Pressed) return;
            var pt=Forms.Cursor.Position;
            if (!dragging && Math.Abs(pt.X-origin.X)<5 && Math.Abs(pt.Y-origin.Y)<5) return;
            if (!dragging) { CloseDetails(); dragging=true; }
            Place(pt.X-offsetX,pt.Y-offsetY,Forms.Screen.FromPoint(pt).WorkingArea);
        }

        void EndMove(object sender, MouseButtonEventArgs e)
        {
            if (!grip.IsMouseCaptured) return;
            bool moved=dragging;
            grip.ReleaseMouseCapture();
            if (moved) { SavePosition(); preventHover=IsMouseOver; }
            else PinOrDismiss();
            e.Handled=true;
        }

        void Place(int x, int y, System.Drawing.Rectangle area)
        {
            if (!Native.GetWindowRect(Handle,out Native.Rect r)) return;
            x=Math.Max(area.Left,Math.Min(x,area.Right-(r.Right-r.Left)));
            y=Math.Max(area.Top,Math.Min(y,area.Bottom-(r.Bottom-r.Top)));
            Native.Move(Handle,x,y);
        }

        void SavePosition()
        {
            if (!Native.GetWindowRect(Handle,out Native.Rect r)) return;
            try { File.WriteAllText(positionPath,r.Left+","+r.Top); }
            catch (IOException) {} catch (UnauthorizedAccessException) {}
        }
        void InitialPosition(bool useLast)
        {
            var area=Forms.Screen.PrimaryScreen.WorkingArea;
            Native.GetWindowRect(Handle,out Native.Rect r);
            var x=area.Right-(r.Right-r.Left)-26;
            var y=area.Top+24;
            if (useLast && File.Exists(positionPath))
            {
                try
                {
                    var p=File.ReadAllText(positionPath).Split(',');
                    if (p.Length==2 && int.TryParse(p[0],out var lx) && int.TryParse(p[1],out var ly))
                    {
                        var candidate=new System.Drawing.Point(lx,ly);
                        var screen=Forms.Screen.FromPoint(candidate);
                        if (screen.Bounds.Contains(candidate)) { area=screen.WorkingArea; x=lx; y=ly; }
                    }
                }
                catch (IOException) {} catch (UnauthorizedAccessException) {}
            }
            Place(x,y,area);hasPosition=true;
        }
        void OnDisplayChange(object sender,EventArgs e)
        {
            Dispatcher.BeginInvoke(new Action(()=>{if(!disposing && IsVisible)InitialPosition(true);else hasPosition=false;}));
        }
        internal void ResetPosition()
        {
            new WindowInteropHelper(this).EnsureHandle();
            InitialPosition(false);SavePosition();
        }

        static SolidColorBrush BrushFrom(string value)
        {
            var b=new SolidColorBrush((Color)ColorConverter.ConvertFromString(value));
            b.Freeze(); return b;
        }

        internal void Apply(Snapshot state)
        {
            if (currentPalette!=state.palette)
            {
                currentPalette=state.palette;
                var ink=colors[currentPalette,1];
                root.Resources["Body"]=BrushFrom(colors[currentPalette,0]);
                root.Resources["Ink"]=BrushFrom(ink);
                root.Resources["Ring"]=BrushFrom(colors[currentPalette,2]);
                root.Resources["Soft"]=BrushFrom("#22"+ink.Substring(1));
                root.Resources["Hover"]=BrushFrom("#3c"+ink.Substring(1));
            }
            topic.Text=state.topic;
            topic.ToolTip=state.topic;
            elapsedLabel.Text=state.IsStopwatch ? "秒表已用" : "本轮已用";
            reset.Visibility=state.IsStopwatch ? Visibility.Visible : Visibility.Collapsed;
            reset.IsEnabled=state.CanReset;
            reset.Tag=state.canUndoReset ? "undo-reset" : "reset";
            reset.Content=state.canUndoReset ? "撤销重置" : "重置";
            if(state.floating)
            {
                if(!hasPosition)
                {
                    new WindowInteropHelper(this).EnsureHandle();
                    InitialPosition(true);
                }
                if(!IsVisible) Show();
            }
            else
            {
                CloseDetails();
                if(IsVisible)Hide();
            }
        }

        internal void PaintClock(Snapshot state,long seconds)
        {
            remaining.Text=state.Finished(seconds) && state.settled<seconds
                ? "时间到" : state.Display(seconds);
            elapsed.Text=Snapshot.Digits(seconds);
            long pending=Math.Max(0,seconds-state.settled);
            fresh.Text=Snapshot.Digits(pending);
            status.Text=state.Status(seconds);
            log.IsEnabled=pending>0&&!state.editing;
            string action=state.Action(seconds);
            AutomationProperties.SetName(toggle,action);
            glyph.Data=Geometry.Parse(state.editing ? "M0,1 H14 V13 H0 Z M2,5 V11 H12 V5 Z" :
                state.Finished(seconds) ? "M6,0 H8 V6 H14 V8 H8 V14 H6 V8 H0 V6 H6 Z" :
                state.since.HasValue ? "M1,0 H5 V14 H1 Z M9,0 H13 V14 H9 Z" : "M1,0 L13,7 L1,14 Z");
            if (state.IsStopwatch)
            {
                double sweep=2*Math.PI*(seconds%60)/60;
                arc.Data=new LineGeometry(new Point(14,14),new Point(14+8*Math.Sin(sweep),14-8*Math.Cos(sweep)));
                return;
            }
            double progress=(double)seconds/state.seconds;
            if (progress<=0) {arc.Data=null;return;}
            var geometry=new StreamGeometry();
            double angle=2*Math.PI*Math.Min(.999999,progress);
            using (var ctx=geometry.Open())
            {
                ctx.BeginFigure(new Point(14,2.5),false,false);
                ctx.ArcTo(new Point(14+11.5*Math.Sin(angle),14-11.5*Math.Cos(angle)),
                    new Size(11.5,11.5),0,progress>.5,SweepDirection.Clockwise,true,false);
            }
            geometry.Freeze(); arc.Data=geometry;
        }

        internal void Cleanup()
        {
            disposing=true;
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged -= OnDisplayChange;
            CloseDetails();
        }
    }
}
