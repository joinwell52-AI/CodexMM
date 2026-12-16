using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Restart only the Electron main process for this installation's exact profile.
// Restart Manager requests normal session shutdown; never force an app to exit.
internal static class DesktopRestart {
    [StructLayout(LayoutKind.Sequential)]
    struct UniqueProcess {
        public int pid;
        public System.Runtime.InteropServices.ComTypes.FILETIME started;
    }
    [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)]
    static extern int RmStartSession(out uint session, int flags, StringBuilder key);
    [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)]
    static extern int RmRegisterResources(uint session, uint files, string[] names,
        uint applications, UniqueProcess[] processes, uint services, string[] serviceNames);
    [DllImport("rstrtmgr.dll")]
    static extern int RmShutdown(uint session, uint flags, IntPtr callback);
    [DllImport("rstrtmgr.dll")]
    static extern int RmEndSession(uint session);
    [DllImport("shell32.dll", CharSet=CharSet.Unicode)]
    static extern IntPtr CommandLineToArgvW(string command, out int count);
    [DllImport("kernel32.dll")]
    static extern IntPtr LocalFree(IntPtr pointer);

    static bool Same(string a, string b) {
        if(String.IsNullOrWhiteSpace(a) || String.IsNullOrWhiteSpace(b))return false;
        try { return String.Equals(Path.GetFullPath(a).TrimEnd('\\'),
            Path.GetFullPath(b).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase); }
        catch(ArgumentException) { return false; }
    }
    internal static bool Matches(string command, string app, bool gateway) {
        if(String.IsNullOrEmpty(command))return false;
        int count;
        IntPtr argv=CommandLineToArgvW(command,out count);
        if(argv==IntPtr.Zero)return false;
        try {
            var args=new List<string>();
            for(int i=1;i<count;i++)args.Add(Marshal.PtrToStringUni(Marshal.ReadIntPtr(argv,i*IntPtr.Size)));
            if(gateway)return args.Count>0 && Same(args[0],Path.Combine(app,"desktop-live.mjs")) &&
                args.Contains("--workspace-profile") && !args.Contains("--attach");
            string profile=Path.Combine(app,@".picker-profile\electron");
            bool match=false;
            for(int i=0;i<args.Count;i++) {
                string arg=args[i];
                if(arg.StartsWith("--type=",StringComparison.OrdinalIgnoreCase))return false;
                if(arg.StartsWith("--user-data-dir=",StringComparison.OrdinalIgnoreCase)) {
                    if(match || !Same(arg.Substring(16),profile))return false;
                    match=true;
                } else if(arg=="--user-data-dir") {
                    if(match || ++i>=args.Count || !Same(args[i],profile))return false;
                    match=true;
                }
            }
            return match;
        } finally { LocalFree(argv); }
    }
    internal static List<Process> Find(string app, bool gateway) {
        var found=new List<Process>();
        try {
            using(var search=new ManagementObjectSearcher("SELECT ProcessId,ExecutablePath,CommandLine,CreationDate FROM Win32_Process WHERE SessionId="+
                Process.GetCurrentProcess().SessionId+" AND Name='"+(gateway?"node.exe":"ChatGPT.exe")+"'"))
            using(var rows=search.Get())foreach(ManagementObject row in rows)using(row) {
                string exe=row["ExecutablePath"] as string;
                if(String.IsNullOrEmpty(exe) || (gateway && !Same(exe,Path.Combine(app,@"runtime\node.exe"))) ||
                    !Matches(row["CommandLine"] as string,app,gateway))continue;
                Process p=null;
                try {
                    p=Process.GetProcessById(Convert.ToInt32(row["ProcessId"]));
                    var handle=p.Handle; // Hold the process identity, including across PID reuse.
                    var created=ManagementDateTimeConverter.ToDateTime((string)row["CreationDate"]);
                    if(Math.Abs((p.StartTime-created).TotalMilliseconds)<1 && Same(p.MainModule.FileName,exe)) {
                        found.Add(p); p=null;
                    }
                } catch(ArgumentException) {} catch(InvalidOperationException) {}
                finally { if(p!=null)p.Dispose(); }
            }
            return found;
        } catch { foreach(var p in found)p.Dispose(); throw; }
    }
    static void Wait(List<Process> processes, int milliseconds) {
        var clock=Stopwatch.StartNew();
        foreach(var p in processes) {
            int remaining=Math.Max(0,milliseconds-(int)clock.ElapsedMilliseconds);
            if(!p.WaitForExit(remaining))throw new IOException("CodexMM did not finish exiting. No processes were force-closed; Chinese loading was stopped.");
        }
    }
    internal static void Stop(string app) {
        var desktops=Find(app,false);
        var gateways=new List<Process>();
        try {
            gateways=Find(app,true);
            if(desktops.Count>0) {
                var registered=new UniqueProcess[desktops.Count];
                for(int i=0;i<desktops.Count;i++) {
                    long started=desktops[i].StartTime.ToFileTime();
                    registered[i]=new UniqueProcess {pid=desktops[i].Id,started=new System.Runtime.InteropServices.ComTypes.FILETIME {
                        dwLowDateTime=unchecked((int)started),dwHighDateTime=(int)(started>>32)}};
                }
                uint session;
                int result=RmStartSession(out session,0,new StringBuilder(33));
                if(result!=0)throw new System.ComponentModel.Win32Exception(result);
                try {
                    result=RmRegisterResources(session,0,null,(uint)registered.Length,registered,0,null);
                    if(result==0)result=RmShutdown(session,0,IntPtr.Zero);
                    if(result!=0)throw new IOException("CodexMM could not exit normally ("+result+"). Save any pending work and try Load Chinese again. No processes were force-closed.");
                } finally { RmEndSession(session); }
            }
            Wait(desktops,10000);
            Wait(gateways,15000);
            foreach(bool gateway in new[]{false,true}) {
                var remaining=Find(app,gateway);
                try { if(remaining.Count>0)throw new IOException("Another CodexMM instance is still running for this profile. Chinese loading was stopped."); }
                finally { foreach(var p in remaining)p.Dispose(); }
            }
        } finally {
            foreach(var p in desktops)p.Dispose();
            foreach(var p in gateways)p.Dispose();
        }
    }
}
