// Project Appleseed - minimal loopback host for the Windows desktop app.
// The client supplies each screenshot explicitly. Nothing captures the desktop.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;

[assembly: AssemblyTitle("Project Appleseed")]
[assembly: AssemblyProduct("Project Appleseed")]
[assembly: AssemblyDescription("Local run companion for Windows")]
[assembly: AssemblyVersion("0.1.0.0")]

namespace ProjectAppleseed
{
    sealed class RequestError : Exception
    {
        public readonly int Status;
        public RequestError(int status, string message) : base(message) { Status = status; }
    }

    static class Host
    {
        const int MiB = 1024 * 1024;
        const int MaxSave = 8 * MiB;
        const int MaxImage = 15 * MiB;
        const string Repo = "https://raw.githubusercontent.com/TygerBDevTeam/Project-Appleseed/main/";
        const string BetaNotes = "https://sts2.untapped.gg/en/patch-notes";
        const string Ollama = "http://127.0.0.1:11434/api/";
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
        static readonly object StateLock = new object();
        static readonly SemaphoreSlim Workers = new SemaphoreSlim(16);
        static readonly SemaphoreSlim Scans = new SemaphoreSlim(2);
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static readonly Dictionary<string,string> Assets = new Dictionary<string,string> {
            {"index.html","text/html; charset=utf-8"}, {"style.css","text/css; charset=utf-8"},
            {"engine.js","text/javascript; charset=utf-8"}, {"app.js","text/javascript; charset=utf-8"},
            {"vision.js","text/javascript; charset=utf-8"}, {"pack.json","application/json; charset=utf-8"},
            {"seed.ico","image/x-icon"}
        };
        static bool testing;
        static volatile bool running = true;
        static long expires;
        static string host, prefix, statePath;

        static JavaScriptSerializer Json()
        {
            return new JavaScriptSerializer { MaxJsonLength = MaxSave, RecursionLimit = 80 };
        }
        static byte[] Encode(object o) { return Utf8.GetBytes(Json().Serialize(o)); }
        static Dictionary<string,object> Parse(byte[] data)
        {
            try
            {
                var obj = Json().DeserializeObject(Utf8.GetString(data)) as Dictionary<string,object>;
                if (obj != null) return obj;
            }
            catch (Exception e)
            {
                if (!(e is ArgumentException || e is InvalidOperationException || e is FormatException || e is OverflowException)) throw;
            }
            throw new RequestError(400, "Expected a valid JSON object.");
        }
        static string Field(Dictionary<string,object> obj, string key)
        {
            object value;
            return obj.TryGetValue(key, out value) ? value as string : null;
        }
        static void Heartbeat(int seconds)
        {
            Interlocked.Exchange(ref expires, Clock.ElapsedMilliseconds + 1000L * seconds);
        }
        static void Launch(string url)
        {
            foreach (var root in new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles })
            {
                string edge = Path.Combine(Environment.GetFolderPath(root), @"Microsoft\Edge\Application\msedge.exe");
                if (!File.Exists(edge)) continue;
                try
                {
                    Process.Start(new ProcessStartInfo(edge, "--app=" + url) { UseShellExecute = false });
                    return;
                }
                catch (System.ComponentModel.Win32Exception) { }
            }
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }

