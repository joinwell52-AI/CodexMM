using System;
using System.IO;
using System.Linq;
using System.Management;
using System.Windows.Forms;
using System.Globalization;
using System.Diagnostics;
using System.Threading;
using System.Collections.Generic;
using System.Runtime.InteropServices;

internal static class Cleanup {
    static string T(string zh,string en) {return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="zh"?zh:en;}
    static bool Same(string a,string b){return String.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
    static string At(string root,string name){return Path.Combine(root,name);}
    static bool Linked(string path){return (File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0;}
    static bool Ask(string text){
        return MessageBox.Show(text,"CodexMM",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,
            MessageBoxDefaultButton.Button2)==DialogResult.Yes;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern IntPtr CommandLineToArgvW(string command, out int count);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr ptr);
    static bool MatchesCommand(string command,string root,bool node){
        if(String.IsNullOrEmpty(command))return false;
        int n;
        var args=CommandLineToArgvW(command,out n);
        if(args==IntPtr.Zero)return false;
        try{
            string profile="--user-data-dir="+At(root,@".picker-profile\electron");
            for(int i=1;i<n;i++){
                string arg=Marshal.PtrToStringUni(Marshal.ReadIntPtr(args,i*IntPtr.Size));
                if(node)return Same(arg,At(root,"codex-windows.mjs")) || Same(arg,At(root,"desktop-live.mjs")) ||
                    Same(arg,At(root,@"runtime\node_modules\npm\bin\npm-cli.js"));
                if(Same(profile,arg))return true;
            }
            return false;
        }finally{LocalFree(args);}
    }
    internal static void Validate(string root){
        var dir=new DirectoryInfo(root);
        if(dir.Parent==null || root.StartsWith(@"\\") || !dir.Exists)
            throw new IOException(T("请选择本地 CodexMM 安装目录。","Select a local CodexMM installation directory."));
        for(var p=dir;p!=null;p=p.Parent)
            if(Linked(p.FullName))throw new IOException(T("跳过链接目录 ","Skipping linked directory ")+p.FullName);
        if(!File.Exists(At(root,"Start-CodexMM.exe")) &&
           !File.Exists(At(root,"codex-windows.mjs")) &&
           !(Directory.Exists(At(root,".picker-profile")) && !Linked(At(root,".picker-profile")) &&
             File.Exists(At(root,@".picker-profile\codex\models.json"))))
            throw new IOException(T("该目录没有可识别的 CodexMM 文件。","No CodexMM installation found in this directory."));
    }
    internal static List<Process> Running(string root){
        var found=new List<Process>();
        int session=Process.GetCurrentProcess().SessionId;
        using(var search=new ManagementObjectSearcher("SELECT ProcessId, ExecutablePath, CommandLine, CreationDate FROM Win32_Process WHERE SessionId="+session+
            " AND (Name='Start-CodexMM.exe' OR Name='node.exe' OR Name='ChatGPT.exe')"))
        using(var rows=search.Get()){
            foreach(ManagementObject row in rows){
                string exe=row["ExecutablePath"] as string;
                if(String.IsNullOrEmpty(exe))continue;
                bool own=Same(exe,At(root,"Start-CodexMM.exe")) ||
                    (Same(exe,At(root,@"runtime\node.exe")) && MatchesCommand(row["CommandLine"] as string,root,true));
                if(!own && !(Same(Path.GetFileName(exe),"ChatGPT.exe") && MatchesCommand(row["CommandLine"] as string,root,false)))continue;
                try{
                    var p=Process.GetProcessById(Convert.ToInt32(row["ProcessId"]));
                    var handle=p.Handle;
                    var created=ManagementDateTimeConverter.ToDateTime((string)row["CreationDate"]);
                    if(Math.Abs((p.StartTime-created).TotalMilliseconds)<1 && Same(p.MainModule.FileName,exe))found.Add(p);
                    else p.Dispose();
                }catch(ArgumentException){}catch(InvalidOperationException){}
            }
        }
        return found;
    }
    internal static bool Stop(string root,bool silent,Func<string,bool> confirm){
        var active=Running(root);
        if(active.Count==0)return true;
        if(silent)return false;
        if(!confirm(root+T("\n\n请先保存工作。现在关闭此目录的 CodexMM 窗口和后台网关？",
            "\n\nSave your work first. Close this installation's CodexMM windows and gateway?")))return false;
        foreach(var p in active)using(p){
            try{if(!p.HasExited && p.MainWindowHandle!=IntPtr.Zero)p.CloseMainWindow();}
            catch(InvalidOperationException){}
        }
        Thread.Sleep(3500);
        active=Running(root);
        if(active.Count==0)return true;
        var list=String.Join("\n",active.Where(p=>!p.HasExited).Select(p=>p.ProcessName+"  PID "+p.Id));
        if(!confirm(root+"\n\n"+list+T("\n\n仍在运行。强制结束这些进程可能丢失未保存的工作。是否继续？",
            "\n\nStill running. Force closing these processes may lose unsaved work. Continue?")))return false;
        foreach(var p in active.OrderBy(p=>p.HasExited?0:p.ProcessName=="ChatGPT"?0:1))using(p){
            try{if(!p.HasExited){p.Kill();p.WaitForExit(4000);}}catch(InvalidOperationException){}
        }
        if(Running(root).Count!=0)throw new IOException(T("仍有进程占用，清理已停止。","Processes still running. Cleanup stopped."));
        return true;
    }
    static void Remove(string path){
        if(!File.Exists(path)&&!Directory.Exists(path))return;
        if(Linked(path))throw new IOException(T("已跳过链接，请单独检查 ","Skipped link. Inspect ")+path);
        if(Directory.Exists(path)){
            foreach(var item in Directory.GetFileSystemEntries(path))Remove(item);
            Directory.Delete(path,false);
        }else{
            File.SetAttributes(path,File.GetAttributes(path)&~FileAttributes.ReadOnly);
            File.Delete(path);
        }
    }
    internal static void Clean(string root,bool purge,bool standalone){
        Validate(root);
        if(Running(root).Count!=0)throw new IOException(T("请关闭此目录中的 CodexMM 后重试。","Close this installation of CodexMM and retry."));
        foreach(var name in new[]{".npm-cache","node_modules","logs",".skip-welcome"})Remove(At(root,name));
        if(standalone){
            foreach(var name in new[]{"Start-CodexMM.exe","CodexMM-classic.ico","CodexMM-desktop-classic.ico"})Remove(At(root,name));
            var runtime=At(root,"runtime");
            if(Directory.Exists(runtime) && !Linked(runtime)){
                foreach(var name in new[]{"node.exe","LICENSE",@"node_modules"})Remove(At(runtime,name));
                if(!Directory.EnumerateFileSystemEntries(runtime).Any())Directory.Delete(runtime,false);
            }
        }
        if(purge){
            Remove(At(root,".picker-profile"));
            Remove(At(root,".env"));
        }
        if(standalone && !Directory.EnumerateFileSystemEntries(root).Any())Directory.Delete(root,false);
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        bool silent=args.Contains("--silent");
        try{
            bool standalone=args.Length==0;
            string root=AppDomain.CurrentDomain.BaseDirectory;
            if(standalone){
                using(var dialog=new FolderBrowserDialog()){
                    dialog.Description=T("选择卸载后残留的 CodexMM 安装目录","Select the CodexMM directory left after uninstall");
                    dialog.ShowNewFolderButton=false;
                    if(Directory.Exists(@"D:\CodexMM Launcher"))dialog.SelectedPath=@"D:\CodexMM Launcher";
                    if(dialog.ShowDialog()!=DialogResult.OK)return 0;
                    root=dialog.SelectedPath;
                }
            }
            root=new DirectoryInfo(root).FullName.TrimEnd('\\');
            if(root.Length<=3)throw new IOException("Invalid directory");
            Validate(root);
            if(!standalone && args[0]=="--prepare")return Stop(root,silent,Ask)?0:2;
            if(!standalone && args[0]!="--data")return 2;
            if(standalone){
                if(Directory.GetFiles(root,"unins*.exe").Length!=0)
                    throw new IOException(T("请先从 Windows 已安装的应用中卸载 CodexMM。","First uninstall CodexMM from Windows Installed apps."));
                if(!Stop(root,false,Ask))return 2;
                if(!Ask(root+T("\n\n清理此目录中的 CodexMM 程序残留、日志、依赖和缓存？下一步单独选择是否删除个人数据。",
                    "\n\nRemove leftover CodexMM binaries, logs, dependencies and caches? Personal data is a separate choice.")))return 2;
            }
            bool purge=!silent && Ask(root+T("\n\n是否同时永久删除 .env 密钥、独立配置、登录状态和全部 CodexMM 聊天记录？\n\n选「否」保留这些数据。删除后无法撤销。",
                "\n\nPermanently erase .env keys, profile, sign-ins and all CodexMM chats? Choose No to keep them. This cannot be undone."));
            Clean(root,purge,standalone);
            if(standalone)MessageBox.Show((purge?T("已清理程序和个人数据。","App and personal data removed."):T("已清理程序残留，保留配置和聊天。","App remnants removed. Settings and chats kept."))+
                (Directory.Exists(root)?Environment.NewLine+root:""),"CodexMM");
            return 0;
        }catch(Exception e){
            if(!silent)MessageBox.Show(e.Message,"CodexMM",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}
