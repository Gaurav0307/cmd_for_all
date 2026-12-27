'use strict';

// Additional clear, real-world examples merged into existing Beginner & Intermediate commands
// so every single command offers 3+ practical examples with simulated output.
module.exports = {
  // ── Beginner ──────────────────────────────────────────────────────────
  help: [
    {
      title: 'Use the universal /? flag on external tools',
      command: 'robocopy /?',
      output: 'ROBOCOPY     ::     Robust File Copy for Windows\n  Usage :: ROBOCOPY source destination [file [file]...] [options]',
      explanation: 'External tools like `robocopy`, `netsh`, and `git` always document their flags with `/?`.',
    },
  ],
  cls: [
    {
      title: 'Clear the screen before running a fresh check',
      command: 'cls && dir',
      output: '(screen cleared)\n Directory of C:\\Users\\Learner\nnotes.txt   todo.txt',
      explanation: 'Chaining `cls &&` gives you clean, distraction-free output at the top of the window.',
    },
    {
      title: 'Clear between sections of a batch menu',
      command: '@echo off\ncls\necho === SYSTEM TOOLKIT ===',
      output: '=== SYSTEM TOOLKIT ===',
      explanation: 'Makes interactive `.bat` menus look neat and easy to read.',
    },
  ],
  mkdir: [
    {
      title: 'Create several sibling folders at once',
      command: 'md css js img docs',
      output: '(creates 4 folders inside current directory)',
      explanation: 'The short alias `md` accepts multiple space-separated folder names in one line.',
    },
  ],
  rmdir: [
    {
      title: 'Silently delete a temporary folder tree in scripts',
      command: 'rd /s /q dist',
      output: '(removes dist and all contents with no prompt)',
      explanation: 'Common in build scripts to wipe old output before creating a fresh build.',
    },
  ],
  copy: [
    {
      title: 'Copy all JPG photos to a backup folder',
      command: 'copy *.jpg D:\\PhotosBackup\\',
      output: 'img1.jpg\nimg2.jpg\n        2 file(s) copied.',
      explanation: 'Wildcards copy matching files while leaving subfolders untouched.',
    },
  ],
  move: [
    {
      title: 'Overwrite an existing destination file silently',
      command: 'move /y draft.txt final\\draft.txt',
      output: '        1 file(s) moved.',
      explanation: '`/y` skips confirmation prompts when running automated cleanup scripts.',
    },
  ],
  ren: [
    {
      title: 'Rename a folder containing spaces',
      command: 'ren "Old Project" "New Project"',
      output: '(folder renamed in place)',
      explanation: 'Double quotes keep names with spaces grouped as single arguments.',
    },
  ],
  del: [
    {
      title: 'Force-delete a read-only file',
      command: 'del /f locked_readonly.txt',
      output: '(read-only file deleted)',
      explanation: 'Normal `del` refuses read-only files unless you pass `/f`.',
    },
  ],
  type: [
    {
      title: 'Combine two text files into a new file',
      command: 'type header.txt body.txt > full.txt',
      output: '(writes both files sequentially into full.txt)',
      explanation: 'Redirection `>` captures the combined output into a third file.',
    },
  ],
  echo: [
    {
      title: 'Append a timestamped entry to a log',
      command: 'echo [%DATE% %TIME%] Job finished >> job.log',
      output: '(appends line to end of job.log)',
      explanation: 'Using `>>` preserves all earlier entries in the log file.',
    },
  ],
  tree: [
    {
      title: 'Export a folder tree to a text file',
      command: 'tree /f /a > structure.txt',
      output: '(saves full ASCII directory map into structure.txt)',
      explanation: 'Great for sharing project layouts in tickets or documentation.',
    },
    {
      title: 'Inspect only folders inside a specific path',
      command: 'tree C:\\Users\\Learner\\Documents',
      output: 'C:\\USERS\\LEARNER\\DOCUMENTS\n+---Projects\n\\---Reports',
      explanation: 'Omitting `/f` keeps large directory trees concise and readable.',
    },
  ],
  exit: [
    {
      title: 'Return success code 0 explicitly from a script',
      command: 'exit /b 0',
      output: '(exits script with %ERRORLEVEL% = 0)',
      explanation: 'Signals clean completion to calling scripts without closing CMD.',
    },
    {
      title: 'Close the current Command Prompt window',
      command: 'exit',
      output: '(terminal window closes)',
      explanation: 'When run interactively, `exit` terminates the CMD session immediately.',
    },
  ],
  ver: [
    {
      title: 'Save Windows version into a diagnostic file',
      command: 'ver > sys_ver.txt',
      output: '(writes OS version string to sys_ver.txt)',
      explanation: 'Useful when collecting quick machine info from scripts.',
    },
    {
      title: 'Capture version inside a batch variable',
      command: 'for /f "tokens=*" %v in (\'ver\') do @echo Running: %v',
      output: 'Running: Microsoft Windows [Version 10.0.26100.2894]',
      explanation: 'Combines `ver` with `for /f` to parse the build string cleanly.',
    },
  ],
  date: [
    {
      title: 'Log the current date to a file without pausing',
      command: 'date /t >> daily.log',
      output: '(appends "27-12-2026" to daily.log)',
      explanation: '`/t` guarantees the script never stops waiting for input.',
    },
    {
      title: 'Read date via the built-in %DATE% variable',
      command: 'echo Today is %DATE%',
      output: 'Today is 27-12-2026',
      explanation: 'Fastest way to stamp messages or backup filenames.',
    },
  ],
  time: [
    {
      title: 'Write current time into a log file',
      command: 'time /t >> daily.log',
      output: '(appends "10:30 AM" to daily.log)',
      explanation: 'Pair with `date /t` to timestamp script milestones.',
    },
    {
      title: 'Print high-precision time with milliseconds',
      command: 'echo Start: %TIME%',
      output: 'Start: 10:30:14.28',
      explanation: 'Useful for quick before/after benchmarking inside batch scripts.',
    },
  ],
  whoami: [
    {
      title: 'Display username and Security Identifier (SID)',
      command: 'whoami /user',
      output: 'USER INFORMATION\nUser Name          SID\ndesktop-pc\\learner S-1-5-21-123456-1001',
      explanation: 'Helpful when troubleshooting Registry `HKEY_USERS\\<SID>` entries or file ownership.',
    },
  ],
  hostname: [
    {
      title: 'Copy computer name straight to clipboard',
      command: 'hostname | clip',
      output: '(copied DESKTOP-CMDFORALL to clipboard)',
      explanation: 'Ready to paste into Remote Desktop or IT support tickets.',
    },
    {
      title: 'Compare hostname with %COMPUTERNAME%',
      command: 'echo %COMPUTERNAME%',
      output: 'DESKTOP-CMDFORALL',
      explanation: 'The built-in variable works immediately without spawning `hostname.exe`.',
    },
  ],
  color: [
    {
      title: 'High-contrast dark-blue terminal with bright white text',
      command: 'color 1f',
      output: '(switches to classic PowerShell-blue background with white text)',
      explanation: '1 is blue background and F is bright white foreground.',
    },
  ],
  title: [
    {
      title: 'Include the current username in the title bar',
      command: 'title CMD - %USERNAME%@%COMPUTERNAME%',
      output: '(window title shows CMD - Learner@DESKTOP-CMDFORALL)',
      explanation: 'Makes it unmistakable which PC or user session a window belongs to.',
    },
    {
      title: 'Show which script is currently running',
      command: 'title Running Daily Backup...',
      output: '(updates taskbar label while script runs)',
      explanation: 'Helps users monitor background batch jobs from the taskbar.',
    },
  ],
  pause: [
    {
      title: 'Show a custom pause prompt message',
      command: 'echo Done! Press Enter to close... && pause >nul',
      output: 'Done! Press Enter to close...',
      explanation: 'Hides the default text by redirecting `pause` output to `nul`.',
    },
    {
      title: 'Pause only when an error occurred',
      command: 'my_script.bat || pause',
      output: '(pauses only if my_script.bat returned a non-zero exit code)',
      explanation: 'Cleanly auto-closes on success while keeping errors visible to read.',
    },
  ],
  rem: [
    {
      title: 'Use :: shorthand outside code blocks',
      command: ':: Clean up temp files older than 7 days',
      output: '(ignored by CMD)',
      explanation: 'Popular concise comment style at the top level of batch scripts.',
    },
    {
      title: 'Add a clean header banner in scripts',
      command: 'rem ================================\nrem  Author: Team IT\nrem  Purpose: Weekly log archive\nrem ================================',
      output: '(ignored during execution)',
      explanation: 'Improves readability for teammates maintaining your scripts.',
    },
  ],
  more: [
    {
      title: 'Start reading a log file from line 50',
      command: 'more +50 server.log',
      output: '(displays server.log starting at line 50)',
      explanation: 'Skips verbose startup headers at the top of long logs.',
    },
    {
      title: 'Clear the screen before each page',
      command: 'more /c readme.txt',
      output: '(clears screen cleanly between pages)',
      explanation: 'Improves legibility when paging through long documentation files.',
    },
  ],
  path: [
    {
      title: 'Print each PATH entry on its own line',
      command: 'echo %PATH:;=&echo.%',
      output: 'C:\\Windows\\system32\nC:\\Windows\nC:\\Program Files\\nodejs\\',
      explanation: 'Much easier to read and spot duplicate or broken folders.',
    },
  ],
  vol: [
    {
      title: 'Check serial number of an external drive D:',
      command: 'vol D:',
      output: ' Volume in drive D is BACKUP_USB\n Volume Serial Number is 8C21-F903',
      explanation: 'Helps batch scripts confirm the right USB stick is plugged in.',
    },
    {
      title: 'Check current drive volume without specifying letter',
      command: 'vol',
      output: ' Volume in drive C is Windows\n Volume Serial Number is 4A9F-2C1B',
      explanation: 'Defaults to whichever drive your prompt is currently on.',
    },
  ],
  prompt: [
    {
      title: 'Minimal clean prompt for screenshots',
      command: 'prompt CMD$G ',
      output: 'CMD> ',
      explanation: 'Hides long personal folder paths when sharing terminal output.',
    },
    {
      title: 'Restore the default Windows path prompt',
      command: 'prompt',
      output: 'C:\\Users\\Learner>',
      explanation: 'Passing no arguments resets back to `$P$G`.',
    },
  ],
  pushd: [
    {
      title: 'Jump to a network share directly as a temp drive',
      command: 'pushd \\\\Server\\Shared\\Logs',
      output: 'Z:\\Logs>',
      explanation: 'CMD automatically maps the UNC share to a temporary drive letter until you run `popd`.',
    },
    {
      title: 'Jump into script’s own folder reliably',
      command: 'pushd "%~dp0"',
      output: '(working directory set to the .bat file’s folder)',
      explanation: 'Essential idiom so scripts find sibling files even when run as Administrator.',
    },
  ],

  // ── Intermediate ──────────────────────────────────────────────────────
  xcopy: [
    {
      title: 'Dry-run preview before copying',
      command: 'xcopy C:\\Docs D:\\Backup /e /i /l',
      output: 'C:\\Docs\\notes.txt\nC:\\Docs\\report.pdf\n2 File(s)',
      explanation: '`/l` lists every file that would be copied without writing anything.',
    },
    {
      title: 'Copy only files modified newer than destination',
      command: 'xcopy C:\\Docs D:\\Backup /e /d /y',
      output: '1 File(s) copied',
      explanation: 'Great for quick incremental updates.',
    },
  ],
  robocopy: [
    {
      title: 'Dry-run preview of a mirror sync',
      command: 'robocopy C:\\Photos D:\\PhotosBackup /mir /l',
      output: '   *EXTRA File      D:\\PhotosBackup\\old.jpg\n   New File         C:\\Photos\\today.jpg',
      explanation: 'Always run `/l` before `/mir` so you see any destination files slated for deletion.',
    },
    {
      title: 'Save a full backup report to a log file',
      command: 'robocopy C:\\Docs D:\\Backup /e /r:2 /w:3 /log+:backup.log /np',
      output: ' Log File : C:\\Users\\Learner\\backup.log',
      explanation: '`/np` hides noisy percentage spam and `/log+:` appends to the log.',
    },
  ],
  find: [
    {
      title: 'Show matching lines with line numbers',
      command: 'find /i /n "timeout" app.log',
      output: '---------- APP.LOG\n[3][ERROR] Connection timeout to upstream',
      explanation: 'Pinpoints exact line locations inside plain-text logs.',
    },
    {
      title: 'Hide lines that contain INFO messages',
      command: 'type app.log | find /v "[INFO]"',
      output: '[WARN] Cache miss\n[ERROR] Connection timeout',
      explanation: '`/v` inverts matching so warnings and errors stand out immediately.',
    },
  ],
  findstr: [
    {
      title: 'List only filenames containing a keyword',
      command: 'findstr /s /m /i "API_KEY" *.env *.json',
      output: 'backend\\.env\nconfig\\settings.json',
      explanation: 'Quick security audit to find where credentials or secrets appear.',
    },
  ],
  sort: [
    {
      title: 'Sort lines in reverse order (Z to A)',
      command: 'sort /r names.txt',
      output: 'Zara\nLiam\nBrian\nAlice',
      explanation: '`/r` flips sort direction from descending Z–A.',
    },
    {
      title: 'Save sorted output straight to a new file',
      command: 'sort /unique names.txt /o sorted_names.txt',
      output: '(writes deduplicated sorted list to sorted_names.txt)',
      explanation: '`/o` safely handles overwriting even if input and output share the same filename.',
    },
  ],
  fc: [
    {
      title: 'Ignore whitespace differences when comparing code',
      command: 'fc /w old.js new.js',
      output: 'FC: no differences encountered',
      explanation: '`/w` collapses tabs and extra spaces so only real edits appear.',
    },
    {
      title: 'Verify two binary files match byte-for-byte',
      command: 'fc /b copy1.iso copy2.iso',
      output: 'FC: no differences encountered',
      explanation: 'Confirms a copied archive or installer is completely intact.',
    },
  ],
  comp: [
    {
      title: 'Show differing bytes in decimal format',
      command: 'comp /d /m a.bin b.bin',
      output: 'Compare error at OFFSET 14\nfile1 = 65\nfile2 = 66',
      explanation: 'Helps inspect exact binary offsets where two files diverge.',
    },
    {
      title: 'Compare only the first 100 lines of large files',
      command: 'comp /n=100 /a /m log1.txt log2.txt',
      output: 'Files compare OK',
      explanation: 'Saves time when verifying matching headers in multi-gigabyte logs.',
    },
  ],
  attrib: [
    {
      title: 'Protect a file as read-only',
      command: 'attrib +r important.txt',
      output: '(read-only flag enabled)',
      explanation: 'Prevents accidental deletion or overwriting.',
    },
    {
      title: 'List attributes of every file in current folder',
      command: 'attrib',
      output: 'A  SHR     C:\\Users\\Learner\\.gitignore\nA          C:\\Users\\Learner\\notes.txt',
      explanation: 'Reveals A (Archive), R (Read-only), H (Hidden), and S (System) flags at a glance.',
    },
  ],
  where: [
    {
      title: 'Show size and date of all matching executables',
      command: 'where /t python',
      output: '  101,408  12-10-2026  09:12  C:\\Python312\\python.exe',
      explanation: 'Helps identify outdated installs lingering on your system.',
    },
  ],
  set: [
    {
      title: 'Ask the user for input in a batch script',
      command: 'set /p NAME=Enter your name: && echo Hi %NAME%!',
      output: 'Enter your name: Alex\nHi Alex!',
      explanation: '`/p` reads a line of interactive text directly into a variable.',
    },
  ],
  setx: [
    {
      title: 'Set a system-wide variable for all users (Admin)',
      command: 'setx NODE_ENV "production" /m',
      output: 'SUCCESS: Specified value was saved.',
      explanation: 'Adding `/m` writes to HKLM so services and every user account see the variable.',
    },
    {
      title: 'Remove a user environment variable using reg delete',
      command: 'reg delete HKCU\\Environment /v APP_ENV /f',
      output: 'The operation completed successfully.',
      explanation: '`setx` cannot delete variables cleanly—remove them via `reg delete` or System Properties.',
    },
  ],
  ipconfig: [
    {
      title: 'Renew DHCP IP address after router changes',
      command: 'ipconfig /release && ipconfig /renew',
      output: 'IPv4 Address. . . . . . . . . . . : 192.168.1.38',
      explanation: 'Drops the old IP lease and requests a fresh one from the DHCP server.',
    },
  ],
  ping: [
    {
      title: 'Continuously monitor connection stability',
      command: 'ping -t 1.1.1.1',
      output: 'Reply from 1.1.1.1: bytes=32 time=14ms TTL=57\n(press Ctrl+C to stop and view summary)',
      explanation: 'Press `Ctrl+Break` to print running stats without stopping the ping.',
    },
    {
      title: 'Resolve an IPv4 address using a custom packet size',
      command: 'ping -4 -l 1400 -n 2 8.8.8.8',
      output: 'Reply from 8.8.8.8: bytes=1400 time=21ms TTL=117',
      explanation: 'Helps detect MTU fragmentation problems on VPNs.',
    },
  ],
  tracert: [
    {
      title: 'Limit trace to the first 10 router hops',
      command: 'tracert -d -h 10 example.com',
      output: '  1   1 ms   1 ms   1 ms  192.168.1.1\n  2   9 ms   8 ms   9 ms  10.24.0.1',
      explanation: 'Finishes quickly when you only want to inspect local ISP routing.',
    },
    {
      title: 'Save a route trace for your ISP support ticket',
      command: 'tracert -d 8.8.8.8 > route_debug.txt',
      output: '(writes full hop list into route_debug.txt)',
      explanation: 'Provides concrete evidence of where latency spikes begin.',
    },
  ],
  nslookup: [
    {
      title: 'Look up TXT verification records (SPF/DKIM)',
      command: 'nslookup -type=TXT example.com',
      output: 'example.com\ttext = "v=spf1 -all"',
      explanation: 'Essential when setting up custom domain email or SSL validation.',
    },
    {
      title: 'Reverse DNS lookup from an IP address',
      command: 'nslookup 8.8.8.8',
      output: 'Name:    dns.google\nAddress:  8.8.8.8',
      explanation: 'Discovers the registered hostname behind an IP address.',
    },
  ],
  netstat: [
    {
      title: 'See which executable owns every active connection (Admin)',
      command: 'netstat -abno',
      output: '  TCP  192.168.1.24:51240  142.250.190.78:443  ESTABLISHED  8840\n [chrome.exe]',
      explanation: 'Quick security audit to spot unexpected outbound traffic.',
    },
    {
      title: 'List only UDP listening sockets',
      command: 'netstat -anu',
      output: '  UDP    0.0.0.0:5353    *:*',
      explanation: 'Filters noise when checking DNS, DHCP, or game server UDP ports.',
    },
  ],
  arp: [
    {
      title: 'Check ARP entry for a specific IP',
      command: 'arp -a 192.168.1.1',
      output: '  192.168.1.1   aa-bb-cc-dd-ee-01   dynamic',
      explanation: 'Confirms your router’s hardware MAC address.',
    },
    {
      title: 'Flush the ARP cache (Admin)',
      command: 'arp -d *',
      output: '(clears cached IP-to-MAC mappings)',
      explanation: 'Fixes LAN reachability after swapping a router or replacing a network card.',
    },
  ],
  getmac: [
    {
      title: 'Export MAC addresses as CSV for IT inventory',
      command: 'getmac /v /fo csv > mac_list.csv',
      output: '(writes clean CSV table to mac_list.csv)',
      explanation: 'Easy to merge across dozens of office computers.',
    },
    {
      title: 'Display compact table without headers',
      command: 'getmac /nh',
      output: '3C-52-82-11-AA-04   \\Device\\Tcpip_{...}',
      explanation: '`/nh` strips column headers for simpler script parsing.',
    },
  ],
  systeminfo: [
    {
      title: 'List installed hotfixes/updates only',
      command: 'systeminfo | findstr /i "KB"',
      output: '                           [01]: KB5048667\n                           [02]: KB5049981',
      explanation: 'Verifies whether a specific Windows security patch is installed.',
    },
    {
      title: 'Export system specs as CSV',
      command: 'systeminfo /fo csv > specs.csv',
      output: '(saves machine specs as CSV)',
      explanation: 'Convenient for documenting hardware across a team.',
    },
  ],
  tasklist: [
    {
      title: 'Show Windows services hosted inside svchost.exe',
      command: 'tasklist /svc /fi "imagename eq svchost.exe"',
      output: 'svchost.exe   1120   Dnscache\nsvchost.exe   1488   AudioSrv',
      explanation: 'Explains why multiple `svchost.exe` entries appear in Task Manager.',
    },
    {
      title: 'Find processes using more than 200 MB of RAM',
      command: 'tasklist /fi "memusage gt 200000"',
      output: 'browser.exe   8840   Console   318,440 K',
      explanation: 'Quickly catches memory-hungry background apps.',
    },
  ],
  taskkill: [
    {
      title: 'Kill the process occupying a specific PID',
      command: 'taskkill /pid 12480 /f',
      output: 'SUCCESS: The process with PID 12480 has been terminated.',
      explanation: 'Use after finding the PID with `netstat -ano` or `tasklist`.',
    },
    {
      title: 'Close all unresponsive ("Not Responding") apps',
      command: 'taskkill /fi "status eq not responding" /f',
      output: 'SUCCESS: The process with PID 6142 has been terminated.',
      explanation: 'Rescues a frozen desktop without rebooting.',
    },
  ],
  driverquery: [
    {
      title: 'Spot unsigned drivers on your system',
      command: 'driverquery /si | findstr /i "FALSE"',
      output: 'OldUsbDrv    FALSE    2019',
      explanation: 'Unsigned drivers are a frequent culprit behind BSOD crashes and Secure Boot issues.',
    },
    {
      title: 'Display driver details in readable list layout',
      command: 'driverquery /v /fo list | more',
      output: 'Module Name: ACPI\nDisplay Name: Microsoft ACPI Driver\nState: Running',
      explanation: 'List view prevents long driver descriptions from truncating.',
    },
  ],
  powercfg: [
    {
      title: 'Find out what woke your PC up last time',
      command: 'powercfg /lastwake',
      output: 'Wake History Count - 1\n  Wake Source [0]: Device - Intel(R) Ethernet Connection',
      explanation: 'Great for stopping mysterious midnight wake-ups.',
    },
    {
      title: 'Check what is keeping your laptop awake (Admin)',
      command: 'powercfg /requests',
      output: 'SYSTEM:\n[PROCESS] \\Device\\HarddiskVolume3\\app.exe',
      explanation: 'Pinpoints apps blocking automatic sleep mode.',
    },
  ],
  clip: [
    {
      title: 'Copy the entire contents of a file to clipboard',
      command: 'clip < notes.txt',
      output: '(notes.txt copied to clipboard)',
      explanation: 'Skips opening Notepad just to press Ctrl+A, Ctrl+C.',
    },
  ],
  doskey: [
    {
      title: 'List all active session macros',
      command: 'doskey /macros',
      output: 'ls=dir /b $*',
      explanation: 'Verifies which custom shorthand aliases are currently loaded.',
    },
  ],
  assoc: [
    {
      title: 'List all registered file associations',
      command: 'assoc | more',
      output: '.386=vxdfile\n.7z=7-Zip.7z\n.bat=batfile',
      explanation: 'Browse every extension Windows recognizes.',
    },
    {
      title: 'Find which extension maps to Python',
      command: 'assoc | findstr /i "python"',
      output: '.py=Python.File',
      explanation: 'Follow up with `ftype Python.File` to check which Python version runs.',
    },
  ],
  ftype: [
    {
      title: 'Check which browser handles HTML files',
      command: 'ftype htmlfile',
      output: 'htmlfile="C:\\Program Files\\...\\msedge.exe" "%1"',
      explanation: 'Shows the exact command invoked when opening local `.html` files.',
    },
    {
      title: 'Search all file types handled by a specific app',
      command: 'ftype | findstr /i "notepad"',
      output: 'txtfile=%SystemRoot%\\system32\\NOTEPAD.EXE %1',
      explanation: 'Quickly audits every file type tied to an editor or viewer.',
    },
  ],
  mklink: [
    {
      title: 'Create a single file symbolic link (Admin)',
      command: 'mklink C:\\Config\\app.env D:\\Secrets\\app.env',
      output: 'symbolic link created for C:\\Config\\app.env <<===>> D:\\Secrets\\app.env',
      explanation: 'Keeps a single source of truth config linked in multiple projects.',
    },
    {
      title: 'Create a hard link (same drive, no Admin)',
      command: 'mklink /h copy_link.txt original.txt',
      output: 'Hardlink created for copy_link.txt <<===>> original.txt',
      explanation: 'Both names point directly to the same disk data—deleting one keeps the other safe!',
    },
  ],
  subst: [
    {
      title: 'List all currently mapped virtual drives',
      command: 'subst',
      output: 'P:\\: => C:\\Users\\Learner\\Documents\\Work\\Projects',
      explanation: 'Shows every virtual letter mapping currently active.',
    },
    {
      title: 'Remove a virtual drive mapping',
      command: 'subst P: /d',
      output: '(virtual drive P: unmapped; original folder is untouched)',
      explanation: 'Safely removes only the shortcut letter without deleting any files.',
    },
  ],
};
