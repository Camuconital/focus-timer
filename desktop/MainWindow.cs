using System;
using System.Drawing;
using System.IO;
using System.Media;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;

namespace FocusTimer
{
    // Immutable until the next UI transition. The native clock and the web UI
    // derive their display from the same absolute start and accumulated time.
    internal sealed class Snapshot
    {
        public string kind {get; set;}
        public string mode {get; set;}
        public string topic {get; set;}
        public string content {get; set;}
        public int seconds {get; set;}
        public long settled {get; set;}
        public long elapsedMs {get; set;}
        public long? since {get; set;}
        public bool muted {get; set;}
        public bool floating {get; set;}
        public int palette {get; set;}
        public bool editing {get; set;}
        public bool canUndoReset {get; set;}
        public double height {get; set;}

        public bool IsStopwatch => mode == "stopwatch";
        public bool CanReset => IsStopwatch && !editing && (since.HasValue || elapsedMs > 0 || canUndoReset);
        public bool ValidClock()
        {
            if (IsStopwatch ? seconds != 0 :
                mode != "countdown" || seconds < 1 || seconds > 359999 || elapsedMs > seconds * 1000L) return false;
            return elapsedMs >= 0 && elapsedMs <= 9007199254740991L && settled >= 0 && settled <= elapsedMs / 1000 &&
                (!since.HasValue || (since.Value >= 0 && since.Value < 8640000000000000L)) &&
                (!canUndoReset || (IsStopwatch && !since.HasValue && elapsedMs == 0));
        }
        public long Elapsed(long now)
        {
            long ms = elapsedMs + (since.HasValue ? Math.Max(0L,now - since.Value) : 0);
            return IsStopwatch ? Math.Min(9007199254740991L, ms) / 1000L : Math.Min(seconds, ms / 1000L);
        }
        public bool Finished(long elapsed) => !IsStopwatch && elapsed >= seconds;
        public string Display(long elapsed) => Digits(IsStopwatch ? elapsed : seconds - elapsed);
        public string Action(long elapsed) => editing ? "返回编辑" : Finished(elapsed) ? "新一轮" :
            since.HasValue ? "暂停" : elapsedMs > 0 ? "继续" : "开始";
        public string Status(long elapsed) => Finished(elapsed) ? "已到点" : since.HasValue ? "专注中" :
            elapsedMs > 0 ? "已暂停" : "待开始";
        public static string Digits(long s) => string.Format("{0:00}:{1:00}:{2:00}",s/3600,s/60%60,s%60);
    }

    internal sealed class MainWindow : Window
    {
        const string MainUrl = "https://focus-timer.example/index.html";
        readonly WebView2 browser = new WebView2();
        readonly JavaScriptSerializer parser = new JavaScriptSerializer { MaxJsonLength = 12 * 1024 * 1024 };
        readonly Capsule capsule;
        readonly Forms.NotifyIcon tray;
        readonly Forms.ToolStripMenuItem toggle, reset, floating, mute;
        readonly DispatcherTimer tick = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(200) };
        readonly DispatcherTimer quitTimeout = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
        readonly DispatcherTimer reminder = new DispatcherTimer { Interval = TimeSpan.FromSeconds(8) };
        Snapshot state;
        bool exiting, quitting, finished, disposed, gaveTrayHint;
        long lastSecond = -1;
        IntPtr Handle => new WindowInteropHelper(this).Handle;

        internal MainWindow(bool testing)
        {
            Title = testing ? "Focus Timer · 测试" : "Focus Timer";
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.CanMinimize;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Width = Math.Min(500, SystemParameters.WorkArea.Width - 16);
            Height = Math.Min(450, SystemParameters.WorkArea.Height - 20);
            Background = System.Windows.Media.Brushes.White;
            Content = browser;
            browser.AllowExternalDrop = false;
            SourceInitialized += (s,e) =>
            {
                int rounded = 2;
                Native.DwmSetWindowAttribute(Handle, 33, ref rounded, sizeof(int));
            };
            Loaded += async (s,e) => await StartBrowser();
            Closing += (s,e) => { if (!exiting) { e.Cancel = true; ToTray(); } };
            Application.Current.SessionEnding += (s,e) => {exiting = true;};
            capsule = new Capsule(DispatchAction, testing);
            var menu = new Forms.ContextMenuStrip { ShowImageMargin=false };
            menu.Items.Add("打开 Focus Timer", null, (s,e) => Restore());
            menu.Items.Add(new Forms.ToolStripSeparator());
            toggle = new Forms.ToolStripMenuItem("开始",null,(s,e)=>DispatchAction("toggle"));
            reset = new Forms.ToolStripMenuItem("重置秒表",null,(s,e)=>DispatchAction(
                state?.canUndoReset == true ? "undo-reset" : "reset")) { Visible = false };
            floating = new Forms.ToolStripMenuItem("隐藏悬浮窗",null,(s,e)=>DispatchAction("visibility"));
            mute = new Forms.ToolStripMenuItem("取消静音",null,(s,e)=>DispatchAction("mute"));
            menu.Items.Add(toggle); menu.Items.Add(reset); menu.Items.Add(floating); menu.Items.Add(mute);
            menu.Items.Add(new Forms.ToolStripSeparator());
            menu.Items.Add("退出 Focus Timer",null,(s,e)=>RequestExit());
            tray = new Forms.NotifyIcon
            {
                Icon = System.Drawing.Icon.ExtractAssociatedIcon(Program.Self.Location),
                Text = Title, ContextMenuStrip = menu, Visible = true,
            };
            tray.MouseClick += (s,e) => { if (e.Button == Forms.MouseButtons.Left) Restore(); };
            tick.Tick += (s,e) => PaintClock();
            quitTimeout.Tick += (s,e) => Exit();
            reminder.Tick += (s,e) => EndReminder();
            Activated += (s,e) => EndReminder();
            StateChanged += (s,e) => { if (WindowState == WindowState.Minimized) EndReminder(); };
        }

