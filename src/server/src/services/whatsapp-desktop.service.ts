/**
 * whatsapp-desktop.service.ts
 *
 * Sends a message + attachments to a chat in WhatsApp Desktop (Windows) with no manual steps.
 *
 * WhatsApp Desktop has no API for attachments, so this drives the real app the way a person would:
 *   1. open the chat through the whatsapp:// protocol (text is pre-filled in the composer)
 *   2. confirm the number is on WhatsApp (the app shows an "invalid" dialog if it is not)
 *   3. put the files on the clipboard, paste, and press Enter on the attachment preview
 *   4. look for the file name in the chat to confirm it was sent
 *
 * Safety: keystrokes are only sent while WhatsApp is verifiably the foreground window.
 * If focus cannot be taken or is lost, the job stops and reports it instead of typing elsewhere.
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

export type WhatsAppSendStatus =
  | 'sent'               // attachments found in the chat after sending
  | 'sent_unverified'    // keys were sent but the file name could not be seen in the chat
  | 'not_on_whatsapp'    // WhatsApp rejected the number; nothing was sent
  | 'app_not_found'      // WhatsApp Desktop window never appeared
  | 'focus_failed'       // could not bring WhatsApp to the front; nothing was sent
  | 'unsupported'        // not Windows
  | 'busy'               // another send is in progress
  | 'error'

export interface WhatsAppSendResult { status: WhatsAppSendStatus; message: string }

export interface WhatsAppSendJob {
  /** Digits only, with country code (e.g. 919876543210) */
  phone: string
  text: string
  files: { name: string; data: Buffer }[]
}

const SAFE_NAME = /[^A-Za-z0-9._-]+/g

