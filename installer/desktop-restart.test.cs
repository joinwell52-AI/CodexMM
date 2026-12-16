using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Forms;

class DesktopRestartTest {
    class FixtureForm : Form {
        internal bool Veto;
        protected override void WndProc(ref Message message) {
            if(Veto && (message.Msg==0x11 || message.Msg==0x10)) { message.Result=IntPtr.Zero; return; }
            base.WndProc(ref message);
        }
    }
    static void Check(bool condition,string step) {
        if(!condition)throw new Exception(step);
        Console.WriteLine("PASS "+step);
    }
    [STAThread]
    static void Main(string[] args) {
        try { Run(args); }
        catch(Exception e) { Console.Error.WriteLine(e.GetType().FullName+": "+e.Message); Environment.ExitCode=1; }
    }
    static void Run(string[] args) {
        if(args.Length==2 && args[0]=="--stop-app") { DesktopRestart.Stop(args[1]); return; }
        if(args.Contains("--fixture")) {
            if(args.Contains("--gateway")) {
                int pid=Int32.Parse(args[Array.IndexOf(args,"--parent")+1]);
                try { using(var parent=Process.GetProcessById(pid))parent.WaitForExit(); }
                catch(ArgumentException) {}
                return;
            }
            var form=new FixtureForm {Text="CodexMM restart test fixture",ShowInTaskbar=true,Veto=args.Contains("--veto")};
            Application.Run(form);
            return;
        }
        string app=Path.Combine(Path.GetTempPath(),"CodexMM restart test "+Guid.NewGuid());
        Directory.CreateDirectory(Path.Combine(app,"runtime"));
        string exe=Path.Combine(app,"ChatGPT.exe"),node=Path.Combine(app,@"runtime\node.exe");
        File.Copy(typeof(DesktopRestartTest).Assembly.Location,exe);
        File.Copy(exe,node);
        string profile=Path.Combine(app,@".picker-profile\electron");
        Check(DesktopRestart.Matches("app.exe \"--user-data-dir="+profile+"\"",app,false),"quoted exact profile");
        Check(DesktopRestart.Matches("app.exe --user-data-dir \""+profile+"\"",app,false),"separate profile argument");
        Check(!DesktopRestart.Matches("app.exe \"--user-data-dir="+profile+"-other\"",app,false),"profile prefix collision excluded");
        Check(!DesktopRestart.Matches("app.exe \"--user-data-dir="+profile+"\" --type=renderer",app,false),"renderer excluded");
        Check(!DesktopRestart.Matches("app.exe \"--user-data-dir="+profile+"\" --user-data-dir=C:\\other",app,false),"conflicting profile excluded");
        var children=new List<Process>();
        Func<string,string,Process> launch=(file,flags)=>{
            var p=Process.Start(new ProcessStartInfo(file,flags){UseShellExecute=false,CreateNoWindow=true});
            children.Add(p);return p;
        };
        try {
            var other=launch(exe,"--fixture \"--user-data-dir="+profile+"-other\"");
            var own=launch(exe,"--fixture \"--user-data-dir="+profile+"\"");
            var gateway=launch(node,"\""+Path.Combine(app,"desktop-live.mjs")+"\" --workspace-profile --fixture --gateway --parent "+own.Id);
            Thread.Sleep(800);
            var found=DesktopRestart.Find(app,false);
            try { Check(found.Count==1 && found[0].Id==own.Id,"only exact profile main process selected"); }
            finally { foreach(var p in found)p.Dispose(); }
            DesktopRestart.Stop(app);
            Check(own.HasExited && gateway.HasExited && !other.HasExited,"normal shutdown waits for gateway and preserves other profile");
            DesktopRestart.Stop(app);
            Check(!other.HasExited,"no instance is a safe no-op");
            var veto=launch(exe,"--fixture --veto \"--user-data-dir="+profile+"\"");
            Thread.Sleep(800);
            bool refused=false;
            try { DesktopRestart.Stop(app); } catch(IOException) { refused=true; }
            Check(refused && !veto.HasExited && !other.HasExited,"veto prevents restart without force closing either profile");
        } finally {
            foreach(var p in children)using(p)if(!p.HasExited){p.Kill();p.WaitForExit();}
            Directory.Delete(app,true);
        }
    }
}