        async Task StartBrowser()
        {
            try
            {
                CoreWebView2Environment.SetLoaderDllFolderPath(Program.Runtime);
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.DataFolder, "Profile"));
                await browser.EnsureCoreWebView2Async(env);
                var web = browser.CoreWebView2;
                web.Settings.AreDefaultContextMenusEnabled=false;
                web.Settings.IsStatusBarEnabled=false;
                web.Settings.AreDevToolsEnabled=false;
                web.Settings.IsZoomControlEnabled=false;
                web.Settings.AreBrowserAcceleratorKeysEnabled=false;
                web.Settings.IsNonClientRegionSupportEnabled=true;
                web.Settings.IsWebMessageEnabled=true;
                web.SetVirtualHostNameToFolderMapping("focus-timer.example",Program.Assets,CoreWebView2HostResourceAccessKind.Deny);
                web.NavigationStarting += (s,e) => { e.Cancel = e.Uri != MainUrl; };
                web.NewWindowRequested += (s,e) => {e.Handled = true;};
                web.WebMessageReceived += Message;
                web.NavigationCompleted += (s,e) =>
                {
                    if (!e.IsSuccess && !exiting)
                    {
                        Program.Report(new Exception("无法载入本地界面：" + e.WebErrorStatus));
                        Exit();
                    }
                };
                web.Navigate(MainUrl);
                tick.Start();
            }
            catch(Exception error) { Program.Report(error); Exit(); }
        }

        void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (e.Source != MainUrl || exiting) return;
            Snapshot msg;
            try { msg = parser.Deserialize<Snapshot>(e.TryGetWebMessageAsString()); }
            catch (ArgumentException) { return; }
            catch (InvalidOperationException) { return; }
            if (msg == null) return;
            switch(msg.kind)
            {
                case "sync":
                    if (!msg.ValidClock() || msg.palette < 0 || msg.palette > 4 ||
                        string.IsNullOrEmpty(msg.topic) || msg.topic.Length > 32) return;
                    if (state != null && state.editing && !msg.editing) EndReminder();
                    if (state == null || state.since != msg.since || state.seconds != msg.seconds)
                        finished = false;
                    state = msg;
                    lastSecond = -1;
                    capsule.Apply(state);
                    reset.Visible = msg.IsStopwatch;
                    reset.Enabled = msg.CanReset;
                    reset.Text = msg.canUndoReset ? "撤销重置" : "重置秒表";
                    floating.Text = msg.floating ? "隐藏悬浮窗" : "显示悬浮窗";
                    mute.Text = msg.muted ? "取消静音" : "开启静音";
                    PaintClock();
                    break;
                case "drag":
                    Native.ReleaseCapture();
                    Native.PostMessage(Handle, 0x00A1, new IntPtr(2), IntPtr.Zero);
                    break;
                case "reset-position": capsule.ResetPosition(); break;
                case "minimize": WindowState = WindowState.Minimized; break;
                case "tray": ToTray(); break;
                case "restore": Restore(); break;
                case "attention": if(state?.IsStopwatch != true) ShowReminder(); break;
                case "size": Fit(msg.height); break;
                case "sound": if(state != null && !state.IsStopwatch && !state.muted) SystemSounds.Asterisk.Play(); break;
                case "exit-request": RequestExit(); break;
                case "exit-ready": if(quitting) Exit(); break;
                case "export":
                    if(msg.content!=null) Dispatcher.BeginInvoke(new Action(()=>SaveBackup(msg.content)));
                    break;
            }
        }

        void SaveBackup(string content)
        {
            try
            {
                var dialog = new Microsoft.Win32.SaveFileDialog {
                    Filter = "Focus Timer 记录备份 (*.json)|*.json", DefaultExt = ".json",
                    FileName = "focus-timer-" + DateTime.Now.ToString("yyyy-MM-dd") + ".json",
                    AddExtension = true, OverwritePrompt = true,
                };
                if (dialog.ShowDialog(this) != true) return;
                if (!string.Equals(Path.GetExtension(dialog.FileName), ".json", StringComparison.OrdinalIgnoreCase))
                    throw new IOException("请选择 JSON 文件名");
                File.WriteAllText(dialog.FileName,content,new UTF8Encoding(false));
                Send("exported");
            }
            catch (IOException) { Send("export-error"); }
            catch (UnauthorizedAccessException) { Send("export-error"); }
        }

        void Fit(double requested)
        {
            if (requested < 200 || requested > 100000 || double.IsNaN(requested)) return;
            var screen = Forms.Screen.FromHandle(Handle).WorkingArea;
            var source = PresentationSource.FromVisual(this);
            double dpi = source?.CompositionTarget?.TransformToDevice.M22 ?? 1.0;
            Height = Math.Max(260, Math.Min(requested + 1,screen.Height / dpi - 22));
            if (WindowState == WindowState.Normal && IsVisible) KeepInView();
        }

        void KeepInView()
        {
            if (!Native.GetWindowRect(Handle, out Native.Rect r)) return;
            var area = Forms.Screen.FromHandle(Handle).WorkingArea;
            int x = Math.Max(area.Left, Math.Min(r.Left, area.Right - (r.Right - r.Left)));
            int y = Math.Max(area.Top, Math.Min(r.Top, area.Bottom - (r.Bottom - r.Top)));
            if (x != r.Left || y != r.Top) Native.Move(Handle, x, y);
        }

        void PaintClock()
        {
            if (state == null || exiting) return;
            long elapsed=state.Elapsed(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            if (elapsed == lastSecond) return;
            lastSecond=elapsed;
            tray.Text="Focus Timer · " + (state.IsStopwatch ? "秒表 " : "") + state.Display(elapsed) + " · " + state.Status(elapsed);
            toggle.Text=state.Action(elapsed);
            capsule.PaintClock(state,elapsed);
            // The native timer can wake the WebView even when the window is hidden.
            if (!finished && state.since.HasValue && state.Finished(elapsed))
            {
                finished = true;
                ShowReminder();
                Send("deadline");
            }
        }

        void DispatchAction(string command)
        {
            if (command == "show" || command == "save" || state?.editing == true && command == "toggle") Restore();
            Send(command);
        }
        void Send(string command)
        {
            if (!exiting && browser.CoreWebView2 != null) browser.CoreWebView2.PostWebMessageAsString(command);
        }
        void ToTray()
        {
            EndReminder();
            Hide();
            // A Windows notification can itself make a sound.
            if (gaveTrayHint || tray==null || state == null || state.muted) return;
            gaveTrayHint=true;
            tray.ShowBalloonTip(2200, "Focus Timer", "已收起到托盘。点击托盘图标随时打开。", Forms.ToolTipIcon.Info);
        }
        void Reveal()
        {
            if (!IsVisible) Show();
            if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
            KeepInView();
        }
        // A countdown may expire while someone is typing in another application.
        // Show the confirmation briefly on top without requesting keyboard focus.
        void ShowReminder()
        {
            if (exiting || quitting || reminder.IsEnabled) return;
            ShowActivated = false;
            try { Reveal(); } finally { ShowActivated = true; }
            if (IsActive) return;
            Topmost = true;
            reminder.Start();
        }
        void EndReminder()
        {
            reminder.Stop();
            if (Topmost) Topmost = false;
        }
        internal void Restore()
        {
            if (exiting) return;
            EndReminder();
            Reveal();
            Activate();
        }
        void RequestExit()
        {
            if (quitting) return;
            quitting = true;
            if (state == null) { Exit(); return; }
            quitTimeout.Start();
            Send("quit");
        }
        void Exit()
        {
            if (exiting) return;
            exiting = true;
            capsule.Cleanup();
            Application.Current.Shutdown();
        }
        internal void Cleanup()
        {
            if (disposed) return;
            exiting=true; disposed=true;
            quitTimeout.Stop(); tick.Stop(); reminder.Stop();
            tray.Visible=false;
            tray.ContextMenuStrip.Dispose(); tray.Icon.Dispose(); tray.Dispose();
            capsule.Cleanup();
            browser.Dispose();
        }
    }
}