const PS_SCRIPT = String.raw`
param([Parameter(Mandatory=$true)][string]$Job)
$ErrorActionPreference = 'Stop'
$j = Get-Content -Raw -LiteralPath $Job -Encoding UTF8 | ConvertFrom-Json

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$helperSource = @'
using System;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows.Automation;

public static class WaWin {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}

public static class WaUia {
  public static AutomationElement FindWhatsApp() {
    var root = AutomationElement.RootElement;
    var cond = new PropertyCondition(AutomationElement.NameProperty, "WhatsApp");
    return root.FindFirst(TreeScope.Children, cond);
  }

  public static bool HasText(AutomationElement win, string pattern) {
    if (win == null || string.IsNullOrEmpty(pattern)) return false;
    try {
      var rx = new Regex(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
      var all = win.FindAll(TreeScope.Descendants, Condition.TrueCondition);
      for (int i = 0; i < all.Count; i++) {
        try {
          var name = all[i].Current.Name;
          if (!string.IsNullOrEmpty(name) && rx.IsMatch(name)) return true;
        } catch {}
      }
    } catch {}
    return false;
  }

  public static bool HasComposerSnippet(AutomationElement win, string snippet) {
    if (win == null || string.IsNullOrEmpty(snippet)) return false;
    try {
      var cond = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit);
      var edits = win.FindAll(TreeScope.Descendants, cond);
      for (int i = 0; i < edits.Count; i++) {
        var el = edits[i];
        try {
          var name = el.Current.Name;
          if (!string.IsNullOrEmpty(name) && name.IndexOf(snippet, StringComparison.OrdinalIgnoreCase) >= 0) return true;
        } catch {}
        try {
          object pat;
          if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat)) {
            var val = ((ValuePattern)pat).Current.Value;
            if (!string.IsNullOrEmpty(val) && val.IndexOf(snippet, StringComparison.OrdinalIgnoreCase) >= 0) return true;
          }
        } catch {}
      }
    } catch {}
    return false;
  }
}
'@

$dllPath = $j.helperDll
$loaded = $false
if ($dllPath -and (Test-Path -LiteralPath $dllPath)) {
  try {
    Add-Type -Path $dllPath
    $loaded = $true
  } catch {
    try { Remove-Item -LiteralPath $dllPath -Force -ErrorAction SilentlyContinue } catch {}
  }
}
if (-not $loaded) {
  $refs = @(
    [System.Windows.Automation.AutomationElement].Assembly.Location,
    [System.Windows.Automation.ControlType].Assembly.Location
  )
  if ($dllPath) {
    try {
      Add-Type -TypeDefinition $helperSource -ReferencedAssemblies $refs -OutputAssembly $dllPath
      Add-Type -Path $dllPath
      $loaded = $true
    } catch {}
  }
  if (-not $loaded) {
    Add-Type -TypeDefinition $helperSource -ReferencedAssemblies $refs
  }
}

function Finish($status, $message) {
  (@{ status = $status; message = $message } | ConvertTo-Json -Compress)
  exit 0
}

function Focus-WhatsApp($win) {
  $h = [IntPtr]$win.Current.NativeWindowHandle
  if ([WaWin]::IsIconic($h)) { [void][WaWin]::ShowWindow($h, 9) }
  # A synthetic Alt tap lets SetForegroundWindow succeed when Windows would otherwise block it.
  [WaWin]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [WaWin]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  [void][WaWin]::SetForegroundWindow($h)
  for ($i = 0; $i -lt 12; $i++) {
    if ([WaWin]::GetForegroundWindow() -eq $h) { return $true }
    Start-Sleep -Milliseconds 80
  }
  return $false
}

# 1. Put files on clipboard early & open the chat (text pre-filled, not sent)
Set-Clipboard -Path @($j.files)
$wasRunning = ($null -ne [WaUia]::FindWhatsApp())
Start-Process -FilePath $j.uri

# 2. Wait for the WhatsApp window
$win = $null
for ($i = 0; $i -lt 60 -and -not $win; $i++) { $win = [WaUia]::FindWhatsApp(); if (-not $win) { Start-Sleep -Milliseconds 200 } }
if (-not $win) { Finish 'app_not_found' 'WhatsApp Desktop did not open. Check that it is installed and signed in.' }

$openDelayMs = [int]$j.coldOpenDelayMs
$checkBudgetMs = [int]$j.coldCheckMs
if ($wasRunning) {
  $openDelayMs = [int]$j.warmOpenDelayMs
  $checkBudgetMs = [int]$j.warmCheckMs
}
Start-Sleep -Milliseconds $openDelayMs

# 3. Number check with early exit as soon as the chat composer is populated
$minWaitUntil = (Get-Date).AddMilliseconds(250)
$deadline = (Get-Date).AddMilliseconds($checkBudgetMs)
while ((Get-Date) -lt $deadline) {
  $win = [WaUia]::FindWhatsApp()
  if ($win -and [WaUia]::HasText($win, 'invalid|not on WhatsApp|isn.t on WhatsApp|not registered')) {
    Finish 'not_on_whatsapp' 'This phone number is not on WhatsApp.'
  }
  if ((Get-Date) -ge $minWaitUntil -and $j.composerSnippet -and $win -and [WaUia]::HasComposerSnippet($win, $j.composerSnippet)) {
    break
  }
  Start-Sleep -Milliseconds 150
}

# 4. Focus and paste; poll until the attachment preview renders
$win = [WaUia]::FindWhatsApp()
if (-not $win) { Finish 'app_not_found' 'WhatsApp window closed unexpectedly.' }
if (-not (Focus-WhatsApp $win)) { Finish 'focus_failed' 'Could not bring WhatsApp to the front. Nothing was sent.' }

Start-Sleep -Milliseconds 100
if ([WaWin]::GetForegroundWindow() -ne [IntPtr]$win.Current.NativeWindowHandle) { Finish 'focus_failed' 'WhatsApp lost focus before pasting. Nothing was sent.' }
[System.Windows.Forms.SendKeys]::SendWait('^v')

$firstName = [System.IO.Path]::GetFileName($j.files[0])
$firstFullEscaped = [regex]::Escape($firstName)
$firstStemEscaped = [regex]::Escape([System.IO.Path]::GetFileNameWithoutExtension($j.files[0]))
Start-Sleep -Milliseconds 400
$pasteDeadline = (Get-Date).AddMilliseconds([int]$j.pasteMaxDelayMs)
while ((Get-Date) -lt $pasteDeadline) {
  if ([WaUia]::HasText($win, $firstFullEscaped)) {
    Start-Sleep -Milliseconds 150
    break
  }
  Start-Sleep -Milliseconds 120
}

# 5. Send from the attachment preview, then flush any text left in the composer
if ([WaWin]::GetForegroundWindow() -ne [IntPtr]$win.Current.NativeWindowHandle) { Finish 'focus_failed' 'WhatsApp lost focus before sending. Check the chat.' }
[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
Start-Sleep -Milliseconds 550
if ([WaWin]::GetForegroundWindow() -eq [IntPtr]$win.Current.NativeWindowHandle) { [System.Windows.Forms.SendKeys]::SendWait('{ENTER}') }

# 6. Verify: the first file's name should now be visible in the chat
$deadline = (Get-Date).AddSeconds(6)
while ((Get-Date) -lt $deadline) {
  $win = [WaUia]::FindWhatsApp()
  if ($win -and ([WaUia]::HasText($win, $firstStemEscaped))) { Finish 'sent' 'Sent to WhatsApp.' }
  Start-Sleep -Milliseconds 200
}
Finish 'sent_unverified' 'Keys were sent, but the file could not be confirmed in the chat. Please check it.'
`