        [MTAThread]
        public static int Main(string[] args)
        {
            testing = args.Length == 1 && args[0] == "--test";
            var listener = new TcpListener(IPAddress.Loopback, 0);
            try
            {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                string folder = testing ? Path.GetFullPath("scratch") :
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Project Appleseed");
                Directory.CreateDirectory(folder);
                statePath = Path.Combine(folder, testing ? "host-state.json" : "state.json");
                var secret = new byte[24];
                using (var provider = RandomNumberGenerator.Create()) provider.GetBytes(secret);
                prefix = "/" + BitConverter.ToString(secret).Replace("-", "").ToLowerInvariant() + "/";
                listener.ExclusiveAddressUse = true;
                listener.Start(24);
                host = "127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port;
                string url = "http://" + host + prefix;
                Heartbeat(600);
                if (testing) File.WriteAllText(Path.Combine(folder,"host-url.txt"), url, Utf8);
                else Launch(url);

                while (running && Clock.ElapsedMilliseconds < Interlocked.Read(ref expires))
                {
                    if (!listener.Server.Poll(250000, SelectMode.SelectRead)) continue;
                    var client = listener.AcceptTcpClient();
                    if (!Workers.Wait(0)) { client.Close(); continue; }
                    ThreadPool.QueueUserWorkItem(Serve, client);
                }
                // Allow in-flight saves to finish when a test sends the stop request.
                lock (StateLock) { }
                return 0;
            }
            catch (Exception e)
            {
                if (testing) File.WriteAllText(@"scratch\host-error.log", e.ToString());
                else System.Windows.Forms.MessageBox.Show("Could not start the local window.\n\n" + e.Message, "Project Appleseed");
                return 1;
            }
            finally { listener.Stop(); }
        }

        // One HTTP message per socket. No file system paths, redirects, CORS or chunked requests.
        static void Serve(object state)
        {
            using (var client = (TcpClient)state)
            {
                try
                {
                    client.SendTimeout = 15000;
                    client.ReceiveTimeout = 10000;
                    using (var stream = client.GetStream())
                    {
                        int status = 200;
                        string type = "application/json; charset=utf-8";
                        byte[] body;
                        try { body = Route(stream, ref type); }
                        catch (RequestError error)
                        {
                            status = error.Status; body = Encode(new {error=error.Message});
                        }
                        catch (Exception)
                        {
                            status = 500; body = Encode(new {error="The local service could not complete this request."});
                        }
                        var header = Encoding.ASCII.GetBytes(
                            "HTTP/1.1 " + status + (status == 200 ? " OK" : " Error") + "\r\n" +
                            "Connection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n" +
                            "Referrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\n" +
                            "Cross-Origin-Resource-Policy: same-origin\r\n" +
                            "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
                            "img-src 'self' blob: data:; connect-src 'self'; worker-src 'self' blob:; font-src 'self' data:; " +
                            "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'\r\n" +
                            "Content-Type: " + type + "\r\nContent-Length: " + body.Length + "\r\n\r\n");
                        stream.Write(header,0,header.Length);
                        stream.Write(body,0,body.Length);
                    }
                }
                catch (IOException) { }  // The client may close an idle or pending connection.
                catch (SocketException) { }
                catch (ObjectDisposedException) { }
                catch (InvalidOperationException) { }
                finally { Workers.Release(); }
            }
        }

