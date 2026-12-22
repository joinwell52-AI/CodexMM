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

[assembly: System.Reflection.AssemblyFileVersion("0.3.12.0")]
internal static class Cleanup {
    const string Pending=".codexmm-cleanup-pending";
    static string T(string zh,string en) {return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="zh"?zh:en;}
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]
    static extern uint GetLongPathName(string path,System.Text.StringBuilder output,uint size);
    static string ExpandShortPath(string path){
        if(String.IsNullOrEmpty(path) || path.IndexOf('~')<0 || path.Length<3 ||
           path[1]!=':' || path[2]!='\\')return path;
        var buffer=new System.Text.StringBuilder(32768);
        uint size=GetLongPathName(path,buffer,(uint)buffer.Capacity);
        return size>0 && size<buffer.Capacity?buffer.ToString():path;
    }
    static bool Same(string a,string b){return String.Equals(ExpandShortPath(a),ExpandShortPath(b),StringComparison.OrdinalIgnoreCase);}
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
            const string prefix="--user-data-dir=";
            string profile=At(root,@".picker-profile\electron");
            for(int i=1;i<n;i++){
                string arg=Marshal.PtrToStringUni(Marshal.ReadIntPtr(args,i*IntPtr.Size));
                if(node)return Same(arg,At(root,"codex-windows.mjs")) || Same(arg,At(root,"desktop-live.mjs")) ||
                    Same(arg,At(root,@"runtime\node_modules\npm\bin\npm-cli.js"));
                if(arg.StartsWith(prefix,StringComparison.OrdinalIgnoreCase) && Same(profile,arg.Substring(prefix.Length)))return true;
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
        bool residual=(Same(dir.Name,"CodexMM Launcher") || Same(dir.Name,"Codex MultiModel")) &&
            File.Exists(At(root,".env")) && Directory.Exists(At(root,".picker-profile")) &&
            !Linked(At(root,".picker-profile"));
        if(!residual && !File.Exists(At(root,Pending)) && !File.Exists(At(root,"Start-CodexMM.exe")) &&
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
    // Use extended Win32 paths even on .NET Framework with legacy MAX_PATH enabled.
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Entry {
        public uint attributes;
        public System.Runtime.InteropServices.ComTypes.FILETIME creation,access,write;
        public uint high,low,reserved0,reserved1;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string name;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=14)] public string shortName;
    }
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr FindFirstFile(string path,out Entry entry);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool FindNextFile(IntPtr h,out Entry entry);
    [DllImport("kernel32.dll")] static extern bool FindClose(IntPtr h);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern int GetFileAttributes(string path);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool SetFileAttributes(string path,int attrs);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool DeleteFile(string path);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool RemoveDirectory(string path);
    static void Fail(string path,int code){
        if(code!=2 && code!=3)throw new IOException(path+"\n"+new System.ComponentModel.Win32Exception(code).Message);
    }
    static List<string> Children(string path){
        Entry entry;
        var names=new List<string>();
        var h=FindFirstFile(path+@"\*",out entry);
        if(h==new IntPtr(-1)){Fail(path,Marshal.GetLastWin32Error());return names;}
        try{
            do{
                if(entry.name!="." && entry.name!="..")names.Add(entry.name);
            }while(FindNextFile(h,out entry));
            int code=Marshal.GetLastWin32Error();
            if(code!=18)Fail(path,code);
        }finally{FindClose(h);}
        return names;
    }
    static void Remove(string path,bool tree,List<string> errors){
        try{
            int attrs=GetFileAttributes(path);
            if(attrs==-1){Fail(path,Marshal.GetLastWin32Error());return;}
            bool dir=(attrs & (int)FileAttributes.Directory)!=0;
            bool link=(attrs & (int)FileAttributes.ReparsePoint)!=0;
            if(dir && !link){
                if(!tree)throw new IOException(T("意外的目录 ","Unexpected directory ")+path);
                int before=errors.Count;
                foreach(string name in Children(path))Remove(path+@"\"+name,true,errors);
                if(errors.Count!=before)return;
            }
            // Unlink junctions without traversing them or changing their targets.
            if(!link && (attrs&1)!=0 && !SetFileAttributes(path,attrs&~1))Fail(path,Marshal.GetLastWin32Error());
            if(!(dir?RemoveDirectory(path):DeleteFile(path)))Fail(path,Marshal.GetLastWin32Error());
        }catch(IOException ex){errors.Add(ex.Message);}
    }
    internal static void Clean(string root,bool purge,bool standalone){
        Validate(root);
        root=new DirectoryInfo(root).FullName.TrimEnd('\\');
        if(Running(root).Count!=0)throw new IOException(T("请关闭此目录中的 CodexMM 后重试。","Close this installation of CodexMM and retry."));
        var trees=new List<string>{".npm-cache","node_modules","logs"};
        var files=new List<string>{".skip-welcome"};
        if(purge){
            files.Insert(0,".env");
            trees.Insert(0,".picker-profile");
        }
        if(standalone)files.AddRange(new[]{"Start-CodexMM.exe","CodexMM-classic.ico","CodexMM-desktop-classic.ico"});
        string pending=At(root,Pending);
        if(purge && !File.Exists(pending))using(File.Open(pending,FileMode.CreateNew,FileAccess.Write)){}
        string prefix=@"\\?\"+root+@"\";
        for(int attempt=0;;attempt++){
            var errors=new List<string>();
            foreach(string name in files)Remove(prefix+name,false,errors);
            foreach(string name in trees)Remove(prefix+name,true,errors);
            var runtime=At(root,"runtime");
            if(standalone && Directory.Exists(runtime) && !Linked(runtime)){
                foreach(string name in new[]{"node.exe","LICENSE","node_modules"})
                    Remove(prefix+@"runtime\"+name,name=="node_modules",errors);
                if(!Directory.EnumerateFileSystemEntries(runtime).Any())Directory.Delete(runtime,false);
            }
            foreach(string name in files.Concat(trees)){
                if(GetFileAttributes(prefix+name)!=-1)errors.Add(At(root,name));
                else Fail(At(root,name),Marshal.GetLastWin32Error());
            }
            if(errors.Count==0)break;
            if(attempt>=2)throw new IOException(T("未能删除以下项目，请解除占用或检查权限后重试。","Could not delete these items. Check permissions and close files before retrying.")+
                "\n"+String.Join("\n",errors.Distinct().Take(5)));
            Thread.Sleep(350);
        }
        if(purge)File.Delete(pending);
        if(standalone && !Directory.EnumerateFileSystemEntries(root).Any())Directory.Delete(root,false);
    }
    internal static bool PrepareUpgrade(string root,bool silent,Func<string,bool> confirm){
        Validate(root);
        if(!Stop(root,silent,confirm))return false;
        // Probe without truncating. A lock held by another session must not
        // allow Setup to start replacing files after only a partial shutdown.
        foreach(var name in new[]{"Start-CodexMM.exe",@"runtime\node.exe","CodexMM-Cleanup.exe"}){
            var path=At(root,name);
            if(!File.Exists(path))continue;
            if(Linked(path))throw new IOException(path);
            using(File.Open(path,FileMode.Open,FileAccess.Write,FileShare.ReadWrite|FileShare.Delete)){}
        }
        return true;
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        bool silent=args.Contains("--silent");
        try{
            bool standalone=args.Length==0;
            if(!standalone && args[0]=="--upgrade"){
                if(args.Length<2 || args.Length>3 || (args.Length==3 && args[2]!="--silent") ||
                   !Path.IsPathRooted(args[1]))return 2;
                return PrepareUpgrade(new DirectoryInfo(args[1]).FullName,silent,Ask)?0:2;
            }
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
            for(;;){
                try{Clean(root,purge,standalone);break;}
                catch(IOException e){
                    if(silent || MessageBox.Show(e.Message,"CodexMM",MessageBoxButtons.RetryCancel,
                        MessageBoxIcon.Warning)!=DialogResult.Retry)return 1;
                }
            }
            if(standalone)MessageBox.Show((purge?T("已清理程序和个人数据。","App and personal data removed."):T("已清理程序残留，保留配置和聊天。","App remnants removed. Settings and chats kept."))+
                (Directory.Exists(root)?Environment.NewLine+root:""),"CodexMM");
            return 0;
        }catch(Exception e){
            if(!silent)MessageBox.Show(e.Message,"CodexMM",MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}
