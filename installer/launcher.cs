using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text;
using System.Windows.Forms;

internal static class Launcher
{
    private static bool Chinese { get { return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh"; } }

    [STAThread]
    private static void Main()
    {
        string app = AppDomain.CurrentDomain.BaseDirectory;
        string logs = Path.Combine(app, "logs");
        string logPath = Path.Combine(logs, "launcher.log");
        try
        {
            Directory.CreateDirectory(logs);
            var start = new ProcessStartInfo(Path.Combine(app, "runtime", "node.exe"),
                "\"" + Path.Combine(app, "codex-windows.mjs") + "\"");
            start.WorkingDirectory = app;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.RedirectStandardOutput = true;
            start.RedirectStandardError = true;
            start.StandardOutputEncoding = Encoding.UTF8;
            start.StandardErrorEncoding = Encoding.UTF8;

            var diagnostics = new Queue<string>();
            var sync = new object();
            using (var log = new StreamWriter(new FileStream(logPath, FileMode.Append, FileAccess.Write, FileShare.ReadWrite), new UTF8Encoding(false)))
            using (var process = new Process { StartInfo = start })
            {
                log.AutoFlush = true;
                log.WriteLine("[" + DateTimeOffset.Now.ToString("O") + "] CodexMM Launcher");
                process.OutputDataReceived += (sender, output) => {
                    if (output.Data != null) lock (sync) log.WriteLine(output.Data);
                };
                process.ErrorDataReceived += (sender, output) => {
                    if (output.Data == null) return;
                    lock (sync)
                    {
                        log.WriteLine(output.Data);
                        if (diagnostics.Count == 10) diagnostics.Dequeue();
                        diagnostics.Enqueue(output.Data);
                    }
                };
                process.Start();
                process.BeginOutputReadLine();
                process.BeginErrorReadLine();
                process.WaitForExit();
                if (process.ExitCode != 0)
                {
                    string details = diagnostics.Count == 0 ? (Chinese ? "启动失败。" : "Could not start CodexMM.") : string.Join(Environment.NewLine, diagnostics);
                    ShowError(details, logPath);
                }
            }
        }
        catch (Exception error)
        {
            ShowError(error.Message, logPath);
        }
    }

    private static void ShowError(string details, string logPath)
    {
        string logLabel = Chinese ? "日志文件" : "Log file";
        MessageBox.Show(details + "\n\n" + logLabel + "\n" + logPath, "CodexMM", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}