let busy = false

const HELPER_DLL_PATH = path.join(os.tmpdir(), 'apexbill-wa-helper-v1.dll')

export function whatsappDesktopSupported(): boolean {
  return process.platform === 'win32'
}

function extractComposerSnippet(text: string): string {
  const clean = (text || '').trim()
  if (!clean) return ''
  // Prefer a document number token like INV-2026-0001 or QT-2026-0001; otherwise first non-empty line prefix
  const docToken = clean.match(/[A-Z]{2,}-\d[\w-]*/)
  if (docToken) return docToken[0]
  const firstLine = clean.split(/\r?\n/).find(l => l.trim().length > 0)?.trim() || clean
  return firstLine.slice(0, 18)
}

export async function sendViaWhatsAppDesktop(job: WhatsAppSendJob): Promise<WhatsAppSendResult> {
  if (!whatsappDesktopSupported()) {
    return { status: 'unsupported', message: 'Automatic WhatsApp sending needs ApexBill running on Windows.' }
  }
  if (busy) return { status: 'busy', message: 'Another WhatsApp message is being sent. Try again in a moment.' }
  busy = true

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbill-wa-'))
  try {
    const filePaths: string[] = []
    for (const f of job.files) {
      const safe = path.basename(f.name).replace(SAFE_NAME, '_') || `file-${randomUUID()}`
      const p = path.join(dir, safe)
      fs.writeFileSync(p, f.data)
      filePaths.push(p)
    }

    const uri = `whatsapp://send?phone=${job.phone}&text=${encodeURIComponent(job.text)}`
    const jobPath = path.join(dir, 'job.json')
    const scriptPath = path.join(dir, 'send.ps1')
    // UTF-8 with BOM so Windows PowerShell 5.1 reads non-ASCII (₹, emoji) correctly
    fs.writeFileSync(jobPath, '\uFEFF' + JSON.stringify({
      uri,
      files: filePaths,
      helperDll: HELPER_DLL_PATH,
      composerSnippet: extractComposerSnippet(job.text),
      warmOpenDelayMs: 350,
      coldOpenDelayMs: 1200,
      warmCheckMs: 1800,
      coldCheckMs: 3000,
      pasteMaxDelayMs: 1000 + 350 * filePaths.length,
    }), 'utf8')
    fs.writeFileSync(scriptPath, '\uFEFF' + PS_SCRIPT, 'utf8')

    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Job', jobPath],
        { timeout: 90_000, windowsHide: true, maxBuffer: 1024 * 1024 },
        (err, out, errOut) => (err ? reject(new Error((errOut || err.message).toString().trim())) : resolve(out.toString())),
      )
    })

    const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() || ''
    const parsed = JSON.parse(line) as WhatsAppSendResult
    return parsed
  } catch (e: any) {
    return { status: 'error', message: `Automatic send failed: ${e?.message || e}` }
  } finally {
    busy = false
    // Give WhatsApp a moment to release the pasted files before removing them
    setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }) } catch {} }, 60_000).unref()
  }
}
