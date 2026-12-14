using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text;
using System.Windows.Forms;
using System.Drawing;
using System.Text.RegularExpressions;

internal static class Launcher
{
    private static bool Chinese { get { return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh"; } }

    [STAThread]
    private static void Main(string[] args)
    {
        string app = AppDomain.CurrentDomain.BaseDirectory;
        string logs = Path.Combine(app, "logs");
        string logPath = Path.Combine(logs, "launcher.log");
        try
        {
            Directory.CreateDirectory(logs);
            Application.EnableVisualStyles();
            if (Array.IndexOf(args, "--settings") >= 0 && !Configure(app, false)) return;
            while (true)
            {
            int result;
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
                result = process.ExitCode;
                if (result != 0 && result != 42 && result != 43)
                {
                    string details = diagnostics.Count == 0 ? (Chinese ? "启动失败。" : "Could not start CodexMM.") : string.Join(Environment.NewLine, diagnostics);
                    ShowError(details, logPath);
                }
            }
            if ((result != 42 && result != 43) || !Configure(app, result == 43)) return;
            }
        }
        catch (Exception error)
        {
            ShowError(error.Message, logPath);
        }
    }

    static string T(string zh, string en) { return Chinese ? zh : en; }

    static bool Configure(string app, bool retry)
    {
        string path = Path.Combine(app, ".env");
        string original = File.ReadAllText(File.Exists(path) ? path : path + ".example");
        string[][] fields = {
            new[]{"DEEPSEEK_API_KEY"},
            new[]{"ARK_API_KEY","ARK_ACCESS_KEY_ID","ARK_SECRET_ACCESS_KEY"},
            new[]{"CURSOR_API_KEY"}, new[]{"ANTIGRAVITY_CLI"}
        };
        string[] hints = {
            T("填写 DeepSeek 开放平台的 API Key。", "Enter your DeepSeek API key."),
            T("API Key 用于调用豆包，另两项用于查询已开通模型。", "Enter an Ark API key and the two access keys for model discovery."),
            T("首次使用将自动安装 Cursor SDK，可能需要几分钟。", "The first launch installs the Cursor SDK and may take a few minutes."),
            T("请先登录 Antigravity CLI。默认安装位置可留空。", "Sign in to Antigravity CLI first. Leave blank for the default path.")
        };
        using (var form = new Form()) {
            form.Text = T("CodexMM  ·  模型设置","CodexMM  ·  Model settings");
            form.Font = new Font("Microsoft YaHei UI", 10);
            form.AutoScaleMode = AutoScaleMode.Dpi;
            form.AutoScaleDimensions = new SizeF(96,96);
            form.ClientSize = new Size(520,462);
            form.StartPosition = FormStartPosition.CenterScreen;
            form.FormBorderStyle = FormBorderStyle.FixedDialog;
            form.MaximizeBox = false;
            form.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            form.BackColor = Color.White;
            form.ForeColor = Color.FromArgb(23,35,62);
            form.Controls.Add(new Label {Left=26, Top=19, Width=470, Height=38,
                Font=new Font(form.Font.FontFamily,16,FontStyle.Bold),
                Text=T("选择模型服务","Choose a model provider")});
            form.Controls.Add(new Label {Left=28, Top=62, Width=470, Height=44,
                ForeColor=retry ? Color.Firebrick : Color.SlateGray,
                Text=retry ? T("未获取到模型。请检查网络、密钥或登录状态，再试一次。","No models found. Check your connection, keys or sign-in and retry.")
                    : T("配置一家即可启动。以后可以从开始菜单添加其他服务。","Set up one provider now. Add others later from the Start menu.")});
            var choice = new ComboBox {Left=28, Top=105, Width=464, DropDownStyle=ComboBoxStyle.DropDownList};
            choice.Items.AddRange(new string[]{"DeepSeek", T("豆包（火山方舟）","Doubao (Volcengine Ark)"),"Cursor Composer","Antigravity"});
            var hint = new Label {Left=28,Top=143,Width=465,Height=42,ForeColor=Color.SlateGray};
            var feedback = new Label {Left=28,Top=362,Width=465,Height=39,ForeColor=Color.Firebrick};
            var save = new Button {Left=330,Top=403,Width=162,Height=40,Text=T("保存并启动","Save and launch"),
                FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(42,82,203),ForeColor=Color.White};
            var cancel = new Button {Left=218,Top=403,Width=100,Height=40,Text=T("取消","Cancel"),DialogResult=DialogResult.Cancel};
            var edit = new LinkLabel {Left=28,Top=412,Width=170,Height=28,Text=T("高级设置 · 编辑 .env","Advanced · Edit .env")};
            edit.LinkClicked += delegate {
                Process.Start("notepad.exe","\"" + path + "\"");
                form.DialogResult=DialogResult.Cancel;
            };
            form.Controls.AddRange(new Control[]{choice,hint,feedback,save,cancel,edit});
            form.AcceptButton=save;
            form.CancelButton=cancel;
            var inputs = new Dictionary<string,TextBox>();
            var labels = new Dictionary<string,Label>();
            foreach (string[] group in fields) for (int i=0;i<group.Length;i++) {
                string key=group[i];
                string title=i==1 ? "Access Key ID" : i==2 ? "Secret Access Key" :
                    key=="ANTIGRAVITY_CLI" ? T("agy.exe 路径（可选）","Path to agy.exe (optional)") : "API Key";
                var label=new Label{Left=28,Top=183+59*i,Height=23,Width=464,Text=title};
                var box=new TextBox{Left=28,Top=207+59*i,Width=464,UseSystemPasswordChar=key!="ANTIGRAVITY_CLI"};
                foreach (Match match in Entry(key).Matches(original))
                    box.Text=match.Groups[1].Value.Trim().Trim('"','\'');
                inputs[key]=box;
                labels[key]=label;
                form.Controls.AddRange(new Control[]{label,box});
            }
            choice.SelectedIndexChanged += delegate {
                int index=choice.SelectedIndex;
                int offset=(index==1 ? 0 : inputs["DEEPSEEK_API_KEY"].Top-inputs["ARK_SECRET_ACCESS_KEY"].Top);
                int target=inputs["ARK_SECRET_ACCESS_KEY"].Bottom+10+offset;
                int delta=target-feedback.Top;
                form.Height+=delta;
                feedback.Top+=delta;
                save.Top+=delta;
                cancel.Top+=delta;
                edit.Top+=delta;
                hint.Text=hints[index];
                feedback.Text="";
                foreach(string key in inputs.Keys)
                    inputs[key].Visible=labels[key].Visible=Array.IndexOf(fields[index],key)>=0;
            };
            choice.SelectedIndex=0;
            save.Click += delegate {
                string next=original;
                foreach (string key in fields[choice.SelectedIndex]) {
                    string value=inputs[key].Text.Trim();
                    if (key=="ANTIGRAVITY_CLI") {
                        value=value.Trim('"');
                        if (!File.Exists(value.Length>0 ? value : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".gemini\bin\agy.exe"))) {
                            feedback.Text=T("未找到 agy.exe，请填写完整路径。","Enter the full path to agy.exe."); return;
                        }
                    } else if (value.Length==0 || Regex.IsMatch(value,@"[\s#""'\x60]")) {
                        feedback.Text=T("请填写有效的 ","Enter a valid ") + labels[key].Text;
                        inputs[key].Focus(); return;
                    }
                    string line=key+"="+value;
                    var pattern=Entry(key);
                    next=pattern.IsMatch(next) ? pattern.Replace(next, m=>line) : next.TrimEnd()+"\r\n"+line+"\r\n";
                }
                string temp=path+"."+Guid.NewGuid().ToString("N");
                try {
                    if (File.Exists(path) && File.ReadAllText(path)!=original) {
                        feedback.Text=T("配置已被其他程序更新，请重新打开设置。","Settings changed. Reopen this window."); return;
                    }
                    File.WriteAllText(temp,next,new UTF8Encoding(false));
                    if (File.Exists(path)) File.Replace(temp,path,null); else File.Move(temp,path);
                    form.DialogResult=DialogResult.OK;
                } catch (IOException) {
                    feedback.Text=T("保存失败，请检查文件是否被占用。","Could not save. Check whether .env is busy.");
                } finally { if (File.Exists(temp)) File.Delete(temp); }
            };
            return form.ShowDialog()==DialogResult.OK;
        }
    }

    static Regex Entry(string key) {
        return new Regex(@"(?m)^[ \t]*(?:export[ \t]+)?"+key+@"[ \t]*=([^\r\n]*)");
    }

    private static void ShowError(string details, string logPath)
    {
        string logLabel = Chinese ? "日志文件" : "Log file";
        MessageBox.Show(details + "\n\n" + logLabel + "\n" + logPath, "CodexMM", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}
