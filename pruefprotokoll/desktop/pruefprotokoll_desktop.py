"""Desktop-Version der Prüfprotokoll-App (Windows-EXE).

Startet einen kleinen Webserver nur für diesen PC (127.0.0.1) mit dem statischen Export
der App (Ordner ``out`` bzw. in der EXE eingebettet) und öffnet ihn im Standardbrowser.
Ein kleines Fenster zeigt die Adresse; Schließen beendet den Server.

Die Adresse bleibt immer gleich (fester Port), damit Einstellungen, eigener API-Schlüssel,
eigene Messmittel und der Verlauf im Browser erhalten bleiben.

Aufruf:
    Pruefprotokoll.exe                 normal starten
    Pruefprotokoll.exe --selftest      Dateien und Server prüfen, Exit-Code 0 = in Ordnung
    python pruefprotokoll_desktop.py --web ../out --no-gui   ohne Fenster (Strg+C beendet)
"""

import argparse
import os
import re
import sys
import threading
import urllib.error
import urllib.request
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

APP_NAME = "Prüfprotokoll"
HOST = "127.0.0.1"
PORT = 47250
PING_PATH = "/__pruefprotokoll"

# Feste Typen: Windows liefert über die Registry teils falsche (z. B. .js als text/plain),
# dann verweigert der Browser die Skripte.
MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".map": "application/json",
    "": "application/octet-stream",
}


def web_root(explicit=None):
    """Ordner mit index.html: Argument, in der EXE eingebettet oder ../out neben dem Skript."""
    candidates = []
    if explicit:
        candidates.append(explicit)
    if getattr(sys, "frozen", False):
        candidates.append(os.path.join(getattr(sys, "_MEIPASS", ""), "web"))
        candidates.append(os.path.join(os.path.dirname(sys.executable), "web"))
    here = os.path.dirname(os.path.abspath(__file__))
    candidates += [os.path.join(here, "web"), os.path.join(here, "..", "out")]
    for c in candidates:
        if c and os.path.isfile(os.path.join(c, "index.html")):
            return os.path.abspath(c)
    raise SystemExit("App-Dateien nicht gefunden (index.html). Erst 'npm run build:static' ausführen.")


