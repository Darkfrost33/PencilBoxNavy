using System;
using System.IO;
using System.Globalization;
using System.Text.Json;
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
    private Rectangle original;
    private FormWindowState previousState;
    private bool full;
    private readonly JsonElement messages;

    private string Message(string key)
    {
        var language = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh" ? "zh" : "en";
        return messages.GetProperty(key).GetProperty(language).GetString()!;
    }

    [STAThread]
    public static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new GameWindow());
    }

    public GameWindow()
    {
        using var source = Assembly.GetExecutingAssembly().GetManifestResourceStream("launcher.json")!;
        using var sheet = JsonDocument.Parse(source);
        messages = sheet.RootElement.Clone();
        Text = Message("app.title");
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(31,49,74);
        view.DefaultBackgroundColor = BackColor;
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen!.WorkingArea;
        ClientSize = new Size(Math.Min(1440, (int)(area.Width * .91)), Math.Min(900,(int)(area.Height * .88)));
        MinimumSize = new Size(800,540);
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
            web.DocumentTitleChanged += (_, _) => Text = web.DocumentTitle;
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
            const string gameUrl = "https://desk.pencilbox.invalid/";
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
            if (!await loaded.Task.WaitAsync(TimeSpan.FromSeconds(25))) throw new Exception(Message("app.loadError"));
            view.Focus();
        } catch (Exception error) {
            Environment.ExitCode = 1;
            MessageBox.Show(Message("app.startError") + "\n\n" + error.Message, Text);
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
