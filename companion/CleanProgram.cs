using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class CleanProgram : Form
{
    private readonly WebView2 view = new WebView2();
    private readonly string host;
    private readonly Label loading = new Label {
        BackColor = Color.FromArgb(16,19,27), ForeColor = Color.White,
        Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
        Text = "正在连接深圳联赛导播台…"
    };
    private readonly Size setupSize;
    private bool isOutput;

    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr window, IntPtr order, int x, int y, int w, int h, uint flags);
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int value, int size);

    [STAThread]
    private static void Main(string[] args)
    {
        int port = 17826;
        if (args.Length == 2 && args[0] == "--port" && (!int.TryParse(args[1],out port) || port < 1 || port > 65535)) return;
        bool first;
        using (var mutex = new Mutex(true, @"Local\SZLeagueProgram_" + port, out first))
        {
            if (!first) {
                MessageBox.Show("节目窗口已打开。按 Alt + Tab 切换到「深圳联赛 · 无边框节目」。","深圳联赛");
                return;
            }
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { Application.EnableVisualStyles(); }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new CleanProgram(port));
        }
    }

    private CleanProgram(int port)
    {
        host = "http://127.0.0.1:" + port;
        Text = "深圳联赛 · 无边框节目";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode = AutoScaleMode.None;
        StartPosition = FormStartPosition.Manual;
        FormBorderStyle = FormBorderStyle.None;
        BackColor = Color.Black;
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        var scale = Math.Min(1.45, Math.Min(area.Width / 1120.0, area.Height / 740.0));
        setupSize = new Size((int)(900 * scale), (int)(554 * scale));
        Bounds = new Rectangle(area.Left + (area.Width-setupSize.Width)/2,
                               area.Top + (area.Height-setupSize.Height)/2,setupSize.Width,setupSize.Height);
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = Color.Black;
        Controls.Add(view);
        Controls.Add(loading);
        Shown += StartBrowser;
    }

    private async Task<bool> DirectorReady()
    {
        var request = (HttpWebRequest)WebRequest.Create(host + "/api/hello");
        request.Proxy = null;
        request.AllowAutoRedirect = false;
        request.Timeout = 2000;
        try {
            using (var response = await request.GetResponseAsync())
            using (var reader = new StreamReader(response.GetResponseStream()))
                return (await reader.ReadToEndAsync()).Contains("sz-league-director");
        } catch (WebException) { return false; }
    }

    private async void StartBrowser(object sender, EventArgs args)
    {
        try {
            int squareCorners = 1, noBorder = -2;
            DwmSetWindowAttribute(Handle, 33, ref squareCorners, 4);
            DwmSetWindowAttribute(Handle, 34, ref noBorder, 4);
            while (!await DirectorReady()) {
                if (MessageBox.Show(this, "请先在这台电脑上启动深圳联赛导播台，然后点「重试」。\n连接地址  " + host,
                    Text, MessageBoxButtons.RetryCancel, MessageBoxIcon.Information) != DialogResult.Retry) { Close(); return; }
            }
            string cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                        "SZLeague","CleanProgram",new Uri(host).Port.ToString());
            var options = new CoreWebView2EnvironmentOptions(
                "--autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding " +
                "--disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion");
            var env = await CoreWebView2Environment.CreateAsync(null, cache, options);
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.NewWindowRequested += (s,e) => { e.Handled = true; };
            core.NavigationStarting += (s,e) => {
                if (!e.Uri.StartsWith(host+"/program?",StringComparison.Ordinal)) e.Cancel = true;
            };
            core.WebMessageReceived += Received;
            core.NavigationCompleted += (s,e) => {
                if (!e.IsSuccess) { MessageBox.Show(this,"节目页加载失败。请确认导播台已启动，再打开节目窗口。",Text); Close(); }
            };
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("clean.js"))
            using (var reader = new StreamReader(stream))
                await core.AddScriptToExecuteOnDocumentCreatedAsync(reader.ReadToEnd());
            core.Navigate(host + "/program?clean=1");
        } catch (Exception error) {
            if (IsDisposed) return;
            MessageBox.Show(this,"请检查导播服务、同目录的 DLL 文件和 Microsoft Edge WebView2 运行时。\n\n"+error.Message,Text);
            Close();
        }
    }

    private void Received(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(host+"/program?",StringComparison.Ordinal)) return;
        var command = e.TryGetWebMessageAsString();
        if (command == "ready") { loading.Visible = false; return; }
        if (command == "close") { Close(); return; }
        if (command == "output") {
            isOutput = true;
            // Keep a real, visible HWND behind other windows for window capture.
            var area = Screen.FromControl(this).Bounds;
            SetWindowPos(Handle, new IntPtr(1), area.Left + (area.Width-1920)/2,
                         area.Top + (area.Height-1080)/2,1920,1080,0x0010);
        }
        if (command == "setup") {
            isOutput = false;
            var area = Screen.FromControl(this).WorkingArea;
            Bounds = new Rectangle(area.Left+(area.Width-setupSize.Width)/2,area.Top+(area.Height-setupSize.Height)/2,
                                   setupSize.Width,setupSize.Height);
        }
    }

    protected override void WndProc(ref Message msg)
    {
        // A minimized WebView would stop rendering. Lower it instead.
        if (isOutput && msg.Msg == 0x0112 && (msg.WParam.ToInt64() & 0xfff0) == 0xf020) {
            SetWindowPos(Handle,new IntPtr(1),0,0,0,0,0x0013);
            return;
        }
        base.WndProc(ref msg);
    }
}
