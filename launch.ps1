# launch.ps1 — Zero-dependency Local HTTP Server + Dual-Monitor Auto-Placer for Couch Arcade

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Add-Type -AssemblyName System.Windows.Forms

# Win32 helper to snap P1 and P2 windows onto Monitor 1 and Monitor 2
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public class WinPlacer {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    public static IntPtr FindWindowContaining(string needle) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            StringBuilder sb = new StringBuilder(256);
            GetWindowText(hWnd, sb, sb.Capacity);
            string title = sb.ToString();
            if (title.IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0) {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static void PlaceAndMaximize(IntPtr hWnd, int x, int y, int w, int h) {
        if (hWnd == IntPtr.Zero) return;
        ShowWindow(hWnd, 9); // SW_RESTORE
        MoveWindow(hWnd, x, y, w, h, true);
        ShowWindow(hWnd, 3); // SW_MAXIMIZE
    }
}
"@

# Find a free port in 8765..8775
$listener = $null
$port = 8765
for ($p = 8765; $p -le 8775; $p++) {
    try {
        $l = New-Object System.Net.HttpListener
        $l.Prefixes.Add("http://127.0.0.1:$p/")
        $l.Start()
        $listener = $l
        $port = $p
        break
    } catch {
        if ($l) { try { $l.Close() } catch {} }
    }
}

if (-not $listener) {
    Write-Host "ERROR: Could not bind a local port (8765-8775)." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

$baseUrl = "http://127.0.0.1:$port"
Write-Host "==============================================" -ForegroundColor Cyan
Write-Host "  COUCH ARCADE - DUAL MONITOR SERVER RUNNING  " -ForegroundColor Cyan
Write-Host "  URL: $baseUrl" -ForegroundColor Green
Write-Host "  Keep this window open while playing!" -ForegroundColor Yellow
Write-Host "  Close this window when you are done." -ForegroundColor Gray
Write-Host "==============================================" -ForegroundColor Cyan

# Detect monitors
$screens = [System.Windows.Forms.Screen]::AllScreens
$primary = ($screens | Where-Object { $_.Primary } | Select-Object -First 1)
if (-not $primary) { $primary = $screens[0] }
$secondary = ($screens | Where-Object { -not $_.Primary } | Select-Object -First 1)

Write-Host "Detected $($screens.Count) monitor(s)." -ForegroundColor White
for ($si = 0; $si -lt $screens.Count; $si++) {
    $sc = $screens[$si]
    Write-Host "  Monitor $($si+1): $($sc.Bounds.Width)x$($sc.Bounds.Height) at ($($sc.Bounds.X),$($sc.Bounds.Y)) Primary=$($sc.Primary)" -ForegroundColor Gray
}

# Find Chrome or Edge
$browserCandidates = @(
    "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
$browser = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

$profileDir = Join-Path $env:TEMP "CouchArcadeBrowserProfile"
if (-not (Test-Path $profileDir)) { New-Item -ItemType Directory -Path $profileDir | Out-Null }

$mimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.ico'  = 'image/x-icon'
    '.ogg'  = 'audio/ogg'
    '.mp3'  = 'audio/mpeg'
    '.wav'  = 'audio/wav'
}

$b1 = $primary.WorkingArea
$b2 = if ($secondary) { $secondary.WorkingArea } else { $primary.WorkingArea }
$p1Url = "$baseUrl/?screen=p1"
$p2Url = "$baseUrl/?screen=p2"

function Launch-ArcadeWindow {
    param([string]$url, $area)
    if ($browser) {
        $common = "--user-data-dir=`"$profileDir`" --no-first-run --no-default-browser-check --new-window --app=`"$url`" --window-position=$($area.X),$($area.Y) --window-size=$($area.Width),$($area.Height)"
        Start-Process -FilePath $browser -ArgumentList $common
    } else {
        Start-Process $url
    }
}

# Launch P1 immediately
Launch-ArcadeWindow -url $p1Url -area $b1

$p2Launched = $false
$placedP1 = $false
$placedP2 = $false
$p1SnapUntil = [Environment]::TickCount + 12000
$p2SnapUntil = [Environment]::TickCount + 14000
$launchP2At = if ($secondary) { [Environment]::TickCount + 1300 } else { -1 }
$async = $null

try {
    while ($listener.IsListening) {
        $now = [Environment]::TickCount

        # Launch P2 directly from this interactive process once P1 has initialized the browser profile
        if ($secondary -and (-not $p2Launched) -and ($launchP2At -gt 0) -and ($now -ge $launchP2At)) {
            $p2Launched = $true
            Write-Host "Opening Player 2 window on Monitor 2..." -ForegroundColor Magenta
            Launch-ArcadeWindow -url $p2Url -area $b2
            $p2SnapUntil = $now + 10000
        }

        # Auto-snap P1 window onto Monitor 1
        if ((-not $placedP1) -and ($now -lt $p1SnapUntil)) {
            $h1 = [WinPlacer]::FindWindowContaining("Couch Arcade - P1")
            if ($h1 -ne [IntPtr]::Zero) {
                [WinPlacer]::PlaceAndMaximize($h1, $b1.X, $b1.Y, $b1.Width, $b1.Height)
                $placedP1 = $true
                Write-Host "Monitor 1 (P1 Screen) snapped!" -ForegroundColor Cyan
            }
        }

        # Auto-snap P2 window onto Monitor 2
        if ((-not $placedP2) -and ($now -lt $p2SnapUntil)) {
            $h2 = [WinPlacer]::FindWindowContaining("Couch Arcade - P2")
            if ($h2 -ne [IntPtr]::Zero) {
                [WinPlacer]::PlaceAndMaximize($h2, $b2.X, $b2.Y, $b2.Width, $b2.Height)
                $placedP2 = $true
                Write-Host "Monitor 2 (P2 Screen) snapped!" -ForegroundColor Magenta
            }
        }

        if ($null -eq $async) {
            $async = $listener.BeginGetContext($null, $null)
        }
        if (-not $async.AsyncWaitHandle.WaitOne(120)) {
            continue
        }

        $ctx = $listener.EndGetContext($async)
        $async = $null
        $req = $ctx.Request
        $res = $ctx.Response

        $path = $req.Url.AbsolutePath

        # Native API: Open or focus Player 2 window on Monitor 2
        if ($path -eq '/api/open-p2') {
            $existingP2 = [WinPlacer]::FindWindowContaining("Couch Arcade - P2")
            if ($existingP2 -ne [IntPtr]::Zero) {
                [WinPlacer]::PlaceAndMaximize($existingP2, $b2.X, $b2.Y, $b2.Width, $b2.Height)
                [WinPlacer]::SetForegroundWindow($existingP2) | Out-Null
                Write-Host "Brought existing P2 Screen to front." -ForegroundColor Magenta
            } else {
                Write-Host "Spawning P2 Screen via button request..." -ForegroundColor Magenta
                Launch-ArcadeWindow -url $p2Url -area $b2
                $placedP2 = $false
                $p2SnapUntil = [Environment]::TickCount + 10000
            }
            $res.ContentType = 'application/json'
            $body = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
            $res.ContentLength64 = $body.Length
            $res.OutputStream.Write($body, 0, $body.Length)
            $res.OutputStream.Close()
            continue
        }

        $rel = $path.TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
        $rel = $rel -replace '\.\.', ''
        $filePath = Join-Path $root ($rel -replace '/', '\')

        if ((Test-Path $filePath) -and -not (Get-Item $filePath).PSIsContainer) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
            $res.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
            $res.Headers.Add('Cache-Control', 'no-store')
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $res.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $res.OutputStream.Write($msg, 0, $msg.Length)
        }
        $res.OutputStream.Close()
    }
} finally {
    if ($listener) { try { $listener.Stop(); $listener.Close() } catch {} }
}
