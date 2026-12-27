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
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Web.Script.Serialization;

static class HostChecks
{
    const string Address = "127.0.0.1:32000";
    const BindingFlags Private = BindingFlags.NonPublic | BindingFlags.Static;
    static Type app;
    static int passed;
    static string responseTag;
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
                var call=new object[]{ms,"application/json",null};
                var result=(byte[])app.GetMethod("Route",Private).Invoke(null,call);
                responseTag=call[2] as string;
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
    const string Full="qwen3-vl:8b", Small="qwen3-vl:4b";
    static int generationRequests, pullRequests;
    static byte[] sent;
    static bool malformed;
    static string modelPulled;
    static readonly ManualResetEvent ContinuePull=new ManualResetEvent(false);
    static byte[] Bytes(object value)
    {
        return Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(value));
    }
    static string Status() { return Encoding.UTF8.GetString(Send("GET","pull-status")); }

    // Test-only protocol double. It never opens a socket or downloads a model.
    static byte[] FakeLocal(string url,byte[] body,int timeout,int limit,Action<Stream> consume)
    {
        const string local="http://127.0.0.1:11434/api/";
        if (url==local+"tags") return Bytes(new {models=new object[]{
            new {name=Small},new {name=Full},new {name="text:3b"},new {name="other:cloud"},
            new {name="remote",remote_host="https://example.org"},new {name="alias"}
        }});
        var request=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(body));
        string model=request["model"] as string;
        if (url==local+"show") return Bytes(new {
            remote_model=model=="alias"?"hidden-cloud-id":"",
            capabilities=model=="text:3b"?new[]{"completion"}:new[]{"vision","completion"}
        });
        if (url==local+"generate")
        {
            generationRequests++;
            sent=body;
            if (timeout!=(request.ContainsKey("images")?180000:90000)) throw new Exception("Invalid timeout.");
            if (!request.ContainsKey("images")) return Bytes(new {response="Test answer"});
            return Bytes(new {response=malformed ? "[1]" : "{\"hp\":73}"});
        }
        if (url==local+"pull")
        {
            pullRequests++;
            modelPulled=model;
            var stream=model==Full ?
                "{\"status\":\"pulling manifest\"}\n{\"status\":\"pulling 8abc\",\"digest\":\"sha256:8abc\",\"total\":8000000000,\"completed\":4000000000}\n"+
                "{\"status\":\"verifying sha256 digest\"}\n{\"status\":\"writing manifest\"}\n{\"status\":\"success\"}" :
                "{\"error\":\"download failed\"}\n";
            ContinuePull.WaitOne(2500);
            using (var data=new MemoryStream(Encoding.UTF8.GetBytes(stream))) consume(data);
            return null;
        }
        throw new Exception("Unexpected external URL.");
    }
    static bool WaitPull(string state)
    {
        return SpinWait.SpinUntil(()=>Status().Contains("\"state\":\""+state+"\""),4000);
    }
    static void TestVision()
    {
        Set("OnDevice",new Func<string,byte[],int,int,Action<Stream>,byte[]>(FakeLocal));
        Check(Send("GET","start-local",expected:404)==null,"launch requires explicit POST");
        Check(Send("POST","start-local",Bytes(new {command="anything"}),400)==null,"cannot supply launch arguments");
        var ready=Encoding.UTF8.GetString(Send("POST","start-local",Bytes(new {})));
        Check(ready.Contains("\"ok\":true") && ready.Contains("\"owned\":false"),"existing server reused without claiming ownership");
        var list=Encoding.UTF8.GetString(Send("GET","vision-models"));
        Check(list.Contains(Full) && list.Contains(Small) && !list.Contains("alias") &&
              !list.Contains("cloud") && !list.Contains("text:3b") && !list.Contains("remote"),"only installed local vision models offered");
        string jpeg;
        using (var img=new Bitmap(64,64))
        using (var stream=new MemoryStream())
        {
            img.Save(stream,ImageFormat.Jpeg);
            jpeg=Convert.ToBase64String(stream.ToArray());
        }
        var schema=new {type="object",properties=new {hp=new {type="integer"}}};
        Func<string,string[],byte[]> request=(model,images)=>Bytes(new {model=model,images=images,prompt="Read HP",schema=schema});
        foreach (var model in new[]{"alias","remote","other:cloud","text:3b","unknown"})
            Check(Send("POST","vision",request(model,new[]{jpeg}),400)==null,"reject "+model);
        Check(Send("POST","vision",request(Full,new[]{"not-a-jpeg"}),400)==null,"reject malformed JPEG");
        Check(Send("POST","vision",request(Full,Enumerable.Repeat(jpeg,7).ToArray()),400)==null,"six-image limit");
        Check(Send("POST","vision",new byte[12*1024*1024+1],413)==null,"vision body limit");
        Check(generationRequests==0,"no inference during discovery, start or local verification");
        var result=Encoding.UTF8.GetString(Send("POST","vision",request(Full,new[]{jpeg,jpeg})));
        var payload=Encoding.UTF8.GetString(sent);
        Check(result=="{\"result\":{\"hp\":73}}" && payload.Contains("\"format\":") && payload.Contains("\"images\":[") &&
            payload.Contains("\"think\":false") && payload.Contains("\"temperature\":0") && payload.Contains(jpeg),"structured local image inference");
        Check(payload.Contains("\"keep_alive\":0"),"unload the image model after every response");
        var advice=Encoding.UTF8.GetString(Send("POST","explain",Bytes(new {model=Full,prompt="What should I do?"})));
        Check(advice.Contains("Test answer") && Encoding.UTF8.GetString(sent).Contains("\"keep_alive\":0"),"unload the text model after every response");
        malformed=true;
        Check(Send("POST","vision",request(Small,new[]{jpeg}),502)==null,"invalid structured model output rejected");
        Check(Status().Contains("idle") && pullRequests==0,"no background downloads");
        Check(Send("GET","pull-vision",expected:404)==null,"model installation requires POST");
        Check(Send("POST","pull-vision",Bytes(new {model="other:3b"}),400)==null,"reject unsupported downloads");
        Check(Send("POST","pull-vision",Bytes(new {model=Full,url="https://example.org"}),400)==null,"no download URL overrides");
        Send("POST","pull-vision",Bytes(new {model=Full}));
        Check(Status().Contains("pulling") && Status().Contains(Full),"pull status identifies chosen model");
        Check(Send("POST","pull-vision",Bytes(new {model=Small}),409)==null,"concurrent downloads rejected");
        ContinuePull.Set();
        Check(WaitPull("complete") && modelPulled==Full && Status().Contains("\"percent\":100"),"stream completion plus model verification");
        Send("POST","pull-vision");
        Check(WaitPull("error") && modelPulled==Small && pullRequests==2,"default 4B and failed pull handling");
    }
    // Simulate the installed program with this test binary's "serve" mode.
    // It never listens on a socket or starts a real model.
    static string Marker(string nonce)
    {
        return Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location),
                            "host-child-"+Guid.ParseExact(nonce,"N").ToString("N")+".tmp");
    }
    static int StandIn()
    {
        string nonce=Environment.GetEnvironmentVariable("APPLESEED_TEST_CHILD");
        if (string.IsNullOrEmpty(nonce)) return 2;
        if (Environment.GetEnvironmentVariable("OLLAMA_KEEP_ALIVE")!="0s" ||
            Environment.GetEnvironmentVariable("OLLAMA_NO_CLOUD")!="1" ||
            Environment.GetEnvironmentVariable("OLLAMA_MAX_LOADED_MODELS")!="1" ||
            Environment.GetEnvironmentVariable("OLLAMA_NUM_PARALLEL")!="1") return 3;
        File.WriteAllText(Marker(nonce),Environment.GetEnvironmentVariable("OLLAMA_HOST"));
        Thread.Sleep(15000);
        return 0;
    }
    static void TestLifetime()
    {
        var server=app.GetField("owned",Private);
        var stop=app.GetMethod("StopOwned",Private);
        var exe=app.GetField("serverExe",Private);
        var original=exe.GetValue(null);
        string nonce=Guid.NewGuid().ToString("N"),marker=Marker(nonce);
        Environment.SetEnvironmentVariable("APPLESEED_TEST_CHILD",nonce);
        var calls=new List<string>();
        bool refuse=false;
        Func<string,byte[],int,int,Action<Stream>,byte[]> transport=(url,body,timeout,cap,stream)=>{
            calls.Add(url);
            var endpoint=new Uri(url);
            if (endpoint.Host!="127.0.0.1" || endpoint.AbsolutePath!="/api/tags" || body!=null)
                throw new Exception("Unexpected endpoint.");
            if (endpoint.Port==11434 || !File.Exists(marker))
                throw new WebException("Not reachable",new SocketException((int)(refuse?SocketError.ConnectionRefused:SocketError.TimedOut)),
                                       WebExceptionStatus.ConnectFailure,null);
            if (endpoint.Authority!=File.ReadAllText(marker)) throw new Exception("Child bound to the wrong address.");
            return Bytes(new {models=new object[0]});
        };
        Set("serverExe",Assembly.GetExecutingAssembly().Location);
        Set("OnDevice",transport);
        try
        {
            Check(Send("POST","start-local",expected:503)==null && server.GetValue(null)==null,"no competing service after a timeout");
            refuse=true;
            Check(Send("GET","vision-models",expected:503)==null && server.GetValue(null)==null,"passive discovery cannot spawn a server");
            var info=Encoding.UTF8.GetString(Send("POST","start-local",Bytes(new {})));
            Check(info.Contains("\"owned\":true") && File.Exists(marker),"explicit private server uses loopback and no-cloud environment");
            object live=server.GetValue(null);
            var child=(Process)live.GetType().GetField("Child").GetValue(live);
            using (var waiting=Process.GetProcessById(child.Id))
            {
                Check(Send("POST","start-local")!=null && server.GetValue(null)==live,"reuse private server on repeat requests");
                Check(calls.All(url=>url.EndsWith("/api/tags")),"starting runtime never requests generation");
                stop.Invoke(null,null);
                Check(waiting.WaitForExit(3000),"closing the app job stops only its owned child");
            }
        }
        finally
        {
            stop.Invoke(null,null);
            Set("serverExe",original);
            Set("OnDevice",new Func<string,byte[],int,int,Action<Stream>,byte[]>(FakeLocal));
            Environment.SetEnvironmentVariable("APPLESEED_TEST_CHILD",null);
            File.Delete(marker);
        }
    }
    public static int Main(string[] args)
    {
        if (args.Length==1 && args[0]=="serve") return StandIn();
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
            foreach (var item in new[]{"index.html","style.css","app.js","vision.js","engine.js","snapshot.js","icons.js","pack.json","seed.ico"})
            {
                var disk=Path.Combine(item=="pack.json" ? "data" : "app",item);
                if (item=="seed.ico" && !File.Exists(disk)) continue;
                Check(Send("GET",item=="index.html" ? "" : item).SequenceEqual(File.ReadAllBytes(disk)), "embedded "+item);
            }
            Check(Encoding.UTF8.GetString(Send("GET","state"))=="{}","empty test state");
            string firstTag=responseTag;
            Check(firstTag!=null && firstTag.StartsWith("\""),"quoted state validator");
            byte[] first=Encoding.UTF8.GetBytes("{\"name\":\"Ω–★\"}");
            var larger=Encoding.UTF8.GetBytes("{\"cards\":\""+new String('A',200000)+"\"}");
            Send("POST","state",first);
            string secondTag=responseTag;
            Check(firstTag!=secondTag,"successful write rotates state validator");
            Check(Send("POST","state",larger,409,more:"If-Match: "+firstTag+"\r\n")==null,"stale window rejected");
            Check(Send("GET","state").SequenceEqual(first),"UTF-8 saved state");
            Send("POST","state",larger,more:"Origin: http://"+Address+"\r\nSec-Fetch-Site: same-origin\r\nIf-Match: "+secondTag+"\r\n");
            Set("lastStateTag",secondTag);
            Check(Send("POST","state",first,409)==null,"stale host rejected");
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
            TestVision();
            TestLifetime();
            var remote=app.GetMethod("IsRemote",Private);
            Check((bool)remote.Invoke(null,new object[]{new Dictionary<string,object>{{"remote_host","https://example.org"}}}),"remote model metadata rejected");
            Check((bool)remote.Invoke(null,new object[]{new Dictionary<string,object>{{"remote_model","alias"}}}),"cloud aliases rejected");
            Check((bool)remote.Invoke(null,new object[]{new Dictionary<string,object>{{"name","alias"},{"model","model:cloud"}}}),"cloud tag behind a local name rejected");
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