        static byte[] Route(Stream stream, ref string type)
        {
            byte[] header = new byte[16384];
            int n = 0, end = -1;
            long deadline = Clock.ElapsedMilliseconds + 20000;
            while (end < 0)
            {
                int count = stream.Read(header,n,header.Length-n);
                if (count == 0 || Clock.ElapsedMilliseconds > deadline) throw new RequestError(400,"Invalid HTTP header.");
                int start = Math.Max(n-3,0);
                n += count;
                for (int i=start; i<=n-4; i++)
                    if (header[i]==13 && header[i+1]==10 && header[i+2]==13 && header[i+3]==10)
                    { end = i + 4; break; }
            }
            string[] lines = Encoding.ASCII.GetString(header,0,end-4).Split(new[]{"\r\n"},StringSplitOptions.None);
            string[] first = lines[0].Split(' ');
            if (first.Length != 3 || !(first[0]=="GET" || first[0]=="POST") || !first[1].StartsWith(prefix,StringComparison.Ordinal))
                throw new RequestError(404,"Unknown session or endpoint.");
            string path = first[1].Substring(prefix.Length).Split('?')[0];
            var fields = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
            for (int i=1;i<lines.Length;i++)
            {
                int p = lines[i].IndexOf(':');
                if (p <= 0) throw new RequestError(400,"Malformed header.");
                var name = lines[i].Substring(0,p).Trim();
                if (fields.ContainsKey(name)) throw new RequestError(400,"Repeated header.");
                fields[name] = lines[i].Substring(p+1).Trim();
            }
            string value;
            if (!fields.TryGetValue("Host",out value) || value!=host ||
                (fields.TryGetValue("Origin",out value) && value!="http://"+host) ||
                (fields.TryGetValue("Sec-Fetch-Site",out value) && value!="same-origin" && value!="none"))
                throw new RequestError(403,"This request must come from the local app window.");
            int length = 0;
            int maxLength = first[0]=="GET" ? 0 : path=="ocr" ? MaxImage : path=="state" ? MaxSave : 128*1024;
            if (fields.ContainsKey("Transfer-Encoding") ||
                (fields.TryGetValue("Content-Length",out value) &&
                !int.TryParse(value,NumberStyles.None,CultureInfo.InvariantCulture,out length)) || n-end>length)
                throw new RequestError(400,"Invalid request length.");
            if (length>maxLength) throw new RequestError(413,"Request is too large. Try a smaller crop or a shorter history.");
            if (length>0 && fields.TryGetValue("Expect",out value) && value.Equals("100-continue",StringComparison.OrdinalIgnoreCase))
            {
                var ack = Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n");
                stream.Write(ack,0,ack.Length);
            }
            byte[] body = new byte[length];
            int read=n-end;
            Buffer.BlockCopy(header,end,body,0,read);
            while (read<length)
            {
                int count=stream.Read(body,read,length-read);
                if (count==0 || Clock.ElapsedMilliseconds>deadline) throw new RequestError(400,"Incomplete request.");
                read+=count;
            }

            Heartbeat(600);
            if (first[0]=="GET")
            {
                if (path=="") path="index.html";
                string resourceType;
                if (Assets.TryGetValue(path,out resourceType))
                {
                    using (var src = Assembly.GetExecutingAssembly().GetManifestResourceStream(path))
                    {
                        if (src==null) throw new RequestError(404,"Asset unavailable.");
                        type=resourceType;
                        return Bounded(src,MaxSave);
                    }
                }
                switch (path)
                {
                    case "ping": return Encode(new {ok=true});
                    case "state": return Load();
                    case "models": return Encode(new {models=Models()});
                    case "updates": return Updates();
                    case "update-pack":
                        try { return Fetch(Repo+"data/pack.json", null, 10000, 4*MiB); }
                        catch { throw new RequestError(502,"Could not fetch the patch pack from GitHub. Your current data is unchanged."); }
                }
            }
            else
            {
                switch (path)
                {
                    case "state": return Save(body);
                    case "ocr": return Scan(body);
                    case "explain": return Explain(body);
                    case "close":
                        if (!testing) Heartbeat(12);
                        return Encode(new {ok=true});
                    case "stop":
                        if (testing) { running=false; return Encode(new {ok=true}); }
                        break;
                }
            }
            throw new RequestError(404,"Unknown endpoint.");
        }

        static byte[] Load()
        {
            lock (StateLock)
            {
                if (!File.Exists(statePath)) return Utf8.GetBytes("{}");
                try
                {
                    byte[] bytes=File.ReadAllBytes(statePath);
                    Parse(bytes);
                    return bytes;
                }
                catch { throw new RequestError(500,"Cannot open your saved state. Check state.json and state.json.bak in the local app folder."); }
            }
        }

