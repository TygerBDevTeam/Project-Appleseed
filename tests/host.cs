// Exercises the packaged application, including Windows OCR and the HTTP parser,
// in memory. No browser, network requests, screenshots or real saves required.
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Collections.Generic;

static class HostChecks
{
    const string Address = "127.0.0.1:32000";
    const BindingFlags Private = BindingFlags.NonPublic | BindingFlags.Static;
    static Type app;
    static int passed;
    static void Check(bool ok,string name)
    {
        if (!ok) throw new Exception("FAILED: " + name);
        Console.WriteLine("ok  " + name);
        passed++;
    }
    static byte[] Send(string method, string path, byte[] body=null, int expected=200,
                       string host=Address, string more="", string prefix="/valid-session/")
    {
        body=body ?? new byte[0];
        var header=Encoding.ASCII.GetBytes(method+" "+prefix+path+" HTTP/1.1\r\nHost: "+host+
                   "\r\nContent-Length: "+body.Length+"\r\n"+more+"\r\n");
        using (var ms=new MemoryStream())
        {
            ms.Write(header,0,header.Length);
            ms.Write(body,0,body.Length);
            ms.Position=0;
            try
            {
                var result=(byte[])app.GetMethod("Route",Private).Invoke(null,new object[]{ms,"application/json"});
                if (expected!=200) throw new Exception("Expected rejection for "+path);
                return result;
            }
            catch (TargetInvocationException ex)
            {
                var e=ex.InnerException;
                var status=e.GetType().GetField("Status");
                if (status==null || expected!=(int)status.GetValue(e)) throw;
                return null;
            }
        }
    }
    static void Set(string name,object value) { app.GetField(name,Private).SetValue(null,value); }
    static byte[] Sample()
    {
        using (var image=new Bitmap(1024,280))
        using (var g=Graphics.FromImage(image))
        using (var font=new Font("Segoe UI",32,FontStyle.Bold))
        using (var stream=new MemoryStream())
        {
            g.Clear(Color.FromArgb(36,46,51));
            g.DrawString("Sunder",font,Brushes.White,52,80);
            g.DrawString("Barrage",font,Brushes.White,372,80);
            g.DrawString("Boost Away",font,Brushes.White,670,80);
            image.Save(stream,ImageFormat.Png);
            return stream.ToArray();
        }
    }
    public static int Main(string[] args)
    {
        Directory.CreateDirectory("scratch");
        string state=Path.GetFullPath(@"scratch\host-test-"+Guid.NewGuid().ToString("N")+".json");
        try
        {
            app=Assembly.LoadFrom(Path.GetFullPath(args[0])).GetType("ProjectAppleseed.Host");
            Set("testing",true);
            Set("host",Address);
            Set("prefix","/valid-session/");
            Set("statePath",state);
            Check(Encoding.UTF8.GetString(Send("GET","ping")).Contains("true"),"probe");
            Check(Send("GET","state",expected:403,host:"elsewhere")==null,"host check");
            Check(Send("GET","state",expected:403,more:"Origin: https://example.org\r\n")==null,"origin check");
            Check(Send("GET","state",expected:403,more:"Sec-Fetch-Site: cross-site\r\n")==null,"cross-site check");
            Check(Send("GET","state",expected:404,prefix:"/invalid/")==null,"session check");
            Check(Send("GET","../Host.cs",expected:404)==null,"static allowlist");
            Check(Send("POST","state",expected:400,more:"Content-Length: 123\r\n")==null,"repeated length");
            Check(Send("POST","state",expected:400,more:"Transfer-Encoding: chunked\r\n")==null,"no chunked bodies");
            foreach (var item in new[]{"index.html","style.css","app.js","vision.js","engine.js","pack.json","seed.ico"})
            {
                var disk=Path.Combine(item=="pack.json" ? "data" : "app",item);
                if (item=="seed.ico" && !File.Exists(disk)) continue;
                Check(Send("GET",item=="index.html" ? "" : item).SequenceEqual(File.ReadAllBytes(disk)), "embedded "+item);
            }
            Check(Encoding.UTF8.GetString(Send("GET","state"))=="{}","empty test state");
            byte[] first=Encoding.UTF8.GetBytes("{\"name\":\"Ω–★\"}");
            var larger=Encoding.UTF8.GetBytes("{\"cards\":\""+new String('A',200000)+"\"}");
            Send("POST","state",first);
            Check(Send("GET","state").SequenceEqual(first),"UTF-8 saved state");
            Send("POST","state",larger,more:"Origin: http://"+Address+"\r\nSec-Fetch-Site: same-origin\r\n");
            Check(Send("GET","state").SequenceEqual(larger),"large save");
            Check(File.ReadAllBytes(state+".bak").SequenceEqual(first),"atomic previous-state backup");
            Check(Send("POST","state",Encoding.UTF8.GetBytes("[]"),400)==null,"non-object state rejected");
            Check(Send("POST","state",new byte[8*1024*1024+1],413)==null,"oversized state rejected");
            Check(Send("GET","state").SequenceEqual(larger),"failed writes preserved original");
            Check(Send("POST","ocr",new byte[100],400)==null,"PNG signature check");
            var sample=Sample();
            var words=Encoding.UTF8.GetString(Send("POST","ocr",sample));
            Check(new[]{"Sunder","Barrage","Boost","Away"}.All(s=>words.Contains(s)), "Windows OCR on generated card titles");
            Check(new[]{"text","x","y","w","h","line"}.All(k=>words.Contains("\""+k+"\":")),"word geometry");
            sample[16]=0x7f;
            Check(Send("POST","ocr",sample,413)==null,"overlarge PNG dimensions rejected before decoding");
            Check(Send("POST","explain",Encoding.UTF8.GetBytes("{}"),400)==null,"empty model request rejected locally");
            var remote=app.GetMethod("IsRemote",Private);
            Check((bool)remote.Invoke(null,new object[]{new Dictionary<string,object>{{"remote_host","https://example.org"}}}),"remote model metadata rejected");
            Check((bool)remote.Invoke(null,new object[]{new Dictionary<string,object>{{"remote_model","alias"}}}),"cloud aliases rejected");
            var beta=app.GetMethod("FindBeta",Private);
            var fixture="<article>Beta Patch Notes - v0.9.3</article><div>Beta Hotfix Patch Notes &ndash; v0.115.1</div>"+
                "<span>Beta Patch Notes</span> - v0.115.0<div>Major Update - v0.116.0</div>";
            Check((string)beta.Invoke(null,new object[]{fixture})=="0.115.1","most recent beta by semantic version");
            Check(beta.Invoke(null,new object[]{"New stable release v0.120.0"})==null,"ignore unrelated releases");
            Check(Send("GET","stop",expected:404)==null,"stop requires POST");
            Set("testing",false);
            Check(Send("POST","stop",expected:404)==null,"stop disabled in normal sessions");
            Console.WriteLine("Passed "+passed+" checks.");
            return 0;
        }
        catch (Exception e) { Console.Error.WriteLine(e.ToString()); return 1; }
        finally
        {
            File.Delete(state);
            File.Delete(state+".bak");
        }
    }
}
