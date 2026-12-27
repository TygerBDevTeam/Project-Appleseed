// Test only. Pipe requests to the compiled executable when the runner blocks sockets.
using System;
using System.Reflection;
using System.IO;
using System.Text;
static class Bridge {
    const BindingFlags Hidden = BindingFlags.NonPublic | BindingFlags.Static;
    static void Main(string[] args) {
        var binary=Assembly.LoadFrom(Path.GetFullPath(Environment.GetEnvironmentVariable("APPLESEED_TEST_EXE") ?? @"dist\Project-Appleseed.exe"));
        var app=binary.GetType("ProjectAppleseed.Host");
        string endpoint=args[1];
        if(endpoint=="updates" || endpoint=="update-pack" || endpoint=="models" || endpoint=="explain" || endpoint=="start-local" || endpoint=="vision-models" || endpoint=="vision" || endpoint=="pull-vision" || endpoint=="pull-status")
            throw new InvalidOperationException("External calls are disabled during tests.");
        app.GetField("testing",Hidden).SetValue(null,true);
        app.GetField("prefix",Hidden).SetValue(null,"/test/");
        app.GetField("host",Hidden).SetValue(null,"127.0.0.1:32000");
        app.GetField("statePath",Hidden).SetValue(null,Path.GetFullPath(@"scratch\browser-test-"+Guid.Parse(args[2]).ToString("N")+".json"));
        using(var data=new MemoryStream()) using(var request=new MemoryStream()){
            Console.OpenStandardInput().CopyTo(data);
            var hdr=Encoding.ASCII.GetBytes(args[0]+" /test/"+endpoint+" HTTP/1.1\r\nHost: 127.0.0.1:32000\r\nSec-Fetch-Site: same-origin\r\nOrigin: http://127.0.0.1:32000\r\nContent-Length: "+data.Length+"\r\n\r\n");
            request.Write(hdr,0,hdr.Length);data.WriteTo(request);
            request.Position=0;
            var result=(byte[])app.GetMethod("Route",Hidden).Invoke(null,new object[]{request,"application/json",null});
            Console.OpenStandardOutput().Write(result,0,result.Length);
        }
    }
}
