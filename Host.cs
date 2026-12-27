// Project Appleseed - minimal loopback host for the Windows desktop app.
// The client supplies individual images via paste, upload or a user-selected frame.
// This process never captures anything or monitors other applications.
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
[assembly: AssemblyVersion("0.2.1.0")]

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
        const int MaxVision = 12 * MiB;
        const string Repo = "https://raw.githubusercontent.com/TygerBDevTeam/Project-Appleseed/main/";
        const string BetaNotes = "https://sts2.untapped.gg/en/patch-notes";
        const string ExistingServer = "http://127.0.0.1:11434/api/";
        static volatile string Ollama = ExistingServer;
        static readonly object ServerLock = new object();
        static LocalServer owned;
        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
        static readonly object StateLock = new object();
        static readonly object PullLock = new object();
        static readonly SemaphoreSlim Workers = new SemaphoreSlim(16);
        static readonly SemaphoreSlim Scans = new SemaphoreSlim(2);
        static readonly SemaphoreSlim Inference = new SemaphoreSlim(1);
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static readonly Dictionary<string,string> Assets = new Dictionary<string,string> {
            {"index.html","text/html; charset=utf-8"}, {"style.css","text/css; charset=utf-8"},
            {"engine.js","text/javascript; charset=utf-8"}, {"app.js","text/javascript; charset=utf-8"},
            {"snapshot.js","text/javascript; charset=utf-8"}, {"icons.js","text/javascript; charset=utf-8"},
            {"vision.js","text/javascript; charset=utf-8"}, {"pack.json","application/json; charset=utf-8"},
            {"seed.ico","image/x-icon"}
        };
        static bool testing;
        static volatile bool running = true;
        static long expires;
        static string host, prefix, statePath, lastStateTag;

        static JavaScriptSerializer Json()
        {
            return new JavaScriptSerializer { MaxJsonLength = MaxVision + MiB, RecursionLimit = 80 };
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
                ServicePointManager.DefaultConnectionLimit = 6;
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
            finally
            {
                running=false;
                listener.Stop();
                lock (ServerLock) StopOwned();
            }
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
                        string etag = null;
                        try { body = Route(stream, ref type, ref etag); }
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
                            (etag==null ? "" : "ETag: " + etag + "\r\n") +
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

        static byte[] Route(Stream stream, ref string type, ref string etag)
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
            int maxLength = first[0]=="GET" ? 0 : path=="ocr" ? MaxImage : path=="vision" ? MaxVision :
                path=="state" ? MaxSave : 128*1024;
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

            // The page's final save must not cancel the short close timer. A reload
            // or a second live window will re-establish its own heartbeat.
            if (path=="ping" || path=="index.html" || path=="") Heartbeat(600);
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
                    case "state": return Load(ref etag);
                    case "models": return Encode(new {models=Models()});
                    case "vision-models": return VisionModels();
                    case "pull-status": return Encode(pull);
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
                    case "state": return Save(body,fields.TryGetValue("If-Match",out value)?value:null,ref etag);
                    case "ocr": return Scan(body);
                    case "start-local":
                        if (body.Length!=0 && Parse(body).Count!=0)
                            throw new RequestError(400,"No launch options are accepted.");
                        Models(true);
                        return Encode(new {ok=true,owned=owned!=null});
                    case "explain": return Explain(body);
                    case "vision": return Vision(body);
                    case "pull-vision": return StartPull(body);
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

        static string Tag(byte[] data)
        {
            using (var hash=SHA256.Create())
                return "\"" + Convert.ToBase64String(hash.ComputeHash(data)) + "\"";
        }
        // Atomically compare and write across separate app processes, without locking the user's save for its lifetime.
        static FileStream LockSave()
        {
            for (int i=0;i<25;i++)
            {
                try
                {
                    return new FileStream(statePath+".lock",FileMode.OpenOrCreate,FileAccess.ReadWrite,
                                          FileShare.None,1,FileOptions.DeleteOnClose);
                }
                catch (IOException) { Thread.Sleep(40); }
                catch (UnauthorizedAccessException) { Thread.Sleep(40); }
            }
            throw new RequestError(503,"Local storage is busy or unavailable. Keep this window open and retry.");
        }
        static byte[] StateBytes()
        {
            if (!File.Exists(statePath)) return Utf8.GetBytes("{}");
            if (new FileInfo(statePath).Length>MaxSave) throw new RequestError(413,"The saved state exceeds this version's size limit.");
            return File.ReadAllBytes(statePath);
        }
        static byte[] Load(ref string etag)
        {
            lock (StateLock)
            using (LockSave())
            {
                try
                {
                    byte[] bytes=StateBytes();
                    Parse(bytes);
                    lastStateTag=etag=Tag(bytes);
                    return bytes;
                }
                catch { throw new RequestError(500,"Cannot open your saved state. Check state.json and state.json.bak in the local app folder."); }
            }
        }

        static byte[] Save(byte[] bytes,string ifMatch,ref string etag)
        {
            Parse(bytes);
            lock (StateLock)
            using (LockSave())
            {
                var expected=ifMatch ?? lastStateTag;
                if (expected!=null && expected!=Tag(StateBytes()))
                    throw new RequestError(409,"This run changed in another window. Your changes were not saved. Reload to use the latest run.");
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
                    lastStateTag=etag=Tag(bytes);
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

        // The only variable server address is this app's own private loopback port.
        // Client input never selects an origin.
        static byte[] Fetch(string url,byte[] post,int timeout,int maximum)
        {
            return Request(url,post,timeout,maximum,null);
        }

        // The test runner substitutes an in-memory Ollama double for this transport.
        static Func<string,byte[],int,int,Action<Stream>,byte[]> OnDevice=Request;
        static byte[] Request(string url,byte[] post,int timeout,int maximum,Action<Stream> consume)
        {
            var request = (HttpWebRequest)WebRequest.Create(url);
            request.AllowAutoRedirect=false;
            request.Proxy=null;
            request.Timeout=timeout;
            request.ReadWriteTimeout=consume==null ? timeout : 120000;
            request.KeepAlive=false;
            request.UserAgent="Project-Appleseed/0.2.1";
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
                    using (var src=response.GetResponseStream())
                    {
                        if (consume==null) return Bounded(src,maximum);
                        consume(src);
                        return null;
                    }
                }
            }
        }

        // Use a stock Windows per-user install only. The browser supplies neither
        // command line nor process name, PATH entries, ports or environment settings.
        static string serverExe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                             @"Programs\Ollama\ollama.exe");

        sealed class LocalServer : IDisposable
        {
            // A non-inheritable job handle ensures that the server and its own model
            // runners also stop on a crash or forced exit of the Appleseed host.
            [StructLayout(LayoutKind.Sequential)]
            struct ExtendedLimits
            {
                public long ProcessTime,JobTime;
                public uint Flags;
                public UIntPtr MinWorkingSet,MaxWorkingSet;
                public uint ActiveProcesses;
                public UIntPtr Affinity;
                public uint Priority,Scheduling;
                public ulong Reads,Writes,Other,BytesRead,BytesWritten,OtherBytes;
                public UIntPtr ProcessMemory,JobMemory,PeakProcessMemory,PeakJobMemory;
            }
            [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
            static extern IntPtr CreateJobObject(IntPtr attributes,string name);
            [DllImport("kernel32.dll",SetLastError=true)]
            static extern bool SetInformationJobObject(IntPtr job,int info,ref ExtendedLimits limits,int size);
            [DllImport("kernel32.dll",SetLastError=true)]
            static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
            [DllImport("kernel32.dll",SetLastError=true)]
            static extern bool CloseHandle(IntPtr handle);

            IntPtr job;
            public readonly Process Child;
            public readonly string Api;
            public LocalServer(string executable)
            {
                int port;
                var probe=new TcpListener(IPAddress.Loopback,0);
                try
                {
                    probe.ExclusiveAddressUse=true;
                    probe.Start();
                    port=((IPEndPoint)probe.LocalEndpoint).Port;
                }
                finally { probe.Stop(); }
                string address="127.0.0.1:"+port.ToString(CultureInfo.InvariantCulture);
                Api="http://"+address+"/api/";
                var info=new ProcessStartInfo(executable,"serve") {
                    WorkingDirectory=Path.GetDirectoryName(executable),UseShellExecute=false,
                    CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden
                };
                var env=info.EnvironmentVariables;
                env["OLLAMA_HOST"]=address;
                env["OLLAMA_NO_CLOUD"]="1";
                env["OLLAMA_KEEP_ALIVE"]="0s";
                env["OLLAMA_NUM_PARALLEL"]="1";
                env["OLLAMA_MAX_LOADED_MODELS"]="1";
                env.Remove("OLLAMA_ORIGINS");
                try
                {
                    job=CreateJobObject(IntPtr.Zero,null);
                    var limits=new ExtendedLimits {Flags=0x2000}; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                    if (job==IntPtr.Zero || !SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(limits)))
                        throw new System.ComponentModel.Win32Exception();
                    Child=Process.Start(info);
                    if (Child==null || !AssignProcessToJobObject(job,Child.Handle))
                        throw new System.ComponentModel.Win32Exception();
                }
                catch
                {
                    // Only our own just-started process could need cleanup if job assignment failed.
                    if (Child!=null) try { if (!Child.HasExited) Child.Kill(); } catch (Exception) { }
                    Dispose();
                    throw;
                }
            }
            public void Dispose()
            {
                if (job!=IntPtr.Zero)
                {
                    CloseHandle(job);
                    job=IntPtr.Zero;
                }
                if (Child!=null) Child.Dispose();
            }
        }

        static void StopOwned()
        {
            Ollama=ExistingServer;
            if (owned==null) return;
            owned.Dispose();
            owned=null;
        }
        static bool Refused(WebException e)
        {
            var socket=e.InnerException as SocketException;
            return e.Status==WebExceptionStatus.ConnectFailure && socket!=null &&
                   socket.SocketErrorCode==SocketError.ConnectionRefused;
        }
        static Dictionary<string,object> ServerTags(bool start)
        {
            lock (ServerLock)
            {
                if (owned!=null && owned.Child.HasExited) StopOwned();
                if (owned!=null) return Parse(OnDevice(owned.Api+"tags",null,3000,MiB,null));
                try { return Parse(OnDevice(ExistingServer+"tags",null,3500,MiB,null)); }
                catch (WebException e)
                {
                    // Don't launch for passive queries, timeouts or a different service on the port.
                    if (!start || !Refused(e)) throw;
                }
                if (!running || !Path.IsPathRooted(serverExe) || !File.Exists(serverExe))
                    throw new RequestError(503,"Install Ollama for Windows or start your existing local Ollama server.");
                try
                {
                    owned=new LocalServer(serverExe);
                    var timer=Stopwatch.StartNew();
                    while (running && timer.ElapsedMilliseconds<15000 && !owned.Child.WaitForExit(150))
                    {
                        try
                        {
                            var tags=Parse(OnDevice(owned.Api+"tags",null,3000,MiB,null));
                            if (owned.Child.HasExited || !tags.ContainsKey("models")) break;
                            Ollama=owned.Api;
                            return tags;
                        }
                        catch (WebException e) { if (!Refused(e)) throw; }
                    }
                }
                catch (Exception) { }
                StopOwned();
                throw new RequestError(503,"Could not start a private Ollama server. Start Ollama manually and try again.");
            }
        }

        static bool IsRemote(Dictionary<string,object> model)
        {
            object flag;
            foreach (var key in new[]{"remote_host","remote_model"})
                if (model.TryGetValue(key,out flag) && flag!=null && !object.Equals(flag,"")) return true;
            foreach (var key in new[]{"name","model"})
                if ((Field(model,key) ?? "").IndexOf("cloud",StringComparison.OrdinalIgnoreCase)>=0) return true;
            return model.TryGetValue("remote",out flag) && object.Equals(flag,true);
        }
        static bool LocalName(string name)
        {
            return !string.IsNullOrEmpty(name) && name.Length<=256 &&
                name.IndexOf("cloud",StringComparison.OrdinalIgnoreCase)<0 &&
                Regex.IsMatch(name,@"\A[a-zA-Z0-9_][a-zA-Z0-9_.\-/]*(?::[a-zA-Z0-9_.\-]+)?\z");
        }
        static Dictionary<string,object> Details(string model)
        {
            if (!LocalName(model)) throw new RequestError(400,"Select a local model first.");
            var info=Parse(OnDevice(Ollama+"show",Encode(new {model=model}),6000,4*MiB,null));
            if (IsRemote(info)) throw new RequestError(400,"Remote models are disabled.");
            return info;
        }
        static List<string> Models(bool start=false)
        {
            try
            {
                var tags=ServerTags(start);
                var names=new List<string>();
                foreach (var model in ((object[])tags["models"]).OfType<Dictionary<string,object>>())
                {
                    var name=Field(model,"name") ?? Field(model,"model");
                    if (!LocalName(name) || IsRemote(model)) continue;
                    names.Add(name);
                }
                return names;
            }
            catch (RequestError) { throw; }
            catch { throw new RequestError(503,"Local Ollama is unavailable. Built-in guidance still works."); }
        }
        static byte[] Explain(byte[] request)
        {
            var data=Parse(request);
            string model=Field(data,"model"), prompt=Field(data,"prompt");
            if (string.IsNullOrWhiteSpace(model) || string.IsNullOrWhiteSpace(prompt) || prompt.Length>64000)
                throw new RequestError(400,"Choose a model and supply a shorter, non-empty prompt.");
            if (!LocalName(model) || !Models(true).Contains(model)) throw new RequestError(400,"Select a model installed locally in Ollama.");
            try
            {
                // A cloud alias can have an ordinary local-looking name. Verify it before sending any prompt.
                Details(model);
                byte[] payload=Encode(new {model=model,prompt=prompt,stream=false,think=false,keep_alive=0,
                                           options=new {temperature=0.25,num_ctx=16384,num_predict=4096}});
                var answer=Parse(OnDevice(Ollama+"generate",payload,90000,2*MiB,null));
                var text=Field(answer,"response");
                if (string.IsNullOrWhiteSpace(text) || IsRemote(answer) || Field(answer,"done_reason")=="length")
                    throw new RequestError(502,"No complete answer from the local model. Try a shorter question.");
                return Encode(new {text=text.Trim()});
            }
            catch (RequestError) { throw; }
            catch { throw new RequestError(503,"Local generation failed or timed out. Check Ollama and try a smaller local model."); }
        }

        static bool HasVision(Dictionary<string,object> info)
        {
            object capabilities;
            return info.TryGetValue("capabilities",out capabilities) && capabilities is object[] &&
                ((object[])capabilities).OfType<string>().Contains("vision",StringComparer.OrdinalIgnoreCase);
        }

        static byte[] VisionModels()
        {
            var models=Models();
            var matches=new bool[models.Count];
            var timer=Stopwatch.StartNew();
            Parallel.For(0,models.Count,new ParallelOptions {MaxDegreeOfParallelism=3},i=>{
                if (timer.ElapsedMilliseconds>12000) return;
                try { matches[i]=HasVision(Details(models[i])); }
                catch { }  // Never offer a model whose location and capabilities cannot be verified.
            });
            return Encode(new {models=models.Where((name,i)=>matches[i]).ToArray()});
        }

        static long JpegPixels(string image)
        {
            // Read frame dimensions without constructing a second decoded image of the user's screen.
            byte[] bytes;
            if (string.IsNullOrWhiteSpace(image)) throw new RequestError(400,"Missing image.");
            try { bytes=Convert.FromBase64String(image); }
            catch (FormatException) { throw new RequestError(400,"Expected a base64 JPEG."); }
            if (bytes.Length>=32 && bytes[0]==255 && bytes[1]==216 && bytes[bytes.Length-2]==255 && bytes[bytes.Length-1]==217)
            {
                int p=2;
                while (p+4<=bytes.Length && bytes[p]==255)
                {
                    while (p<bytes.Length && bytes[p]==255) p++;
                    if (p+3>bytes.Length) break;
                    int marker=bytes[p++], length=bytes[p]*256+bytes[p+1];
                    if (length<2 || p+length>bytes.Length || marker==218) break;
                    if (marker==192 || marker==193 || marker==194)
                    {
                        if (length<11) break;
                        int h=bytes[p+3]*256+bytes[p+4], w=bytes[p+5]*256+bytes[p+6];
                        if (h<=0 || w<=0 || h>10000 || w>10000) break;
                        return (long)h*w;
                    }
                    p+=length;
                }
            }
            throw new RequestError(400,"Provide a valid JPEG screenshot or crop.");
        }

        static void ValidateSchema(object node)
        {
            var map=node as Dictionary<string,object>;
            if (map!=null)
            {
                foreach (var pair in map)
                {
                    if ((pair.Key=="$ref" || pair.Key=="$dynamicRef") &&
                        (!(pair.Value is string) || !((string)pair.Value).StartsWith("#",StringComparison.Ordinal)))
                        throw new RequestError(400,"External schema references are not supported.");
                    ValidateSchema(pair.Value);
                }
            }
            else if (node is object[]) foreach (var child in (object[])node) ValidateSchema(child);
        }

        static byte[] Vision(byte[] body)
        {
            var data=Parse(body);
            var model=Field(data,"model");
            var prompt=Field(data,"prompt");
            object raw;
            var schema=data.TryGetValue("schema",out raw)?raw as Dictionary<string,object>:null;
            var images=data.TryGetValue("images",out raw)?raw as object[]:null;
            if (!LocalName(model)) throw new RequestError(400,"Choose an installed local model. Cloud models are disabled.");
            if (string.IsNullOrWhiteSpace(prompt) || prompt.Length>16384) throw new RequestError(400,"Provide a shorter, non-empty vision prompt.");
            if (schema==null || Field(schema,"type")!="object" || !schema.ContainsKey("properties") ||
                !(schema["properties"] is Dictionary<string,object>) || Encode(schema).Length>128*1024)
                throw new RequestError(400,"A JSON object schema with properties is required.");
            ValidateSchema(schema);
            if (images==null || images.Length==0 || images.Length>6)
                throw new RequestError(400,"Supply one to six JPEG images.");
            if (!Inference.Wait(0)) throw new RequestError(429,"A screenshot is still being analyzed. Please wait.");
            try
            {
                if (images.Sum(img=>JpegPixels(img as string))>16000000)
                    throw new RequestError(413,"Crop or shrink the images to 16 megapixels combined.");
                // Recheck immediately before generation. No prompt or image is sent during model discovery.
                if (!Models(true).Contains(model) || !HasVision(Details(model)))
                    throw new RequestError(400,"Choose a local Ollama model that supports image input.");
                var serialized=Encode(new {model=model,prompt=prompt,images=images,format=schema,stream=false,think=false,keep_alive=0,
                                            options=new {temperature=0,seed=17,num_ctx=16384,num_predict=3200}});
                var response=Parse(OnDevice(Ollama+"generate",serialized,180000,2*MiB,null));
                var output=Field(response,"response");
                if (string.IsNullOrWhiteSpace(output) || Field(response,"done_reason")=="length" || IsRemote(response))
                    throw new RequestError(502,"The model did not return a complete local answer. Try a smaller crop.");
                Dictionary<string,object> result;
                try { result=Parse(Utf8.GetBytes(output)); }
                catch { throw new RequestError(502,"The model returned invalid structured data. Try another crop or use OCR."); }
                return Encode(new {result=result});
            }
            catch (RequestError) { throw; }
            catch (WebException error)
            {
                if (error.Response!=null) error.Response.Dispose();
                throw new RequestError(503,"Local analysis failed or timed out. Check Ollama and try a smaller crop.");
            }
            catch { throw new RequestError(503,"Could not analyze this screenshot locally. Check Ollama or use Windows OCR."); }
            finally { Inference.Release(); }
        }

        sealed class Progress
        {
            public readonly string state,model,message;
            public readonly int percent;
            public Progress(string state,string model,string message,int percent)
            {
                this.state=state; this.model=model; this.message=message;
                this.percent=Math.Max(0,Math.Min(100,percent));
            }
        }

        static volatile Progress pull=new Progress("idle","","",0);
        const string Compact="qwen3-vl:4b", Full="qwen3-vl:8b";
        static byte[] StartPull(byte[] body)
        {
            var args=body.Length==0?new Dictionary<string,object>():Parse(body);
            string model=args.ContainsKey("model")?Field(args,"model"):Compact;
            if ((model!=Compact && model!=Full) || args.Keys.Any(key=>key!="model"))
                throw new RequestError(400,"Choose Qwen3-VL 4B or 8B.");
            lock (PullLock)
            {
                if (pull.state=="pulling")
                {
                    if (pull.model!=model) throw new RequestError(409,"Another model download is already in progress.");
                    return Encode(new {ok=true});
                }
                pull=new Progress("pulling",model,"Contacting local Ollama…",0);
                Task.Run(()=>PullModel(model));
            }
            return Encode(new {ok=true});
        }

        static long ByteCount(Dictionary<string,object> entry,string key)
        {
            object number;
            if (!entry.TryGetValue(key,out number)) return 0;
            if (!(number is int || number is long) || Convert.ToInt64(number)<0) throw new InvalidDataException();
            return Convert.ToInt64(number);
        }

        // Each digest is a separate layer. Report layer progress rather than inferring the total file size.
        static void TrackPull(Stream input,string model)
        {
            using (var line=new MemoryStream())
            {
                var buffer=new byte[8192];
                string layer="";
                int number=0;
                while (true)
                {
                    int count=input.Read(buffer,0,buffer.Length);
                    // Process an unterminated final record exactly once at EOF.
                    for (int i=0;i<Math.Max(1,count);i++)
                    {
                        if (count>0 && buffer[i]==13) continue;
                        if (count>0 && buffer[i]!=10)
                        {
                            if (line.Length>=65536) throw new InvalidDataException();
                            line.WriteByte(buffer[i]);
                            continue;
                        }
                        if (line.Length==0) continue;
                        var progress=Parse(line.ToArray());
                        line.SetLength(0);
                        if (progress.ContainsKey("error")) throw new InvalidDataException();
                        var status=Field(progress,"status");
                        if (status=="success") return;
                        if (status=="pulling manifest") pull=new Progress("pulling",model,"Reading model manifest…",0);
                        else if (status=="verifying sha256 digest") pull=new Progress("pulling",model,"Verifying model…",99);
                        else if (status=="writing manifest") pull=new Progress("pulling",model,"Saving model…",99);
                        else if (status!=null && status.StartsWith("pulling ",StringComparison.Ordinal))
                        {
                            var digest=Field(progress,"digest");
                            long total=ByteCount(progress,"total"), completed=ByteCount(progress,"completed");
                            if (string.IsNullOrEmpty(digest) || total==0 || completed>total) continue;
                            if (layer!=digest) { layer=digest; number++; }
                            int percent=Math.Min(99,(int)(100.0*completed/total));
                            string label=string.Format(CultureInfo.CurrentCulture,"Layer {0} · {1:N0} of {2:N0} MiB",number,completed/(double)MiB,total/(double)MiB);
                            pull=new Progress("pulling",model,label,percent);
                        }
                    }
                    if (count==0) throw new EndOfStreamException();
                }
            }
        }

        static void PullModel(string model)
        {
            try
            {
                Models(true);
                OnDevice(Ollama+"pull",Encode(new {model=model,stream=true}),3600000,0,src=>TrackPull(src,model));
                pull=new Progress("pulling",model,"Checking local vision support…",99);
                if (!Models().Contains(model) || !HasVision(Details(model)))
                    throw new InvalidDataException();
                pull=new Progress("complete",model,"Local vision model is ready.",100);
            }
            catch (WebException e)
            {
                if (e.Response!=null) e.Response.Dispose();
                pull=new Progress("error",model,"Download unavailable. Start or update Ollama, check your connection and retry.",0);
            }
            catch
            {
                pull=new Progress("error",model,"Could not finish or verify the local model. Check Ollama, free space and your connection.",0);
            }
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
