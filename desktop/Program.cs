using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;

[assembly: AssemblyTitle("Focus Timer")]
[assembly: AssemblyProduct("Focus Timer")]
[assembly: AssemblyCompany("Camuconital")]
[assembly: AssemblyDescription("悬浮学习计时器")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

namespace FocusTimer
{
    internal static class Program
    {
        internal static readonly Assembly Self = typeof(Program).Assembly;
        internal static readonly string Home = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FocusTimer");
        internal static string Assets => Path.Combine(DataFolder, "app");
        internal static string Runtime => Path.Combine(DataFolder, "WebView2SDK", "1.0.4402.50");
        internal static string DataFolder = Home;

        [STAThread]
        private static int Main(string[] args)
        {
            // QA uses an isolated profile. No test sessions enter the user's history.
            bool testing = args.Contains("--test-profile");
            if (testing) DataFolder = Path.Combine(Path.GetTempPath(), "FocusTimer-Preview-" + Environment.UserName);
            string suffix = testing ? "-Preview" : "";
            using (var mutex = new Mutex(true, @"Local\FocusTimer-Camuconital-v1" + suffix, out bool first))
            {
                if (!first)
                {
                    for (int i=0; i<12; i++) {
                        if (EventWaitHandle.TryOpenExisting(@"Local\FocusTimer-Show-v1" + suffix, out var peer)) {
                            using (peer) peer.Set();
                            break;
                        }
                        Thread.Sleep(50);
                    }
                    return 0;
                }
                using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\FocusTimer-Show-v1" + suffix))
                try
                {
                    Directory.CreateDirectory(Runtime);
                    Directory.CreateDirectory(Assets);
                    Directory.CreateDirectory(DataFolder);
                    foreach (var name in new[] {"Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.Wpf.dll","WebView2Loader.dll"})
                        InstallResource(name, Runtime, name);
                    InstallResource("index.html", Assets, "index.html");
                    InstallResource("WebView2License", Runtime, "LICENSE.txt");
                    InstallResource("WebView2Notice", Runtime, "NOTICE.txt");
                    AppDomain.CurrentDomain.AssemblyResolve += ResolveSdk;
                    return Run(signal, testing);
                }
                catch (Exception ex)
                {
                    Report(ex);
                    return 1;
                }
            }
        }

        private static Assembly ResolveSdk(object sender, ResolveEventArgs args)
        {
            string name = new AssemblyName(args.Name).Name;
            if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.Wpf") return null;
            return Assembly.LoadFrom(Path.Combine(Runtime, name + ".dll"));
        }

        private static void InstallResource(string name, string dir, string file)
        {
            using (var input = Self.GetManifestResourceStream(name))
            using (var buffer = new MemoryStream())
            {
                if (input == null) throw new InvalidDataException(name);
                input.CopyTo(buffer);
                var bytes = buffer.ToArray();
                var destination = Path.Combine(dir, file);
                if (File.Exists(destination) && File.ReadAllBytes(destination).SequenceEqual(bytes)) return;
                var tmp = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
                File.WriteAllBytes(tmp, bytes);
                if (File.Exists(destination)) File.Replace(tmp, destination, null);
                else File.Move(tmp, destination);
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static int Run(EventWaitHandle signal, bool testing)
        {
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            app.DispatcherUnhandledException += (s, e) =>
            {
                e.Handled = true;
                Report(e.Exception);
                app.Shutdown(1);
            };
            var window = new MainWindow(testing);
            app.MainWindow = window;
            var listener = ThreadPool.RegisterWaitForSingleObject(signal, (s, timeout) =>
                app.Dispatcher.BeginInvoke(new Action(window.Restore)), null, Timeout.Infinite, false);
            try { return app.Run(window); }
            finally { listener.Unregister(null); window.Cleanup(); }
        }

        internal static void Report(Exception error)
        {
            var cause = error.GetBaseException();
            string shortMessage = cause.Message;
            try
            {
                Directory.CreateDirectory(DataFolder);
                File.WriteAllText(Path.Combine(DataFolder, "last-error.txt"), error.ToString());
            }
            catch (IOException) {}
            catch (UnauthorizedAccessException) {}
            MessageBox.Show("无法运行 Focus Timer。请确认已安装 Microsoft Edge WebView2 运行时。\n\n" +
                shortMessage, "Focus Timer", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    internal static class Native
    {
        [StructLayout(LayoutKind.Sequential)]
        internal struct Rect { internal int Left, Top, Right, Bottom; }
        [DllImport("user32.dll")] internal static extern bool GetWindowRect(IntPtr window, out Rect rect);
        [DllImport("user32.dll")] internal static extern bool SetWindowPos(IntPtr window, IntPtr after, int x,int y,int cx,int cy,uint flags);
        [DllImport("user32.dll")] internal static extern bool ReleaseCapture();
        [DllImport("user32.dll")] internal static extern bool PostMessage(IntPtr window, uint message, IntPtr w, IntPtr l);
        [DllImport("dwmapi.dll")] internal static extern int DwmSetWindowAttribute(IntPtr hwnd, int property, ref int value, int size);
        internal static void Move(IntPtr hwnd, int x, int y)
        {
            // Keep current size, z-order and keyboard focus.
            SetWindowPos(hwnd, IntPtr.Zero, x, y, 0, 0, 0x0015);
        }
    }
}
