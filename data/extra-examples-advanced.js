'use strict';

// Additional clear, real-world examples merged into existing Advanced commands.
module.exports = {
  sfc: [
    {
      title: 'Check system integrity without modifying files',
      command: 'sfc /verifyonly',
      output: 'Windows Resource Protection did not find any integrity violations.',
      explanation: 'Safe read-only audit before deciding whether to run repairs.',
    },
    {
      title: 'Repair Windows offline from WinRE recovery',
      command: 'sfc /scannow /offbootdir=C:\\ /offwindir=C:\\Windows',
      output: 'Windows Resource Protection successfully repaired corrupt files.',
      explanation: 'Rescues a Windows installation that fails to boot normally.',
    },
  ],
  dism: [
    {
      title: 'Quickly check if component store is flagged corrupt',
      command: 'dism /Online /Cleanup-Image /CheckHealth',
      output: 'No component store corruption detected.',
      explanation: 'Completes in seconds—great first check before `/ScanHealth` or `/RestoreHealth`.',
    },
    {
      title: 'Reclaim disk space from old Windows Update backups',
      command: 'dism /Online /Cleanup-Image /StartComponentCleanup',
      output: '[==========================100.0%==========================]\nThe operation completed successfully.',
      explanation: 'Safely slims down the `C:\\Windows\\WinSxS` folder.',
    },
  ],
  chkdsk: [
    {
      title: 'Run online NTFS scan without rebooting',
      command: 'chkdsk C: /scan',
      output: 'Windows has scanned the file system and found no problems.',
      explanation: 'Finds issues while Windows stays running, letting you schedule repairs only if needed.',
    },
  ],
  diskpart: [
    {
      title: 'List all volumes and drive letters',
      command: 'diskpart\nDISKPART> list vol',
      output: '  Volume 0   C   Windows   NTFS   Partition   475 GB  Healthy\n  Volume 1   S   SYSTEM    FAT32  Partition   100 MB  Healthy',
      explanation: 'Helps identify hidden EFI/Recovery partitions before running `bcdboot`.',
    },
    {
      title: 'Quick-prepare a USB drive with GPT + NTFS',
      command: 'select disk 1\nclean\nconvert gpt\ncreate partition primary\nformat fs=ntfs quick label=USB\nassign',
      output: 'DiskPart successfully formatted the volume.',
      explanation: 'Always double-check `list disk` sizes so you never select Disk 0 (your OS drive)!',
    },
  ],
  format: [
    {
      title: 'Quick-format a drive as NTFS with a label',
      command: 'format D: /fs:ntfs /q /v:DATA',
      output: 'QuickFormatting 1.0 TB\nFormat complete.',
      explanation: 'Ideal for Windows-only data drives supporting permissions and compression.',
    },
    {
      title: 'Format a small USB drive as FAT32 for BIOS updates',
      command: 'format E: /fs:fat32 /q /v:BIOS',
      output: 'Format complete.',
      explanation: 'Most motherboard UEFI BIOS flashers specifically require FAT32.',
    },
  ],
  bcdedit: [
    {
      title: 'List all boot entries and identifiers',
      command: 'bcdedit /enum',
      output: 'Windows Boot Loader\nidentifier   {current}\ndescription  Windows 11',
      explanation: 'Read-only inspection of your current boot menu and flags.',
    },
    {
      title: 'Shorten dual-boot menu timeout to 5 seconds',
      command: 'bcdedit /timeout 5',
      output: 'The operation completed successfully.',
      explanation: 'Speeds up booting while still giving time to pick another OS.',
    },
  ],
  bootrec: [
    {
      title: 'Rewrite the Master Boot Record on Legacy BIOS',
      command: 'bootrec /fixmbr',
      output: 'The operation completed successfully.',
      explanation: 'Repairs MBR boot corruption without erasing partition tables.',
    },
    {
      title: 'Rewrite the Windows boot sector',
      command: 'bootrec /fixboot',
      output: 'The operation completed successfully.',
      explanation: 'Fixes "BOOTMGR is missing" on older BIOS/MBR installations.',
    },
  ],
  cipher: [
    {
      title: 'Check encryption status of files in current folder',
      command: 'cipher',
      output: ' Listing C:\\Users\\Learner\\Docs\\\n U notes.txt\n E secret.txt',
      explanation: '`U` means unencrypted; `E` means EFS-encrypted.',
    },
    {
      title: 'Decrypt an EFS-encrypted folder recursively',
      command: 'cipher /d /s:"C:\\Users\\Learner\\Private"',
      output: '1 file(s) [or directorie(s)] within 1 directorie(s) were decrypted.',
      explanation: 'Decrypt before moving files to FAT32/exFAT drives or reinstalling Windows.',
    },
  ],
  icacls: [
    {
      title: 'Back up folder permissions to a file',
      command: 'icacls "D:\\Shared" /save D:\\acl_backup.txt /t',
      output: 'Successfully processed 84 files; Failed processing 0 files',
      explanation: 'Gives you an instant rollback point via `icacls D:\\ /restore D:\\acl_backup.txt`.',
    },
  ],
  takeown: [
    {
      title: 'Take ownership of a single locked file',
      command: 'takeown /f "D:\\old_report.pdf"',
      output: 'SUCCESS: The file "D:\\old_report.pdf" now owned by user "DESKTOP-PC\\Learner".',
      explanation: 'Quickest fix for a single stubborn "Access Denied" file.',
    },
    {
      title: 'Complete recovery workflow (takeown + icacls)',
      command: 'takeown /f "D:\\Locked" /a /r /d y && icacls "D:\\Locked" /grant Administrators:F /t',
      output: 'Successfully processed 12 files; Failed processing 0 files',
      explanation: 'Combining both commands restores full access in one step.',
    },
  ],
  reg: [
    {
      title: 'Add a DWORD value via script (example: toggle file extensions)',
      command: 'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced" /v HideFileExt /t REG_DWORD /d 0 /f',
      output: 'The operation completed successfully.',
      explanation: '`/d 0` shows file extensions (like `.txt`, `.exe`) in File Explorer.',
    },
  ],
  sc: [
    {
      title: 'View full configuration of a service',
      command: 'sc qc wuauserv',
      output: 'SERVICE_NAME: wuauserv\n        START_TYPE : 3   DEMAND_START\n        BINARY_PATH_NAME : C:\\WINDOWS\\system32\\svchost.exe -k netsvcs',
      explanation: 'Shows startup mode, executable path, and service dependencies.',
    },
    {
      title: 'Stop and disable a non-essential service',
      command: 'sc stop Spooler && sc config Spooler start= disabled',
      output: '[SC] ChangeServiceConfig SUCCESS',
      explanation: 'Notice the mandatory space after `start=`!',
    },
  ],
  net: [
    {
      title: 'Check who belongs to the local Administrators group',
      command: 'net localgroup Administrators',
      output: 'Members\nAdministrator\nLearner',
      explanation: 'Quick security check to spot unauthorized admin accounts.',
    },
  ],
  netsh: [
    {
      title: 'List all saved Wi-Fi network names',
      command: 'netsh wlan show profiles',
      output: 'All User Profile     : HomeWiFi\nAll User Profile     : Office_5G',
      explanation: 'Run before `key=clear` to see the exact profile spelling.',
    },
  ],
  route: [
    {
      title: 'Add a persistent static route across reboots',
      command: 'route -p add 10.20.0.0 mask 255.255.255.0 192.168.1.254',
      output: ' OK!',
      explanation: '`-p` saves the route in the registry so it persists after restarting.',
    },
    {
      title: 'Remove a static route entry',
      command: 'route delete 10.20.0.0',
      output: ' OK!',
      explanation: 'Cleans up outdated lab or VPN routes immediately.',
    },
  ],
  pathping: [
    {
      title: 'Save a full pathping report for ISP troubleshooting',
      command: 'pathping -n -q 20 1.1.1.1 > path_report.txt',
      output: '(writes per-hop loss statistics to path_report.txt)',
      explanation: 'Captures objective evidence of packet loss along the route.',
    },
    {
      title: 'Run standard pathping with hostname resolution',
      command: 'pathping example.com',
      output: 'Computing statistics for 225 seconds...',
      explanation: 'Displays friendly ISP node hostnames alongside hop loss stats.',
    },
  ],
  schtasks: [
    {
      title: 'List all scheduled tasks with concise table output',
      command: 'schtasks /query /fo table',
      output: 'TaskName              Next Run Time          Status\n\\DailyBackup          27-12-2026 21:00:00    Ready',
      explanation: 'Confirms scheduled jobs are enabled and firing on time.',
    },
    {
      title: 'Run or delete a scheduled task immediately',
      command: 'schtasks /run /tn "DailyBackup"',
      output: 'SUCCESS: Attempted to run the scheduled task "DailyBackup".',
      explanation: 'Test a newly created schedule immediately without waiting until 9 PM.',
    },
  ],
  wevtutil: [
    {
      title: 'List all available Windows Event Logs',
      command: 'wevtutil el | findstr /i "system application security"',
      output: 'Application\nSecurity\nSystem',
      explanation: 'Reveals exact log names for querying or exporting.',
    },
    {
      title: 'Find recent unexpected shutdowns (Event ID 41)',
      command: 'wevtutil qe System /q:"*[System[(EventID=41)]]" /c:3 /rd:true /f:text',
      output: 'Event[0]: Kernel-Power (EventID 41)',
      explanation: 'Diagnoses sudden power losses, PSU issues, or hard freezes.',
    },
  ],
  gpupdate: [
    {
      title: 'Refresh only user policies quickly',
      command: 'gpupdate /target:user',
      output: 'User Policy update has completed successfully.',
      explanation: 'Faster than updating both computer and user policies together.',
    },
    {
      title: 'Refresh only machine policies silently',
      command: 'gpupdate /target:computer /force',
      output: 'Computer Policy update has completed successfully.',
      explanation: 'Applies updated firewall, Defender, or software deployment policies.',
    },
  ],
  gpresult: [
    {
      title: 'Generate a full visual HTML policy report',
      command: 'gpresult /h C:\\gpo_report.html',
      output: '(saves full formatted Group Policy report)',
      explanation: 'Open in any browser to inspect winning GPOs and exact settings.',
    },
    {
      title: 'Inspect computer-scope policies only (Admin)',
      command: 'gpresult /r /scope computer',
      output: 'COMPUTER SETTINGS\n  Applied Group Policy Objects: ...',
      explanation: 'Keeps output short when debugging machine-level policies.',
    },
  ],
  runas: [
    {
      title: 'Run network tools with domain credentials without changing desktop',
      command: 'runas /netonly /user:CORP\\admin mmc',
      output: 'Enter the password for CORP\\admin:',
      explanation: 'Sends supplied credentials only over remote network connections.',
    },
    {
      title: 'Launch Notepad quickly without loading profile',
      command: 'runas /noprofile /user:PC\\OtherUser notepad',
      output: 'Enter the password for PC\\OtherUser:',
      explanation: '`/noprofile` makes administrative launches noticeably faster.',
    },
  ],
  fsutil: [
    {
      title: 'Check whether volume C: is marked "dirty" for chkdsk',
      command: 'fsutil dirty query C:',
      output: 'Volume - C: is NOT Dirty',
      explanation: 'A "Dirty" flag causes Windows to run `chkdsk` on every reboot.',
    },
    {
      title: 'Create a 50 MB dummy test file instantly',
      command: 'fsutil file createnew test50mb.bin 52428800',
      output: 'File C:\\Users\\Learner\\test50mb.bin is created',
      explanation: 'Handy for benchmarking upload speeds or backup tools.',
    },
  ],
  vssadmin: [
    {
      title: 'List all available Volume Shadow Copies',
      command: 'vssadmin list shadows',
      output: 'Shadow Copy Volume: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy4',
      explanation: 'Shows creation timestamps of existing restore points.',
    },
    {
      title: 'Cap Shadow Copy storage at 10 GB on C:',
      command: 'vssadmin resize shadowstorage /for=C: /on=C: /maxsize=10GB',
      output: 'Successfully resized the shadow copy storage association',
      explanation: 'Prevents restore points from silently eating up too much SSD space.',
    },
  ],
  shutdown: [
    {
      title: 'Cancel a scheduled timed shutdown immediately',
      command: 'shutdown /a',
      output: '(logoff/shutdown cancelled)',
      explanation: 'Use anytime after running `shutdown /s /t ...` to abort the timer.',
    },
  ],
  for: [
    {
      title: 'Parse command output line by line with /F',
      command: 'for /f "tokens=2 delims=:" %a in (\'ipconfig ^| findstr IPv4\') do @echo %a',
      output: ' 192.168.1.24',
      explanation: 'Note the caret `^|` escaping the pipe inside `for /f` quotes!',
    },
  ],
  if: [
    {
      title: 'Check exit code %ERRORLEVEL% cleanly',
      command: 'ping -n 1 8.8.8.8 >nul & if errorlevel 1 (echo Offline) else (echo Online)',
      output: 'Online',
      explanation: 'Branches cleanly based on whether the preceding command succeeded.',
    },
  ],
  call: [
    {
      title: 'Call another batch script and return afterward',
      command: 'call setup_env.bat && echo Back in main script!',
      output: '(runs setup_env.bat, then prints "Back in main script!")',
      explanation: 'Without `call`, control would jump to `setup_env.bat` and never return.',
    },
    {
      title: 'Call npm safely inside a Windows .bat script',
      command: 'call npm install\ncall npm start',
      output: '(runs both npm commands sequentially)',
      explanation: 'Because `npm.cmd` is itself a batch file, omitting `call` stops the script after line 1.',
    },
  ],
  setlocal: [
    {
      title: 'Keep temporary variable changes scoped to a subroutine',
      command: 'setlocal\nset TEMP_MODE=debug\necho %TEMP_MODE%\nendlocal',
      output: 'debug',
      explanation: 'After `endlocal`, `TEMP_MODE` disappears without polluting the parent prompt.',
    },
    {
      title: 'Safely use `cd` inside a block without changing caller folder',
      command: 'setlocal\ncd C:\\Windows\\Temp\necho Inside: %CD%\nendlocal\necho Restored: %CD%',
      output: 'Inside: C:\\Windows\\Temp\nRestored: C:\\Users\\Learner',
      explanation: '`endlocal` automatically restores the working directory back to where you started.',
    },
  ],
};
