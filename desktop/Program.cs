using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PencilBoxNavy;

internal sealed class GameWindow : Form
{
    private readonly WebView2 view = new() { Dock = DockStyle.Fill };
    private readonly bool check;
    private readonly bool verifySave = Array.IndexOf(Environment.GetCommandLineArgs(), "--verify-save") != -1;
    private Rectangle original;
    private FormWindowState previousState;
    private bool full;

    [STAThread]
    public static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new GameWindow(Array.IndexOf(args, "--check") != -1));
    }

    public GameWindow(bool check)
    {
        this.check = check;
        Text = "课桌海战  ·  Pencil Box Navy";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(31,49,74);
        view.DefaultBackgroundColor = BackColor;
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen!.WorkingArea;
        ClientSize = new Size(Math.Min(1440, (int)(area.Width * .91)), Math.Min(900,(int)(area.Height * .88)));
        MinimumSize = new Size(800,540);
        if (check) { ShowInTaskbar = false; Opacity = 0; ClientSize = new Size(1280,800); }
        Controls.Add(view);
        Shown += async (_, _) => await LoadGame();
    }

    private async Task LoadGame()
    {
        try {
            var cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                     "PencilBoxNavy","WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, cache);
            await view.EnsureCoreWebView2Async(env);
            var web = view.CoreWebView2;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.WebMessageReceived += (_, e) => {
                if (e.WebMessageAsJson == "\"fullscreen\"") ToggleScreen();
            };
            var loaded = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            web.NavigationCompleted += (_,e) => loaded.TrySetResult(e.IsSuccess);
            // A stable origin gives the embedded game a persistent localStorage.
            // Every request is answered in memory, including the offline self-test.
            var gameUrl = check ? "https://check.pencilbox.invalid/" : "https://desk.pencilbox.invalid/";
            using var bundle = Assembly.GetExecutingAssembly().GetManifestResourceStream("navy.html")!;
            using var data = new MemoryStream();
            await bundle.CopyToAsync(data);
            var html = data.ToArray();
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += (_, e) => {
                var main = e.Request.Uri == gameUrl;
                e.Response = env.CreateWebResourceResponse(
                    new MemoryStream(main ? html : Array.Empty<byte>(), false), main ? 200 : 404,
                    main ? "OK" : "Not Found", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
            };
            web.Navigate(gameUrl);
            if (!await loaded.Task.WaitAsync(TimeSpan.FromSeconds(25))) throw new Exception("加载游戏失败");
            view.Focus();
            if (check) {
                await Task.Delay(1400);
                var ready = await web.ExecuteScriptAsync(
                    "!document.getElementById('home').hidden && document.querySelectorAll('.label').length===2 && !!document.getElementById('sea').getContext('webgl2') && document.getElementById('overlay').hidden");
                if (ready != "true") throw new Exception("WebGL 场景加载失败");
                Directory.CreateDirectory("qa");
                await using var image = File.Create("qa/desktop.jpg");
                await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg,image);
                var lab = await web.ExecuteScriptAsync(
                    "document.getElementById('developer').click(); document.querySelectorAll('[data-test-stage]').length===12");
                if (lab != "true") throw new Exception("开发者控制台加载失败");
                await web.ExecuteScriptAsync("document.getElementById('devEnd').click()");
                await Task.Delay(400);
                var art = await web.ExecuteScriptAsync("document.querySelector('.print img').naturalWidth > 1000");
                if (art != "true") throw new Exception("通关画加载失败");
                await web.ExecuteScriptAsync("document.getElementById('albumBack').click();document.getElementById('devBack').click()");
                var arcade = await web.ExecuteScriptAsync(
                    "document.getElementById('arcade').click(); document.querySelectorAll('[data-stage]').length === 12 && !!document.getElementById('launchStage') && document.querySelectorAll('.rank').length === 4");
                if (arcade != "true") throw new Exception("挑战赛加载失败");
                var gear = await web.ExecuteScriptAsync(
                    "document.getElementById('editGear').click();document.getElementById('nextStep').click();document.querySelectorAll('.pick').length===4 && document.getElementById('nextStep').textContent.includes('保存配装')");
                if (gear != "true") throw new Exception("挑战赛配装加载失败");
                await web.ExecuteScriptAsync("document.getElementById('nextStep').click();document.querySelector('.clubBack').click()");
                var menu = await web.ExecuteScriptAsync(
                    "document.getElementById('solo').click(); document.querySelectorAll('.pick').length===12");
                if (menu != "true") throw new Exception("选人界面加载失败");
                if (verifySave) {
                    var saved = await web.ExecuteScriptAsync("!document.getElementById('reuse').hidden");
                    if (saved != "true") throw new Exception("未找到上次搭配");
                    await web.ExecuteScriptAsync("document.getElementById('reuse').click()");
                } else {
                    foreach (var selected in new[] { 2, 3, 2 }) {
                        await web.ExecuteScriptAsync($"document.querySelectorAll('.pick')[{selected}].click(); document.getElementById('nextStep').click()");
                    }
                }
                await web.ExecuteScriptAsync("document.getElementById('intro').click()");
                await Task.Delay(600);
                var playing = await web.ExecuteScriptAsync(
                    "!document.getElementById('game').inert && !document.getElementById('setup') && !!document.getElementById('arc') && !document.querySelector('button#ammo') && !document.getElementById('fire').disabled && document.querySelector('.pilot').title==='皮小川' && document.querySelector('.nameplate span').textContent==='双子号' && document.getElementById('ammo').dataset.type==='2'");
                if (playing != "true") throw new Exception("无法开始决斗");
                await using var duel = File.Create("qa/desktop-duel.jpg");
                await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg,duel);
                Close();
            }
        } catch (Exception error) {
            Environment.ExitCode = 1;
            if (check) Console.Error.WriteLine(error);
            else MessageBox.Show("启动失败，请检查 WebView2 运行时。也可直接打开同目录的网页版。\n\n"+error.Message,Text);
            Close();
        }
    }

    private void ToggleScreen()
    {
        if (!full) {
            var display = Screen.FromControl(this).Bounds;
            previousState = WindowState;
            WindowState = FormWindowState.Normal;
            original = Bounds;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = display;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = original;
            WindowState = previousState;
        }
        full = !full;
    }
}
