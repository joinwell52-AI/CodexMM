using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;

class CleanupTest {
    static void Check(bool ok,string step) {
        if(!ok)throw new Exception(step);
        Console.WriteLine("PASS "+step);
    }
    static Process Launch(string file,string args) {
        return Process.Start(new ProcessStartInfo(file,args){CreateNoWindow=true,UseShellExecute=false});
    }
    static void Main(string[] args) {
        if(args.Length!=1 || args[0]!="--test"){Thread.Sleep(60000);return;}
        string root=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"CodexMM test "+Guid.NewGuid())).FullName;
        string runtime=Directory.CreateDirectory(Path.Combine(root,"runtime")).FullName;
        string node=Path.Combine(runtime,"node.exe"),launcher=Path.Combine(root,"Start-CodexMM.exe");
        string other=Path.Combine(root,"ChatGPT.exe"),key=Path.Combine(root,".env");
        foreach(string p in new[]{node,launcher,other})File.Copy(typeof(CleanupTest).Assembly.Location,p);
        foreach(string name in new[]{"logs",".npm-cache","node_modules",".picker-profile"}){
            string dir=Directory.CreateDirectory(Path.Combine(root,name)).FullName;
            File.WriteAllText(Path.Combine(dir,"fixture"),"test");
        }
        File.WriteAllText(key,"fixture");
        var processes=new System.Collections.Generic.List<Process>();
        try{
            processes.Add(Launch(launcher,""));
            processes.Add(Launch(node,"\""+Path.Combine(root,"desktop-live.mjs")+"\""));
            processes.Add(Launch(other,"\"--user-data-dir="+Path.Combine(root,@".picker-profile\electron")+"\""));
            processes.Add(Launch(other,"\"--user-data-dir="+Path.Combine(root,@".picker-profile\electron-other")+"\""));
            processes.Add(Launch(node,"\""+Path.Combine(root,"other.mjs")+"\""));
            Thread.Sleep(500);
            var ids=Cleanup.Running(root).Select(p=>p.Id).OrderBy(id=>id);
            Check(ids.SequenceEqual(processes.Take(3).Select(p=>p.Id).OrderBy(id=>id)),"only this launcher, gateway and exact profile");
            Check(!Cleanup.Stop(root,true,s=>true) && !Cleanup.Stop(root,false,s=>false),"silent and cancelled requests do not force close");
            Check(processes.All(p=>!p.HasExited),"all processes alive after cancellation");
            Check(Cleanup.Stop(root,false,s=>true),"confirmed shutdown without reboot");
            Check(processes.Skip(3).All(p=>!p.HasExited),"unrelated processes are still running");
        }finally{
            foreach(var p in processes)using(p){if(!p.HasExited){p.Kill();p.WaitForExit();}}
        }
        Cleanup.Clean(root,false,false);
        Check(File.Exists(key)&&File.Exists(Path.Combine(root,@".picker-profile\fixture"))&&!Directory.Exists(Path.Combine(root,".npm-cache")),"preserve credentials and chats, clear caches");
        Cleanup.Clean(root,true,true);
        Check(!File.Exists(key)&&!Directory.Exists(Path.Combine(root,".picker-profile"))&&!File.Exists(launcher)&&!File.Exists(node)&&File.Exists(other),"purge owned files only");
        File.Delete(other);
        Directory.Delete(root,false);
    }
}
