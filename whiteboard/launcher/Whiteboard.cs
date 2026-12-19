using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Threading;

class Whiteboard {
    [STAThread]
    static void Main() {
        bool first;
        using (var single = new Mutex(true, @"Local\WhiteboardDevLauncher", out first)) {
            if (!first) {
                MessageBox.Show("Whiteboard is already starting or open.", "Whiteboard");
                return;
            }
            try {
                var root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".."));
                var node = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
                var start = new ProcessStartInfo(node, "launcher/start.mjs") {
                    WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
                    RedirectStandardError = true
                };
                using (var child = Process.Start(start)) {
                    var errors = child.StandardError.ReadToEnd();
                    child.WaitForExit();
                    if (child.ExitCode != 0) throw new Exception(errors.Length > 0 ? errors.Substring(0, Math.Min(900, errors.Length)) : "The editor closed unexpectedly.");
                }
            } catch (Exception e) {
                MessageBox.Show(e.Message, "Whiteboard", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
