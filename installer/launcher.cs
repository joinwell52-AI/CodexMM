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
    private static bool loadChinese;
    private static bool configCache;
    private static bool restartForCache;
    static string CacheFile(string app) { return Path.Combine(app,".picker-profile","config-cache.choice"); }
    internal static string CacheChoice(string app) {
        string file=CacheFile(app);
        if(!File.Exists(file))return "";
        string value=File.ReadAllText(file).Trim();
        return value=="1" || value=="0" ? value : "";
    }

    static bool LocalRuntimeActive(string app) {
        string runtime=Path.Combine(app,"runtime","node.exe");
        foreach(var p in Process.GetProcessesByName("node")) {
            using(p) {
                try {
                    if(String.Equals(p.MainModule.FileName,runtime,StringComparison.OrdinalIgnoreCase)) return true;
                } catch(InvalidOperationException) {} catch(System.ComponentModel.Win32Exception) {}
            }
        }
        return false;
    }
    private static readonly Version BuildVersion = typeof(Launcher).Assembly.GetName().Version;
    private static readonly string VersionLabel = "v" + BuildVersion.ToString(BuildVersion.Revision>0?4:3);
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
            configCache=CacheChoice(app)!="0";
            if (Array.IndexOf(args, "--settings") >= 0) {
                Configure(app, false);
                return;
            } else if (Array.IndexOf(args, "--welcome") >= 0 || CacheChoice(app)=="" || !File.Exists(Path.Combine(app,".skip-welcome")) || LocalRuntimeActive(app)) {
                if (!Welcome(app)) return;
            }
            while (true)
            {
            if(loadChinese || restartForCache)DesktopRestart.Stop(app);
            int result;
            var start = new ProcessStartInfo(Path.Combine(app, "runtime", "node.exe"),
                "\"" + Path.Combine(app, "codex-windows.mjs") + "\"");
            start.WorkingDirectory = app;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.EnvironmentVariables["CODEXMM_LOAD_CHINESE"]=loadChinese?"1":"0";
            start.EnvironmentVariables["CODEXMM_CONFIG_CACHE"]=configCache?"1":"0";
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
                log.WriteLine("[" + DateTimeOffset.Now.ToString("O") + "] CodexMM Launcher " + VersionLabel);
                process.OutputDataReceived += (sender, output) => {
                    if (output.Data != null) lock (sync) log.WriteLine(output.Data);
                };
                process.ErrorDataReceived += (sender, output) => {
                    if (output.Data == null) return;
                    // Partial provider failures are already recorded in the log.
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
                if (result == 47) {
                    throw new IOException(T("另一个 CodexMM 实例刚刚启动，本次中文加载已停止。请重新点击「加载中文」。", "Another CodexMM instance just started. Choose Load Chinese again."));
                }
                if (result == 44)
                {
                    var refresh = T(
                        "配置已保存。当前 CodexMM 仍在使用原模型列表。\n\n请保存工作，在刚打开的 CodexMM 窗口选择「文件 → 退出」。只点右上角 × 可能仍会在后台运行。\n\n退出后点「重试」重新启动，或点「取消」稍后再启动。",
                        "Settings saved. The running CodexMM still uses the previous model list.\n\nSave your work and choose File → Quit in the reopened CodexMM window. Closing the window may leave it running.\n\nChoose Retry after quitting to relaunch, or Cancel to do it later.");
                    if (MessageBox.Show(refresh, T("CodexMM · 刷新模型列表","CodexMM · Refresh models"),
                        MessageBoxButtons.RetryCancel, MessageBoxIcon.Information) == DialogResult.Retry) continue;
                    return;
                }
                if (result != 0 && result != 42 && result != 43)
                {
                    string details = diagnostics.Count == 0 ? (Chinese ? "启动失败。" : "Could not start CodexMM.") : string.Join(Environment.NewLine, diagnostics);
                    ShowError(details, logPath);
                }
            }
            if ((result != 42 && result != 43) || !Configure(app, result == 43) || !Welcome(app)) return;
            }
        }
        catch (Exception error)
        {
            ShowError(error.Message, logPath);
        }
    }

    static string T(string zh, string en) { return Chinese ? zh : en; }
    static int selectedProvider;
    static readonly Dictionary<int,string> checks=new Dictionary<int,string>();
    static string[] names {get{return new[]{"DeepSeek",T("豆包 · 火山方舟","Doubao · Ark"),"Cursor Composer","Antigravity · Gemini","LM Studio",T("千问 · Qwen","Qwen · Alibaba Cloud"),T("自定义服务","Custom API")};}}

    static Dictionary<int,string> CheckModels(string app,List<int> changed,string candidate) {
        var results=new Dictionary<int,string>();
        foreach(int i in changed) results[i]=T("检查未完成","Check failed");
        var start=new ProcessStartInfo(Path.Combine(app,"runtime","node.exe"),
            "\""+Path.Combine(app,"codex-windows.mjs")+"\" --check "+String.Join(",",changed));
        start.WorkingDirectory=app;
        start.UseShellExecute=false;
        start.CreateNoWindow=true;
        start.RedirectStandardOutput=true;
        start.RedirectStandardError=true;
        start.RedirectStandardInput=true;
        using(var p=Process.Start(start)){
            p.BeginErrorReadLine();
            var output=p.StandardOutput.ReadToEndAsync();
            var bytes=Encoding.UTF8.GetBytes(candidate);
            p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
            p.StandardInput.Close();
            if(!p.WaitForExit(165000)){p.Kill();return results;}
            foreach(Match m in Regex.Matches(output.Result,@"(?m)^CHECK ([0-6]) (\d+) ([a-z0-9]+)\r?$")){
                int i=Int32.Parse(m.Groups[1].Value);
                string count=m.Groups[2].Value, reason=m.Groups[3].Value;
                if(!results.ContainsKey(i))continue;
                results[i]=count!="0"?count+T(" 个模型"," models")+(reason.StartsWith("tools")?T("，工具 "," · tools ")+reason.Substring(5):""):
                    reason=="activation"?T("检查 AK/SK 权限","Check AK/SK"):
                    reason=="empty"?T("无可用模型","No models"):
                    reason=="cli"?T("检查 CLI 登录","Check CLI login"):
                    reason=="cursor"?T("检查 Key、SDK 或网络","Check key/SDK/network"):
                    reason=="settings"?T("配置不完整","Check settings"):
                    Regex.IsMatch(reason,@"^\d{3}$")?"HTTP "+reason:T("连接失败","Connection failed");
            }
        }
        return results;
    }

    static string CliPath(string value) {
        if(String.IsNullOrWhiteSpace(value))value=Environment.GetEnvironmentVariable("ANTIGRAVITY_CLI");
        if(String.IsNullOrWhiteSpace(value))value=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".gemini\bin\agy.exe");
        return value.Trim().Trim('"');
    }

    static bool Welcome(string app)
    {
        string marker=Path.Combine(app,".skip-welcome");
        bool skipNext=File.Exists(marker);
        while (true) {
            bool running=LocalRuntimeActive(app);
            var result=ShowWelcome(app,ref skipNext,running);
            if(result==DialogResult.Yes) {
                Configure(app,false);
                continue;
            }
            loadChinese=result==DialogResult.Retry;
            if(!loadChinese && result!=DialogResult.OK)return false;
            restartForCache=running && CacheChoice(app)!=(configCache?"1":"0");
            if(skipNext)File.WriteAllText(marker,"1");
            else if(File.Exists(marker))File.Delete(marker);
            return true;
        }
    }

    internal static bool UsedDefaultConfig(string app) {
        var logs=Path.Combine(app,@".picker-profile\localappdata\Codex\Logs");
        for(int day=0;day<2;day++) {
            var dir=new DirectoryInfo(Path.Combine(logs,DateTime.Now.AddDays(-day).ToString("yyyy/MM/dd",CultureInfo.InvariantCulture)));
            if(!dir.Exists)continue;
            var files=dir.GetFiles("codex-desktop-*.log");
            Array.Sort(files,(a,b)=>b.CreationTimeUtc.CompareTo(a.CreationTimeUtc));
            for(int i=0;i<Math.Min(files.Length,12);i++) {
                using(var file=new FileStream(files[i].FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
                using(var reader=new StreamReader(file)) {
                    for(int j=0;j<500;j++) {
                        var line=reader.ReadLine();
                        if(line==null)break;
                        if(line.Contains("[electron-message-handler] Codex runtime config selected "))
                            return line.Contains("runtimeInstallConfig={} source=default");
                    }
                }
            }
        }
        return false;
    }

    static DialogResult ShowWelcome(string app,ref bool skipNext,bool running)
    {
        var values=new Dictionary<string,string>();
        foreach(var file in new[]{Path.Combine(app,".picker-profile","agent-providers.env"),Path.Combine(app,".env")}) {
            if(!File.Exists(file)) continue;
            foreach(Match m in Regex.Matches(File.ReadAllText(file),@"(?m)^[ \t]*(?:export[ \t]+)?([A-Z_]+)[ \t]*=([^\r\n]*)"))
                values[m.Groups[1].Value]=m.Groups[2].Value.Trim().Trim('"','\'');
        }
        Func<string,string> get=k=>values.ContainsKey(k)?values[k]:"";
        string cli=CliPath(get("ANTIGRAVITY_CLI"));
        bool arkKeys=get("ARK_ACCESS_KEY_ID")!="" || get("ARK_SECRET_ACCESS_KEY")!="";
        bool[] ready={
            get("DEEPSEEK_API_KEY")!="",
            get("ARK_API_KEY")!="" && get(arkKeys?"ARK_ACCESS_KEY_ID":"ACCESS_KEY_ID")!="" && get(arkKeys?"ARK_SECRET_ACCESS_KEY":"SECRET_ACCESS_KEY")!="",
            !String.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("CURSOR_API_KEY")??get("CURSOR_API_KEY")) || File.Exists(Environment.GetEnvironmentVariable("CURSOR_KEY_FILE")??get("CURSOR_KEY_FILE")),
            File.Exists(cli),get("LMSTUDIO_BASE_URL")!="",get("QWEN_API_KEY")!="",get("CUSTOM_BASE_URL")!="" && get("CUSTOM_MODEL_ID")!=""
        };
        var tips=new[]{"API Key",T("API Key 和 AK / SK","API key and AK / SK"),"Cursor API Key",T("使用本机 CLI 登录","Sign in via local CLI"),T("本地服务","Local server"),"API Key",T("地址和模型 ID","URL + model ID")};
        var ink=Color.FromArgb(24,35,65);
        var muted=Color.FromArgb(74,91,117);
        var blue=Color.FromArgb(40,78,205);
        using(var form=new Form()){
            form.Text=T("CodexMM  ·  启动说明","CodexMM  ·  Welcome");
            form.Font=new Font("Microsoft YaHei UI",10);
            form.AutoScaleMode=AutoScaleMode.Dpi;
            form.AutoScaleDimensions=new SizeF(96,96);
            form.ClientSize=new Size(616,642);
            form.StartPosition=FormStartPosition.CenterScreen;
            form.FormBorderStyle=FormBorderStyle.FixedDialog;
            form.MaximizeBox=false;
            form.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            form.BackColor=Color.White;
            form.ForeColor=ink;
            form.Controls.Add(new PictureBox {Left=28,Top=25,Width=48,Height=48,Image=new Icon(form.Icon,48,48).ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom});
            form.Controls.Add(new Label {Left=87,Top=28,Width=365,Height=43,Font=new Font(form.Font.FontFamily,17,FontStyle.Bold),
                Text=T("Codex 多模型启动器","CodexMM Launcher")});
            form.Controls.Add(new Label {Left=452,Top=25,Width=136,Height=48,ForeColor=muted,
                TextAlign=ContentAlignment.MiddleRight,Text=VersionLabel});
            form.Controls.Add(new Label {Left=28,Top=90,Width=560,Height=56,ForeColor=muted,
                Text=T("用独立配置打开官方 Codex。配置一家服务即可启动，进入聊天后点击输入框旁的模型名称切换模型。","Open Codex with a separate profile. Set up one provider, then use the model picker beside the chat box to switch models.")});
            for(int i=0;i<names.Length;i++){
                var row=new Panel {Left=28,Top=145+i*30,Width=560,Height=29,BackColor=Color.FromArgb(244,247,252)};
                int index=i;
                row.Controls.Add(new Label {Left=13,Top=5,Height=24,Width=185,Text=names[i]});
                row.Controls.Add(new Label {Left=200,Top=5,Height=24,Width=141,Text=tips[i],ForeColor=muted});
                var link=new LinkLabel {Left=485,Top=5,Height=24,Width=74,Text=T("配置","Set up")};
                link.LinkClicked+=delegate{selectedProvider=index;form.DialogResult=DialogResult.Yes;};
                row.Controls.Add(link);
                string status;
                bool tested=checks.TryGetValue(i,out status);
                row.Controls.Add(new Label {Left=337,Top=0,Height=29,Width=140,TextAlign=ContentAlignment.MiddleCenter,
                    ForeColor=tested&&!Char.IsDigit(status[0])?Color.Firebrick:ready[i]?Color.FromArgb(0,116,86):muted,
                    Text=tested?status:ready[i]?(i==3?T("已检测到 CLI","CLI detected"):T("已填写","Configured")):
                        (i==3?T("未检测到 CLI","CLI not found"):T("未配置","Not set"))});
                form.Controls.Add(row);
            }
            bool any=Array.IndexOf(ready,true)>=0;
            form.Controls.Add(new Label {Left=28,Top=359,Width=560,Height=60,ForeColor=muted,
                Text=!any?T("点击「配置模型」添加服务。已有 Gemini 订阅？安装并登录 Antigravity CLI 后即可自动检测。","Choose Model settings to add a provider. For Gemini, install and sign in to Antigravity CLI."):
                    ready[3]?T("已检测到 Antigravity CLI，无需填写路径。","Antigravity CLI detected. No path entry needed.")+Environment.NewLine+cli:
                    T("启动时会查询账号可用的模型。要添加其他服务，请点击「配置模型」。","Available models are checked at launch. Use Model settings to add another provider.")});
            var chinese=new Button {Left=430,Top=423,Width=158,Height=43,Text="重启并重试中文",Enabled=any,DialogResult=DialogResult.Retry};
            form.Controls.Add(chinese);
            var language=new Label {Left=28,Top=420,Width=395,Height=52,ForeColor=muted,TextAlign=ContentAlignment.MiddleLeft,
                Text=T("中文界面依赖桌面端获取远端配置。保存工作后可重启独立窗口重试。","Chinese requires online configuration. Save work before restarting CodexMM.")};
            form.Controls.Add(language);
            form.Shown+=async delegate {
                try {
                    if(await System.Threading.Tasks.Task.Run(()=>UsedDefaultConfig(app)) && !form.IsDisposed) {
                        language.ForeColor=Color.FromArgb(151,77,0);
                        language.Text=T("上次使用了默认运行配置。若界面为英文，请先检查网络并保存工作，再重启重试。","Last startup used defaults. If still in English, check connectivity and save work before retrying.");
                    }
                } catch(IOException) {} catch(UnauthorizedAccessException) {}
            };
            var cache=new CheckBox {Left=28,Top=476,Width=560,Height=32,Checked=configCache,
                Text=T("启用配置缓存","Enable configuration cache")};
            form.Controls.Add(cache);
            form.Controls.Add(new Label {Left=48,Top=509,Width=540,Height=60,ForeColor=muted,
                Text=T("首次联网后可复用中文配置。此选项同时开启 OpenAI 使用统计，可能发送设备和使用信息。仅影响 CodexMM，重启前请保存工作。","Start online once to cache language settings. This enables OpenAI analytics and may send device and usage data. Save work before restarting CodexMM.")});
            var skip=new CheckBox {Left=28,Top=579,Width=218,Height=34,Checked=skipNext,Text=T("下次直接启动","Skip this screen next time")};
            var settings=new Button {Left=267,Top=574,Width=151,Height=43,Text=T("配置模型","Model settings"),DialogResult=DialogResult.Yes};
            var launch=new Button {Left=430,Top=574,Width=158,Height=43,Enabled=any,DialogResult=DialogResult.OK};
            string saved=CacheChoice(app);
            Action refresh=()=>launch.Text=running && saved!=(cache.Checked?"1":"0") ? T("保存并重启","Save and restart") : T("进入 Codex","Open Codex");
            cache.CheckedChanged+=delegate{refresh();};
            refresh();
            var primary=any?launch:settings;
            primary.FlatStyle=FlatStyle.Flat; primary.BackColor=blue; primary.ForeColor=Color.White;
            form.Controls.AddRange(new Control[]{skip,settings,launch});
            form.AcceptButton=primary;
            var result=form.ShowDialog();
            skipNext=skip.Checked;
            configCache=cache.Checked;
            return result;
        }
    }

    static bool Configure(string app, bool retry)
    {
        string path = Path.Combine(app, ".env");
        string original = File.ReadAllText(File.Exists(path) ? path : path + ".example");
        string[][] fields = {
            new[]{"DEEPSEEK_API_KEY"},
            new[]{"ARK_API_KEY","ARK_ACCESS_KEY_ID","ARK_SECRET_ACCESS_KEY"},
            new[]{"CURSOR_API_KEY"}, new[]{"ANTIGRAVITY_CLI"}, new[]{"LMSTUDIO_BASE_URL","LMSTUDIO_API_KEY"}, new[]{"QWEN_API_KEY"},
            new[]{"CUSTOM_BASE_URL","CUSTOM_MODEL_ID","CUSTOM_API_KEY"}
        };
        string[] hints = {
            T("填写 DeepSeek 开放平台的 API Key。", "Enter your DeepSeek API key."),
            T("API Key 用于调用豆包，另两项用于查询已开通模型。", "Enter an Ark API key and the two access keys for model discovery."),
            T("首次使用将自动安装 Cursor SDK，可能需要几分钟。", "The first launch installs the Cursor SDK and may take a few minutes."),
            T("请先登录 Antigravity CLI。默认安装位置可留空。", "Sign in to Antigravity CLI first. Leave blank for the default path."),
            T("启动本地服务并加载模型，填写 Reachable at 地址。","Load a model and enter the local Reachable at URL."),
            T("填写阿里云百炼（北京）的千问 API Key。","Enter your Alibaba Cloud Model Studio API key (Beijing)."),
            T("仅填可信地址。保存时测试聊天和模拟工具，可能产生费用。","Use a trusted URL. Save tests chat and simulated tools. API fees may apply.")
        };
        using (var form = new Form()) {
            form.Text = "CodexMM " + VersionLabel + T("  ·  模型设置","  ·  Model settings");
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
                    : T("点击「保存」会先检查修改过的服务。全部通过后才会保存。","Save checks each edited provider first. All must pass before changes are saved.")});
            var choice = new ComboBox {Left=28, Top=105, Width=464, DropDownStyle=ComboBoxStyle.DropDownList};
            choice.Items.AddRange(names);
            var hint = new Label {Left=28,Top=143,Width=465,Height=42,ForeColor=Color.SlateGray};
            var feedback = new Label {Left=28,Top=362,Width=465,Height=39,ForeColor=Color.Firebrick};
            var save = new Button {Left=330,Top=403,Width=162,Height=40,Text=T("保存","Save"),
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
            var initial = new Dictionary<string,string>();
            var labels = new Dictionary<string,Label>();
            foreach (string[] group in fields) for (int i=0;i<group.Length;i++) {
                string key=group[i];
                string title=key=="CUSTOM_BASE_URL" ? T("接口地址（例如 https://example.com/v1）","API URL (e.g. https://example.com/v1)") :
                    key=="CUSTOM_MODEL_ID" ? T("模型 ID（多个用英文逗号分隔）","Model IDs (comma separated)") :
                    key=="CUSTOM_API_KEY" ? T("API Key（可选）","API key (optional)") :
                    key=="LMSTUDIO_BASE_URL" ? T("本地地址","Local URL") :
                    key=="LMSTUDIO_API_KEY" ? T("API Token（可选）","API token (optional)") :
                    i==1 ? "Access Key ID" : i==2 ? "Secret Access Key" :
                    key=="ANTIGRAVITY_CLI" ? T("agy.exe 路径（可选）","Path to agy.exe (optional)") : "API Key";
                var label=new Label{Left=28,Top=183+59*i,Height=23,Width=464,Text=title};
                var box=new TextBox{Left=28,Top=207+59*i,Width=464,UseSystemPasswordChar=key!="ANTIGRAVITY_CLI" && key!="LMSTUDIO_BASE_URL" && key!="CUSTOM_BASE_URL" && key!="CUSTOM_MODEL_ID"};
                foreach (Match match in Entry(key).Matches(original))
                    box.Text=match.Groups[1].Value.Trim().Trim('"','\'');
                inputs[key]=box;
                initial[key]=box.Text;
                labels[key]=label;
                form.Controls.AddRange(new Control[]{label,box});
            }
            inputs["CUSTOM_BASE_URL"].TextChanged+=delegate{ inputs["CUSTOM_API_KEY"].Clear(); };
            var cliBox=inputs["ANTIGRAVITY_CLI"];
            string detectedPath=CliPath(cliBox.Text);
            bool detected=File.Exists(detectedPath);
            if(detected){
                cliBox.Text=initial["ANTIGRAVITY_CLI"]=detectedPath;
                cliBox.ReadOnly=true;
                cliBox.SelectionStart=0;
                labels["ANTIGRAVITY_CLI"].Text=T("已检测到 agy.exe","Detected agy.exe");
                hints[3]=T("已自动识别路径，无需输入。点击「保存」检查订阅模型。","Path detected. Click Save to check your subscription models.");
            }
            choice.SelectedIndexChanged += delegate {
                int index=choice.SelectedIndex;
                int target=inputs[fields[index][fields[index].Length-1]].Bottom+10;
                int delta=target-feedback.Top;
                form.Height+=delta;
                feedback.Top+=delta;
                save.Top+=delta;
                cancel.Top+=delta;
                edit.Top+=delta;
                hint.Text=hints[index];
                save.Text=index==6?T("测试并保存","Test and save"):T("保存","Save");
                feedback.Text="";
                foreach(string key in inputs.Keys)
                    inputs[key].Visible=labels[key].Visible=Array.IndexOf(fields[index],key)>=0;
            };
            choice.SelectedIndex=selectedProvider;
            save.Click += async delegate {
                string next=original;
                var changed=new List<int>();
                for(int i=0;i<fields.Length;i++)
                    if(Array.Exists(fields[i],k=>inputs[k].Text!=initial[k])) changed.Add(i);
                if(changed.Count==0) changed.Add(choice.SelectedIndex);
                foreach (int index in changed) foreach (string key in fields[index]) {
                    string value=inputs[key].Text.Trim();
                    if (key=="ANTIGRAVITY_CLI") {
                        value=value.Trim('"');
                        if(detected)continue;
                        if (!File.Exists(CliPath(value))) {
                            choice.SelectedIndex=index;
                            feedback.Text=T("未找到 agy.exe，请填写完整路径。","Enter the full path to agy.exe."); return;
                        }
                    } else if ((value.Length==0 && key!="LMSTUDIO_API_KEY" && key!="CUSTOM_API_KEY") || Regex.IsMatch(value,@"[\s#""'\x60]")) {
                        choice.SelectedIndex=index;
                        feedback.Text=T("请填写有效的 ","Enter a valid ") + labels[key].Text;
                        inputs[key].Focus(); return;
                    }
                    string line=key+"="+value;
                    var pattern=Entry(key);
                    next=pattern.IsMatch(next) ? pattern.Replace(next, m=>line) : next.TrimEnd()+"\r\n"+line+"\r\n";
                }
                selectedProvider=choice.SelectedIndex;
                save.Enabled=cancel.Enabled=choice.Enabled=edit.Enabled=false;
                form.ControlBox=false;
                foreach(var box in inputs.Values)box.ReadOnly=true;
                feedback.ForeColor=Color.SlateGray;
                feedback.Text=changed.Contains(6)?T("正在测试聊天和模拟工具，请稍候。","Testing chat and simulated tools…"):T("正在检查模型目录，尚未保存。首次安装 Cursor SDK 可能需要两分钟。","Checking models before saving. Initial Cursor setup may take two minutes.");
                Dictionary<int,string> result;
                try {
                    result=await System.Threading.Tasks.Task.Run(()=>CheckModels(app,changed,next));
                } catch(Exception) {
                    feedback.ForeColor=Color.Firebrick;
                    feedback.Text=T("未保存。请检查启动器运行环境。","Not saved. Check the launcher installation.");
                    return;
                } finally {
                    if(!form.IsDisposed){
                        save.Enabled=cancel.Enabled=choice.Enabled=edit.Enabled=true;
                        form.ControlBox=true;
                        foreach(var box in inputs.Values)box.ReadOnly=false;
                        cliBox.ReadOnly=detected;
                    }
                }
                if(form.IsDisposed)return;
                feedback.ForeColor=Color.Firebrick;
                string summary="";
                foreach(int i in changed){
                    if(!Char.IsDigit(result[i][0])){
                        choice.SelectedIndex=i;
                        feedback.Text=T("未保存 · ","Not saved · ")+names[i]+"  "+result[i];
                        return;
                    }
                    summary+=names[i]+"   "+result[i]+Environment.NewLine;
                }
                string temp=path+"."+Guid.NewGuid().ToString("N");
                try {
                    if (File.Exists(path) && File.ReadAllText(path)!=original) {
                        feedback.Text=T("配置已被其他程序更新，请重新打开设置。","Settings changed. Reopen this window."); return;
                    }
                    if(next!=original || !File.Exists(path)) {
                        File.WriteAllText(temp,next,new UTF8Encoding(false));
                        if (File.Exists(path)) File.Replace(temp,path,null); else File.Move(temp,path);
                    }
                } catch (IOException) {
                    feedback.Text=T("保存失败，请检查文件是否被占用。","Could not save. Check whether .env is busy.");
                    return;
                } finally { if (File.Exists(temp)) File.Delete(temp); }
                foreach(int i in changed)checks[i]=result[i];
                MessageBox.Show(form,summary.TrimEnd(),T("已保存 · 模型目录检查","Saved · Model discovery"),MessageBoxButtons.OK,MessageBoxIcon.Information);
                form.DialogResult=DialogResult.OK;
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