        static byte[] Save(byte[] bytes)
        {
            Parse(bytes);
            lock (StateLock)
            {
                var temp = statePath + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try
                {
                    using (var writer = new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                    {
                        writer.Write(bytes,0,bytes.Length);
                        writer.Flush(true);
                    }
                    if (File.Exists(statePath)) File.Replace(temp,statePath,statePath+".bak",true);
                    else File.Move(temp,statePath);
                }
                catch { throw new RequestError(500,"Could not save progress. Check local storage space and folder permissions."); }
                finally { try { if (File.Exists(temp)) File.Delete(temp); } catch {} }
            }
            return Encode(new {ok=true});
        }

        static int BigEndian(byte[] b,int i)
        {
            return b[i]<<24 | b[i+1]<<16 | b[i+2]<<8 | b[i+3];
        }

        static byte[] Scan(byte[] png)
        {
            // Validate PNG IHDR before allocating a decoded image. Never write pixels to disk.
            if (png.Length<33 || BigEndian(png,0)!=unchecked((int)0x89504E47) || BigEndian(png,4)!=0x0D0A1A0A ||
                BigEndian(png,8)!=13 || BigEndian(png,12)!=0x49484452)
                throw new RequestError(400,"OCR expects a PNG image.");
            int width=BigEndian(png,16), height=BigEndian(png,20);
            if (width<1 || height<1 || width>10000 || height>10000 || width*height>24000000)
                throw new RequestError(413,"Crop the image to less than 24 megapixels for OCR.");
            if (!Scans.Wait(30000)) throw new RequestError(429,"An image is still being scanned. Try again.");
            try
            {
                var engine = OcrEngine.TryCreateFromLanguage(new Language("en-US"));
                if (engine==null) throw new RequestError(503,"Install the Windows English (US) OCR language feature, then try again.");
                if (width>OcrEngine.MaxImageDimension || height>OcrEngine.MaxImageDimension)
                    throw new RequestError(413,"This image is too large for Windows OCR. Try a crop.");
                var pixels = new byte[width*height*4];
                using (var ms = new MemoryStream(png,false))
                using (var image = new Bitmap(ms))
                {
                    if (image.Width!=width || image.Height!=height) throw new RequestError(400,"Malformed image dimensions.");
                    var data=image.LockBits(new Rectangle(0,0,width,height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                    try
                    {
                        if (data.Stride == width*4) Marshal.Copy(data.Scan0,pixels,0,pixels.Length);
                        else for (int y=0;y<height;y++)
                            Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),pixels,y*width*4,width*4);
                    }
                    finally { image.UnlockBits(data); }
                }
                using (var bitmap=SoftwareBitmap.CreateCopyFromBuffer(pixels.AsBuffer(), BitmapPixelFormat.Bgra8,
                                                                        width,height,BitmapAlphaMode.Ignore))
                {
                    var words = new List<object>();
                    var result = engine.RecognizeAsync(bitmap).AsTask().GetAwaiter().GetResult();
                    int line = 0;
                    foreach (var row in result.Lines)
                    {
                        foreach (var word in row.Words)
                        {
                            var r=word.BoundingRect;
                            words.Add(new {text=word.Text,x=r.X,y=r.Y,w=r.Width,h=r.Height,line=line});
                        }
                        line++;
                    }
                    return Encode(new {words=words});
                }
            }
            catch (RequestError) { throw; }
            catch (ArgumentException) { throw new RequestError(400,"Could not decode the PNG. Try repasting the image."); }
            catch { throw new RequestError(503,"Windows OCR is unavailable. Check English (US) language features or use a smaller crop."); }
            finally { Scans.Release(); }
        }

        static byte[] Bounded(Stream src,int maximum)
        {
            using (var buf=new MemoryStream())
            {
                byte[] chunk = new byte[16384];
                int got;
                while ((got=src.Read(chunk,0,chunk.Length))!=0)
                {
                    if (buf.Length+got>maximum) throw new InvalidDataException("Response is too large.");
                    buf.Write(chunk,0,got);
                }
                return buf.ToArray();
            }
        }

        // URLs are literal constants controlled by this application. Client input never selects an origin.
        static byte[] Fetch(string url,byte[] post,int timeout,int maximum)
        {
            var request = (HttpWebRequest)WebRequest.Create(url);
            request.AllowAutoRedirect=false;
            request.Proxy=null;
            request.Timeout=timeout;
            request.ReadWriteTimeout=timeout;
            request.KeepAlive=false;
            request.UserAgent="Project-Appleseed/0.1.0";
            request.AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate;
            using (var timer=new Timer(o=>request.Abort(),null,timeout,Timeout.Infinite))
            {
                if (post!=null)
                {
                    request.Method="POST";
                    request.ContentType="application/json";
                    request.ContentLength=post.Length;
                    using (var stream=request.GetRequestStream()) stream.Write(post,0,post.Length);
                }
                using (var response=(HttpWebResponse)request.GetResponse())
                {
                    if (response.StatusCode!=HttpStatusCode.OK) throw new InvalidDataException("Unexpected HTTP status.");
                    using (var src=response.GetResponseStream()) return Bounded(src,maximum);
                }
            }
        }

        static bool IsRemote(Dictionary<string,object> model)
        {
            return !string.IsNullOrEmpty(Field(model,"remote_host")) || !string.IsNullOrEmpty(Field(model,"remote_model"));
        }
        static List<string> Models()
        {
            try
            {
                var tags=Parse(Fetch(Ollama+"tags",null,3000,MiB));
                var names=new List<string>();
                foreach (var model in ((object[])tags["models"]).OfType<Dictionary<string,object>>())
                {
                    var name=Field(model,"name") ?? Field(model,"model");
                    if (string.IsNullOrWhiteSpace(name) || name.IndexOf("cloud",StringComparison.OrdinalIgnoreCase)>=0 ||
                        IsRemote(model) || name.Length>256) continue;
                    names.Add(name);
                }
                return names;
            }
            catch { throw new RequestError(503,"Local Ollama is unavailable on port 11434. Built-in guidance still works."); }
        }
        static byte[] Explain(byte[] request)
        {
            var data=Parse(request);
            string model=Field(data,"model"), prompt=Field(data,"prompt");
            if (string.IsNullOrWhiteSpace(model) || string.IsNullOrWhiteSpace(prompt) || prompt.Length>64000)
                throw new RequestError(400,"Choose a model and supply a shorter, non-empty prompt.");
            if (!Models().Contains(model)) throw new RequestError(400,"Select a model installed locally in Ollama.");
            try
            {
                // A cloud alias can have an ordinary local-looking name. Verify it before sending any prompt.
                var details=Parse(Fetch(Ollama+"show",Encode(new {model=model}),6000,4*MiB));
                if (IsRemote(details)) throw new RequestError(400,"Remote models are disabled.");
                byte[] payload=Encode(new {model=model,prompt=prompt,stream=false,think=false,
                                           options=new {temperature=0.25,num_predict=450}});
                var answer=Parse(Fetch(Ollama+"generate",payload,90000,2*MiB));
                var text=Field(answer,"response");
                if (string.IsNullOrWhiteSpace(text)) throw new RequestError(502,"The local model returned an empty answer.");
                return Encode(new {text=text.Trim()});
            }
            catch (RequestError) { throw; }
            catch { throw new RequestError(503,"Local generation failed or timed out. Check Ollama and try a smaller local model."); }
        }

        static string FindBeta(string html)
        {
            var timeout=TimeSpan.FromMilliseconds(800);
            string clean=Regex.Replace(WebUtility.HtmlDecode(html),@"<[^>]{0,1000}>"," ",RegexOptions.None,timeout);
            const string pattern=@"\bBeta\s+(?:(?:Hotfix\s+)?Patch\s+Notes|Hotfix\s+Notes)[\s\-–—:]*v?(\d{1,3}\.\d{1,5}\.\d{1,4})\b";
            var latest=Regex.Matches(clean,pattern,RegexOptions.IgnoreCase|RegexOptions.CultureInvariant,timeout)
                .Cast<Match>().Select(m=>new Version(m.Groups[1].Value)).OrderByDescending(v=>v).FirstOrDefault();
            return latest==null ? null : latest.ToString();
        }
        static string LatestBeta()
        {
            try
            {
                return FindBeta(Utf8.GetString(Fetch(BetaNotes,null,7500,6*MiB)));
            }
            catch { return null; }
        }

        static byte[] Updates()
        {
            var beta=Task.Run(new Func<string>(LatestBeta));
            Dictionary<string,object> manifest=null;
            try { manifest=Parse(Fetch(Repo+"dist/updates.json",null,9000,65536)); }
            catch { }
            string latest=beta.GetAwaiter().GetResult();
            if (manifest==null && latest==null) throw new RequestError(502,"Could not check for updates. Your current version still works offline.");
            return Encode(new {manifest=manifest,latestBeta=latest});
        }
    }
}