class Handler(SimpleHTTPRequestHandler):
    extensions_map = MIME_TYPES

    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        return MIME_TYPES.get(ext, MIME_TYPES[""])

    def do_GET(self):
        if self.path.split("?")[0] == PING_PATH:
            body = b"pruefprotokoll"
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def list_directory(self, path):  # keine Verzeichnislisten
        self.send_error(404)
        return None

    def send_error(self, code, message=None, explain=None):
        # 404 mit der Seite der App statt der englischen Standardmeldung
        page = os.path.join(self.directory, "404.html")
        if code == 404 and self.command == "GET" and os.path.isfile(page):
            with open(page, "rb") as f:
                body = f.read()
            self.send_response(404)
            self.send_header("Content-Type", MIME_TYPES[".html"])
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().send_error(code, message, explain)

    def end_headers(self):
        path = self.path.split("?")[0]
        if path.startswith("/_next/static/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format, *args):  # noqa: A002 – Signatur der Basisklasse
        pass


def make_server(root, port):
    handler = partial(Handler, directory=root)
    server = ThreadingHTTPServer((HOST, port), handler)
    server.daemon_threads = True
    return server


def already_running(port):
    try:
        with urllib.request.urlopen("http://%s:%d%s" % (HOST, port, PING_PATH), timeout=1.5) as r:
            return r.read() == b"pruefprotokoll"
    except Exception:
        return False


def selftest(root):
    """Startet den Server auf einem freien Port und lädt Startseite, Skripte und Manifest."""
    server = make_server(root, 0)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = "http://%s:%d" % (HOST, port)
    problems = []

    def get(path):
        with urllib.request.urlopen(base + path, timeout=10) as r:
            return r.status, r.headers.get("Content-Type", ""), r.read()

    try:
        status, ctype, html = get("/")
        if status != 200 or not ctype.startswith("text/html"):
            problems.append("Startseite: %s %s" % (status, ctype))
        scripts = re.findall(rb'src="(/_next/static/[^"]+\.js)"', html)
        if not scripts:
            problems.append("keine Skripte in index.html")
        for src in scripts[:5]:
            status, ctype, _ = get(src.decode())
            if status != 200 or "javascript" not in ctype:
                problems.append("%s: %s %s" % (src.decode(), status, ctype))
        for path, kind in (("/manifest.webmanifest", "manifest"), ("/sw.js", "javascript"),
                           ("/icons/icon-192.png", "image/png"), (PING_PATH, "text/plain")):
            status, ctype, _ = get(path)
            if status != 200 or kind not in ctype:
                problems.append("%s: %s %s" % (path, status, ctype))
        try:
            get("/gibt-es-nicht")
            problems.append("unbekannte Adresse liefert keinen 404")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                problems.append("unbekannte Adresse: %s" % e.code)
    except Exception as e:  # pragma: no cover – Fehlerausgabe
        problems.append("Fehler: %r" % (e,))
    finally:
        server.shutdown()
    for p in problems:
        print("FEHLER:", p)
    print("Selbsttest", "fehlgeschlagen" if problems else "in Ordnung", "–", root)
    return 1 if problems else 0


def run_gui(url, server):
    import tkinter as tk
    from tkinter import ttk

    win = tk.Tk()
    win.title(APP_NAME)
    win.resizable(False, False)
    try:
        icon = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), "app.ico")
        if getattr(sys, "frozen", False):
            icon = os.path.join(getattr(sys, "_MEIPASS", ""), "app.ico")
        if os.path.isfile(icon):
            win.iconbitmap(icon)
    except Exception:
        pass
    frame = ttk.Frame(win, padding=18)
    frame.pack(fill="both", expand=True)
    ttk.Label(frame, text=APP_NAME + " läuft", font=("Segoe UI", 14, "bold")).pack(anchor="w")
    ttk.Label(frame, text="Die App ist im Browser geöffnet unter:").pack(anchor="w", pady=(10, 0))
    ttk.Label(frame, text=url, font=("Consolas", 11)).pack(anchor="w")
    ttk.Label(
        frame,
        text="Dieses Fenster offen lassen, solange Sie mit der App arbeiten.\n"
        "Protokolle und Einstellungen bleiben im Browser gespeichert.",
        foreground="#555",
    ).pack(anchor="w", pady=(10, 14))
    buttons = ttk.Frame(frame)
    buttons.pack(fill="x")

    def close():
        threading.Thread(target=server.shutdown, daemon=True).start()
        win.destroy()

    ttk.Button(buttons, text="Im Browser öffnen", command=lambda: webbrowser.open(url)).pack(side="left")
    ttk.Button(buttons, text="Beenden", command=close).pack(side="right")
    win.protocol("WM_DELETE_WINDOW", close)
    win.mainloop()


def main(argv=None):
    parser = argparse.ArgumentParser(description="Prüfprotokoll – Desktop-Version")
    parser.add_argument("--web", help="Ordner mit den App-Dateien (Standard: eingebettet bzw. ../out)")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--no-gui", action="store_true", help="ohne Fenster, Strg+C beendet")
    parser.add_argument("--no-browser", action="store_true", help="Browser nicht öffnen")
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args(argv)

    root = web_root(args.web)
    if args.selftest:
        return selftest(root)

    url = "http://%s:%d/" % (HOST, args.port)
    if already_running(args.port):
        # zweiter Start: einfach die laufende Instanz im Browser zeigen
        if not args.no_browser:
            webbrowser.open(url)
        return 0
    try:
        server = make_server(root, args.port)
    except OSError as e:
        message = "Port %d ist belegt (%s). Bitte andere Programme schließen oder neu starten." % (args.port, e)
        if args.no_gui:
            print(message)
        else:
            try:
                from tkinter import messagebox

                messagebox.showerror(APP_NAME, message)
            except Exception:
                print(message)
        return 1

    threading.Thread(target=server.serve_forever, daemon=True).start()
    if not args.no_browser:
        webbrowser.open(url)
    if args.no_gui:
        print("%s läuft unter %s – Strg+C beendet." % (APP_NAME, url))
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            server.shutdown()
        return 0
    run_gui(url, server)
    return 0


if __name__ == "__main__":
    sys.exit(main())
