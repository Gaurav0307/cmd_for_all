'use strict';

(function () {
  function createInitialFS() {
    return {
      'C:': {
        type: 'dir',
        children: {
          Users: {
            type: 'dir',
            children: {
              Learner: {
                type: 'dir',
                children: {
                  Desktop: {
                    type: 'dir',
                    children: {
                      'readme.txt': {
                        type: 'file',
                        content: 'Welcome to CMD For All!\nTry: dir /a, mkdir labs, echo Hi > hello.txt, ipconfig /flushdns, netstat -ano | findstr 3000',
                      },
                    },
                  },
                  Documents: {
                    type: 'dir',
                    children: {
                      'notes.txt': {
                        type: 'file',
                        content: 'Windows CMD Tips:\n- Use /? after any command for help\n- Use Tab to autocomplete paths\n- Use Up/Down arrows for history\n- Wrap paths with spaces in quotes',
                      },
                      'report.pdf': {
                        type: 'file',
                        content: '[PDF Document: Annual Learning Report]',
                      },
                      'app.log': {
                        type: 'file',
                        content: '[INFO] Server started on port 3000\n[WARN] Cache miss for /api/items\n[ERROR] Connection timeout to upstream\n[INFO] Retry succeeded in 120ms\n[ERROR] Invalid flag supplied',
                      },
                    },
                  },
                  Downloads: {
                    type: 'dir',
                    children: {
                      'setup.exe': { type: 'file', content: '[Binary Installer]' },
                      'invoice.pdf': { type: 'file', content: '[PDF Invoice #1042]' },
                    },
                  },
                  '.gitignore': {
                    type: 'file',
                    hidden: true,
                    content: 'node_modules/\n.env\n*.log',
                  },
                  'welcome.txt': {
                    type: 'file',
                    content: 'Hello Learner! Practice Windows CMD commands safely right here.',
                  },
                  'names.txt': {
                    type: 'file',
                    content: 'Zara\nAlice\nBrian\nAlice\nLiam',
                  },
                },
              },
            },
          },
          Windows: {
            type: 'dir',
            children: {
              System32: {
                type: 'dir',
                children: {
                  'cmd.exe': { type: 'file', content: '[System Binary]' },
                  'notepad.exe': { type: 'file', content: '[System Binary]' },
                },
              },
            },
          },
        },
      },
    };
  }

  function stripQuotes(s) {
    const trimmed = s.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  }

  function tokenize(input) {
    const tokens = [];
    let current = '';
    let quote = null;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if ((ch === '"' || ch === "'") && !quote) {
        quote = ch;
      } else if (ch === quote) {
        quote = null;
      } else if (ch === ' ' && !quote) {
        if (current) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += ch;
      }
    }
    if (current) tokens.push(current);
    return tokens;
  }

  function matchWildcard(name, pattern) {
    const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${esc}$`, 'i').test(name);
  }

  function findChildKey(dirNode, name) {
    const lower = name.toLowerCase();
    return Object.keys(dirNode.children).find((k) => k.toLowerCase() === lower) || null;
  }

  class CmdSandbox {
    constructor() {
      this.reset();
    }

    reset() {
      this.fs = createInitialFS();
      this.cwd = ['C:', 'Users', 'Learner'];
      this.history = [];
      this.isAdmin = true;
      this.lastClipboard = '';
      this.env = {
        USERNAME: 'Learner',
        USERDOMAIN: 'DESKTOP-CMDFORALL',
        COMPUTERNAME: 'DESKTOP-CMDFORALL',
        USERPROFILE: 'C:\\Users\\Learner',
        PATH: 'C:\\Windows\\system32;C:\\Windows;C:\\Program Files\\nodejs\\',
        OS: 'Windows_NT',
        ERRORLEVEL: '0',
      };
      this.stack = [];
    }

    setAdmin(flag) {
      this.isAdmin = Boolean(flag);
    }

    getErrorLevel() {
      return this.env.ERRORLEVEL || '0';
    }

    getPrompt() {
      return `${this.cwd.join('\\')}>`;
    }

    resolvePath(rawPath) {
      const cleaned = stripQuotes(rawPath || '').replace(/\//g, '\\');
      if (!cleaned) return [...this.cwd];
      let parts;
      if (/^[a-zA-Z]:/.test(cleaned)) {
        const drive = cleaned.slice(0, 2).toUpperCase();
        const rest = cleaned.slice(2).split('\\').filter(Boolean);
        parts = [drive, ...rest];
      } else if (cleaned.startsWith('\\')) {
        parts = [this.cwd[0], ...cleaned.split('\\').filter(Boolean)];
      } else {
        parts = [...this.cwd, ...cleaned.split('\\').filter(Boolean)];
      }

      const resolved = [];
      for (const p of parts) {
        if (p === '.' || p === '') continue;
        if (p === '..') {
          if (resolved.length > 1) resolved.pop();
        } else {
          resolved.push(p);
        }
      }
      return resolved;
    }

    getNode(parts) {
      let node = this.fs[parts[0].toUpperCase()];
      if (!node) return null;
      const canonical = [parts[0].toUpperCase()];
      for (let i = 1; i < parts.length; i++) {
        if (node.type !== 'dir') return null;
        const key = findChildKey(node, parts[i]);
        if (!key) return null;
        node = node.children[key];
        canonical.push(key);
      }
      return { node, parts: canonical };
    }

    expandEnv(text) {
      return text.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (m, key) => {
        const found = Object.keys(this.env).find((k) => k.toLowerCase() === key.toLowerCase());
        return found ? this.env[found] : m;
      });
    }

    autocomplete(partial) {
      const tokens = tokenize(partial);
      const last = tokens[tokens.length - 1] || '';
      const dirInfo = this.getNode(this.cwd);
      if (!dirInfo) return partial;
      const names = Object.keys(dirInfo.node.children);
      const match = names.find((n) => n.toLowerCase().startsWith(last.toLowerCase()));
      if (!match) return partial;
      const prefix = partial.slice(0, partial.length - last.length);
      return `${prefix}${match.includes(' ') ? `"${match}"` : match}`;
    }

    execute(rawInput) {
      const input = rawInput.trim();
      if (!input) return { lines: [], clear: false };
      this.history.push(input);

      // Support simple `&&` chaining
      const chain = input.split(/\s*&&\s*/);
      const outputLines = [];
      let shouldClear = false;
      for (const segment of chain) {
        const res = this.runSingleWithRedirect(segment.trim());
        if (res.clear) {
          shouldClear = true;
          outputLines.length = 0;
        }
        outputLines.push(...res.lines);
        if (res.error) break;
      }
      return { lines: outputLines, clear: shouldClear };
    }

    runSingleWithRedirect(segment) {
      // Handle redirection (>> or >) outside quotes
      let redirectFile = null;
      let append = false;
      let cmdPart = segment;

      const redirMatch = segment.match(/^(.*?)\s*(>>|>)\s*("[^"]+"|'[^']+'|\S+)\s*$/);
      if (redirMatch && !redirMatch[1].includes('|')) {
        cmdPart = redirMatch[1].trim();
        append = redirMatch[2] === '>>';
        redirectFile = stripQuotes(redirMatch[3]);
      }

      // Handle pipe (`|`)
      const pipeParts = cmdPart.split(/\s*\|\s*/);
      let res = this.execCommand(pipeParts[0], null);
      for (let i = 1; i < pipeParts.length; i++) {
        const pipedText = res.lines.map((l) => l.text).join('\n');
        res = this.execCommand(pipeParts[i], pipedText);
      }

      if (redirectFile) {
        const text = res.lines.map((l) => l.text).join('\n');
        const targetParts = this.resolvePath(redirectFile);
        const parentParts = targetParts.slice(0, -1);
        const fileName = targetParts[targetParts.length - 1];
        const parent = this.getNode(parentParts);
        if (!parent || parent.node.type !== 'dir') {
          return { lines: [{ text: 'The system cannot find the path specified.', kind: 'err' }], error: true };
        }
        const existingKey = findChildKey(parent.node, fileName) || fileName;
        const prev = append && parent.node.children[existingKey] ? parent.node.children[existingKey].content + '\n' : '';
        parent.node.children[existingKey] = { type: 'file', content: prev + text };
        return { lines: [], error: false };
      }

      return res;
    }

    execCommand(rawCmd, stdin) {
      const expanded = this.expandEnv(rawCmd.trim());
      const tokens = tokenize(expanded);
      if (!tokens.length) return { lines: [], error: false };

      const cmd = tokens[0].toLowerCase();
      const args = tokens.slice(1);
      const ok = (text) => ({ lines: text ? [{ text, kind: 'out' }] : [], error: false });
      const info = (text) => ({ lines: text ? [{ text, kind: 'info' }] : [], error: false });
      const good = (text) => ({ lines: text ? [{ text, kind: 'ok' }] : [], error: false });
      const err = (text) => {
        this.env.ERRORLEVEL = '1';
        return { lines: [{ text, kind: 'err' }], error: true };
      };
      this.env.ERRORLEVEL = '0';

      if (cmd === 'cls') return { lines: [], clear: true, error: false };

      if (cmd === 'help') {
        if (args[0]) {
          return info(`Tip: Open the Commands tab to read full documentation, flags, and examples for "${args[0]}".`);
        }
        return ok(
          [
            'Interactive Sandbox Commands:',
            '  DIR [/A] [/B] [/S]    List files and folders',
            '  CD [path | .. | \\]    Change or print current directory',
            '  MKDIR / MD <name>     Create folder(s)',
            '  RMDIR / RD <name>     Remove folder',
            '  TYPE <file>           Display text file contents',
            '  ECHO <text> [> file]  Print text or write to a file',
            '  COPY / MOVE / REN     Manage files',
            '  DEL <file>            Delete a file',
            '  TREE                  Show folder structure',
            '  FIND / FINDSTR        Search text or filter piped output',
            '  SORT [/R] [/UNIQUE]   Sort lines alphabetically',
            '  CLS / VER / WHOAMI    Clear screen, OS version, active user',
            '  HOSTNAME / DATE / TIME / SET / PATH',
            '  IPCONFIG [/all | /flushdns]  Network info & DNS cache',
            '  PING / TRACERT / NSLOOKUP / NETSTAT -ano',
            '  SYSTEMINFO / TASKLIST / SFC /SCANNOW / CHKDSK',
            '  CHCP / TZUTIL / CERTUTIL -hashfile / CURL -I',
            '  TAR / WINGET / TIMEOUT / WINVER / WMIC / ATTRIB',
            '  ROBOCOPY /L / XCOPY / FC / CLIP / TASKKILL',
            '  FOR /L / IF EXIST / CHOICE / START / EXPLORER',
            '  NETSH / DISM / MANAGE-BDE / BCDBOOT / DEFRAG',
          ].join('\n')
        );
      }

      if (cmd === 'ver') return ok('Microsoft Windows [Version 10.0.26100.2894]');
      if (cmd === 'whoami') return ok('desktop-cmdforall\\learner');
      if (cmd === 'hostname') return ok('DESKTOP-CMDFORALL');
      if (cmd === 'date') return ok('27-12-2026');
      if (cmd === 'time') return ok('10:30 AM');
      if (cmd === 'vol') return ok(' Volume in drive C is Windows\n Volume Serial Number is 4A9F-2C1B');
      if (cmd === 'path') return ok(`PATH=${this.env.PATH}`);
      if (cmd === 'echo') return ok(expanded.slice(tokens[0].length).trim());

      if (cmd === 'cd' || cmd === 'chdir') {
        const targetArg = args.find((a) => !a.startsWith('/'));
        if (!targetArg) return ok(this.cwd.join('\\'));
        const parts = this.resolvePath(targetArg);
        const found = this.getNode(parts);
        if (!found || found.node.type !== 'dir') {
          return err('The system cannot find the path specified.');
        }
        this.cwd = found.parts;
        return ok('');
      }

      if (cmd === 'pushd') {
        if (!args[0]) return ok(this.cwd.join('\\'));
        const prev = [...this.cwd];
        const parts = this.resolvePath(args[0]);
        const found = this.getNode(parts);
        if (!found || found.node.type !== 'dir') return err('The system cannot find the path specified.');
        this.stack.push(prev);
        this.cwd = found.parts;
        return ok('');
      }

      if (cmd === 'popd') {
        if (!this.stack.length) return ok('');
        this.cwd = this.stack.pop();
        return ok('');
      }

      if (cmd === 'dir') {
        const flags = args.filter((a) => a.startsWith('/')).map((f) => f.toLowerCase());
        const showAll = flags.includes('/a');
        const bare = flags.includes('/b');
        const targetArg = args.find((a) => !a.startsWith('/'));
        let targetDir = this.getNode(this.cwd);
        let pattern = null;

        if (targetArg) {
          if (targetArg.includes('*') || targetArg.includes('?')) {
            pattern = targetArg;
          } else {
            const found = this.getNode(this.resolvePath(targetArg));
            if (!found || found.node.type !== 'dir') return err('File Not Found');
            targetDir = found;
          }
        }

        const entries = Object.entries(targetDir.node.children).filter(([name, node]) => {
          if (node.hidden && !showAll) return false;
          if (pattern && !matchWildcard(name, pattern)) return false;
          return true;
        });

        if (bare) {
          return ok(entries.map(([name]) => name).join('\n'));
        }

        const lines = [
          ' Volume in drive C is Windows',
          ` Directory of ${targetDir.parts.join('\\')}`,
          '',
        ];
        let files = 0;
        let dirs = 0;
        for (const [name, node] of entries) {
          if (node.type === 'dir') {
            dirs++;
            lines.push(`27-12-2026  10:15    <DIR>          ${name}`);
          } else {
            files++;
            const size = String(node.content.length).padStart(14, ' ');
            lines.push(`27-12-2026  10:15${size} ${name}${node.hidden ? '  [hidden]' : ''}`);
          }
        }
        lines.push(`               ${files} File(s)`);
        lines.push(`               ${dirs} Dir(s)  142,840,000,000 bytes free`);
        return ok(lines.join('\n'));
      }

      if (cmd === 'mkdir' || cmd === 'md') {
        if (!args.length) return err('The syntax of the command is incorrect.');
        for (const rawTarget of args) {
          const parts = this.resolvePath(rawTarget);
          let cur = this.fs[parts[0].toUpperCase()];
          if (!cur) return err('The system cannot find the drive specified.');
          for (let i = 1; i < parts.length; i++) {
            const existing = findChildKey(cur, parts[i]);
            if (!existing) {
              cur.children[parts[i]] = { type: 'dir', children: {} };
              cur = cur.children[parts[i]];
            } else {
              cur = cur.children[existing];
            }
          }
        }
        return good('');
      }

      if (cmd === 'rmdir' || cmd === 'rd') {
        const recursive = args.some((a) => a.toLowerCase() === '/s');
        const targetArg = args.find((a) => !a.startsWith('/'));
        if (!targetArg) return err('The syntax of the command is incorrect.');
        const parts = this.resolvePath(targetArg);
        if (parts.length <= 1) return err('Access is denied.');
        const parent = this.getNode(parts.slice(0, -1));
        if (!parent) return err('The system cannot find the file specified.');
        const key = findChildKey(parent.node, parts[parts.length - 1]);
        if (!key || parent.node.children[key].type !== 'dir') {
          return err('The system cannot find the file specified.');
        }
        const child = parent.node.children[key];
        if (Object.keys(child.children).length > 0 && !recursive) {
          return err('The directory is not empty. (Use /s to remove non-empty folders)');
        }
        delete parent.node.children[key];
        return good('');
      }

      if (cmd === 'type') {
        if (!args[0]) return err('The syntax of the command is incorrect.');
        const found = this.getNode(this.resolvePath(args[0]));
        if (!found || found.node.type !== 'file') return err('The system cannot find the file specified.');
        return ok(found.node.content);
      }

      if (cmd === 'copy') {
        const cleanArgs = args.filter((a) => !a.startsWith('/'));
        if (cleanArgs.length < 2) return err('The syntax of the command is incorrect.');
        const srcParts = this.resolvePath(cleanArgs[0]);
        const src = this.getNode(srcParts);
        if (!src || src.node.type !== 'file') return err('The system cannot find the file specified.');
        const dstParts = this.resolvePath(cleanArgs[1]);
        const existingDst = this.getNode(dstParts);
        if (existingDst && existingDst.node.type === 'dir') {
          const fileName = srcParts[srcParts.length - 1];
          existingDst.node.children[fileName] = { type: 'file', content: src.node.content };
          return good('        1 file(s) copied.');
        }
        const dstParent = this.getNode(dstParts.slice(0, -1));
        if (!dstParent || dstParent.node.type !== 'dir') return err('The system cannot find the path specified.');
        const dstName = dstParts[dstParts.length - 1];
        dstParent.node.children[dstName] = { type: 'file', content: src.node.content };
        return good('        1 file(s) copied.');
      }

      if (cmd === 'move' || cmd === 'ren' || cmd === 'rename') {
        const cleanArgs = args.filter((a) => !a.startsWith('/'));
        if (cleanArgs.length < 2) return err('The syntax of the command is incorrect.');
        const srcParts = this.resolvePath(cleanArgs[0]);
        const srcParent = this.getNode(srcParts.slice(0, -1));
        const srcKey = srcParent ? findChildKey(srcParent.node, srcParts[srcParts.length - 1]) : null;
        if (!srcKey) return err('The system cannot find the file specified.');
        const item = srcParent.node.children[srcKey];
        const dstParts = this.resolvePath(cleanArgs[1]);
        const existingDst = this.getNode(dstParts);
        if (cmd === 'move' && existingDst && existingDst.node.type === 'dir') {
          delete srcParent.node.children[srcKey];
          existingDst.node.children[srcKey] = item;
          return good('        1 file(s) moved.');
        }
        const dstParent = this.getNode(dstParts.slice(0, -1));
        if (!dstParent || dstParent.node.type !== 'dir') return err('The system cannot find the path specified.');
        const dstName = dstParts[dstParts.length - 1];
        delete srcParent.node.children[srcKey];
        dstParent.node.children[dstName] = item;
        return good(cmd === 'move' ? '        1 file(s) moved.' : '');
      }

      if (cmd === 'del' || cmd === 'erase') {
        const targetArg = args.find((a) => !a.startsWith('/'));
        if (!targetArg) return err('The syntax of the command is incorrect.');
        const parts = this.resolvePath(targetArg);
        const parent = this.getNode(parts.slice(0, -1));
        const key = parent ? findChildKey(parent.node, parts[parts.length - 1]) : null;
        if (!key || parent.node.children[key].type !== 'file') {
          return err(`Could Not Find ${targetArg}`);
        }
        delete parent.node.children[key];
        return good('');
      }

      if (cmd === 'tree') {
        const root = args[0] ? this.getNode(this.resolvePath(args[0])) : this.getNode(this.cwd);
        if (!root || root.node.type !== 'dir') return err('Invalid path');
        const out = [root.parts.join('\\')];
        const walk = (dir, prefix) => {
          const entries = Object.entries(dir.children).filter(([, n]) => !n.hidden);
          entries.forEach(([name, node], idx) => {
            const last = idx === entries.length - 1;
            out.push(`${prefix}${last ? '\\---' : '+---'}${name}`);
            if (node.type === 'dir') {
              walk(node, `${prefix}${last ? '    ' : '|   '}`);
            }
          });
        };
        walk(root.node, '');
        return ok(out.join('\n'));
      }

      if (cmd === 'find' || cmd === 'findstr') {
        const ci = args.some((a) => a.toLowerCase() === '/i') || cmd === 'findstr';
        const clean = args.filter((a) => !a.startsWith('/'));
        const term = stripQuotes(clean[0] || '');
        if (!term) return err(`${cmd.toUpperCase()}: Missing search string.`);
        let sourceText = stdin;
        if (sourceText === null && clean[1]) {
          const file = this.getNode(this.resolvePath(clean[1]));
          if (!file || file.node.type !== 'file') return err('File not found.');
          sourceText = file.node.content;
        }
        if (sourceText === null) return err('Provide a filename or pipe input (e.g., netstat -ano | findstr 3000).');
        const needle = ci ? term.toLowerCase() : term;
        const hits = sourceText.split('\n').filter((line) => (ci ? line.toLowerCase() : line).includes(needle));
        return ok(hits.join('\n'));
      }

      if (cmd === 'sort') {
        const rev = args.some((a) => a.toLowerCase() === '/r');
        const uniq = args.some((a) => a.toLowerCase() === '/unique');
        const fileArg = args.find((a) => !a.startsWith('/'));
        let sourceText = stdin;
        if (sourceText === null && fileArg) {
          const file = this.getNode(this.resolvePath(fileArg));
          if (!file || file.node.type !== 'file') return err('The system cannot find the file specified.');
          sourceText = file.node.content;
        }
        if (sourceText === null) return err('Provide a filename or pipe input.');
        let lines = sourceText.split('\n').filter((l) => l.length > 0);
        if (uniq) lines = Array.from(new Set(lines));
        lines.sort((a, b) => a.localeCompare(b));
        if (rev) lines.reverse();
        return ok(lines.join('\n'));
      }

      if (cmd === 'set') {
        if (!args.length) {
          return ok(Object.entries(this.env).map(([k, v]) => `${k}=${v}`).join('\n'));
        }
        const raw = args.join(' ');
        const eq = raw.indexOf('=');
        if (eq > 0) {
          const k = raw.slice(0, eq).trim();
          const v = raw.slice(eq + 1);
          if (v === '') delete this.env[k];
          else this.env[k] = v;
          return ok('');
        }
        const prefix = raw.toLowerCase();
        const matches = Object.entries(this.env).filter(([k]) => k.toLowerCase().startsWith(prefix));
        if (!matches.length) return err(`Environment variable ${raw} not defined`);
        return ok(matches.map(([k, v]) => `${k}=${v}`).join('\n'));
      }

      if (cmd === 'ipconfig') {
        const sub = (args[0] || '').toLowerCase();
        if (sub === '/flushdns') {
          return good('Windows IP Configuration\n\nSuccessfully flushed the DNS Resolver Cache.');
        }
        if (sub === '/all') {
          return ok(
            [
              'Windows IP Configuration',
              '   Host Name . . . . . . . . . . . . : DESKTOP-CMDFORALL',
              '   Primary Dns Suffix  . . . . . . . : local',
              '',
              'Wireless LAN adapter Wi-Fi:',
              '   Physical Address. . . . . . . . . : 3C-52-82-11-AA-04',
              '   DHCP Enabled. . . . . . . . . . . : Yes',
              '   IPv4 Address. . . . . . . . . . . : 192.168.1.24(Preferred)',
              '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
              '   Default Gateway . . . . . . . . . : 192.168.1.1',
              '   DNS Servers . . . . . . . . . . . : 1.1.1.1',
            ].join('\n')
          );
        }
        return ok(
          [
            'Windows IP Configuration',
            '',
            'Wireless LAN adapter Wi-Fi:',
            '   IPv4 Address. . . . . . . . . . . : 192.168.1.24',
            '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
            '   Default Gateway . . . . . . . . . : 192.168.1.1',
          ].join('\n')
        );
      }

      if (cmd === 'ping') {
        const target = args.find((a) => !a.startsWith('-')) || '8.8.8.8';
        return ok(
          [
            `Pinging ${target} with 32 bytes of data:`,
            `Reply from ${target}: bytes=32 time=16ms TTL=117`,
            `Reply from ${target}: bytes=32 time=18ms TTL=117`,
            `Reply from ${target}: bytes=32 time=15ms TTL=117`,
            `Reply from ${target}: bytes=32 time=17ms TTL=117`,
            '',
            `Ping statistics for ${target}:`,
            '    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),',
            '    Average = 16ms',
          ].join('\n')
        );
      }

      if (cmd === 'tracert') {
        const target = args.find((a) => !a.startsWith('-')) || '1.1.1.1';
        return ok(
          [
            `Tracing route to ${target} over a maximum of 30 hops:`,
            '  1     1 ms     1 ms     1 ms  192.168.1.1',
            '  2     8 ms     9 ms     8 ms  10.24.0.1',
            `  3    15 ms    14 ms    15 ms  ${target}`,
            'Trace complete.',
          ].join('\n')
        );
      }

      if (cmd === 'nslookup') {
        const target = args.find((a) => !a.startsWith('-')) || 'example.com';
        return ok(`Server:  one.one.one.one\nAddress:  1.1.1.1\n\nNon-authoritative answer:\nName:    ${target}\nAddress: 93.184.216.34`);
      }

      if (cmd === 'netstat') {
        return ok(
          [
            'Active Connections',
            '  Proto  Local Address          Foreign Address        State           PID',
            '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1044',
            '  TCP    0.0.0.0:3000           0.0.0.0:0              LISTENING       12480',
            '  TCP    192.168.1.24:51240     142.250.190.78:443     ESTABLISHED     8840',
            '  TCP    127.0.0.1:5432         0.0.0.0:0              LISTENING       6120',
          ].join('\n')
        );
      }

      if (cmd === 'systeminfo') {
        return ok(
          [
            'Host Name:                 DESKTOP-CMDFORALL',
            'OS Name:                   Microsoft Windows 11 Pro',
            'OS Version:                10.0.26100 Build 26100',
            'System Boot Time:          27-12-2026, 08:14:22',
            'Total Physical Memory:     16,384 MB',
            'Available Physical Memory: 9,412 MB',
            'Network Card(s):           1 NIC(s) Installed (Wi-Fi 6)',
          ].join('\n')
        );
      }

      if (cmd === 'tasklist') {
        return ok(
          [
            'Image Name                     PID Session Name        Mem Usage',
            '========================= ======== ================ ============',
            'explorer.exe                  4120 Console            142,880 K',
            'cmd.exe                       7312 Console              6,124 K',
            'node.exe                     12480 Console             64,200 K',
            'browser.exe                   8840 Console            318,440 K',
          ].join('\n')
        );
      }

      if (cmd === 'sfc') {
        if (!this.isAdmin) {
          return err('You must be an administrator running a console session in order to use the sfc utility.');
        }
        return good(
          [
            'Beginning system scan.  This process will take some time.',
            'Verification 100% complete.',
            'Windows Resource Protection did not find any integrity violations.',
          ].join('\n')
        );
      }

      if (cmd === 'chkdsk') {
        if (!this.isAdmin) {
          return err('Access Denied as you do not have sufficient privileges or the disk may be locked.');
        }
        return good('Windows has scanned the file system and found no problems.\nNo further action is required.');
      }

      if (cmd === 'dism') {
        if (!this.isAdmin) return err('Error: 740 — Elevated permissions are required to run DISM.');
        return good('Deployment Image Servicing and Management tool\n[==========================100.0%==========================]\nThe operation completed successfully.');
      }

      if (cmd === 'netsh') {
        if (args.join(' ').toLowerCase().includes('reset') && !this.isAdmin) {
          return err('The requested operation requires elevation (Run as administrator).');
        }
        if (args.join(' ').toLowerCase().includes('key=clear')) {
          return ok('Security settings\n    Authentication : WPA2-Personal\n    Key Content    : DemoPassword_2026');
        }
        if (args.join(' ').toLowerCase().includes('show profiles')) {
          return ok('All User Profile     : HomeWiFi\nAll User Profile     : Lab_5G');
        }
        return good('Sucessfully reset the Winsock Catalog.\nYou must restart the computer in order to complete the reset.');
      }

      if (cmd === 'manage-bde') {
        if (!this.isAdmin) return err('ERROR: An attempt to access a required resource was denied. Run as Administrator.');
        if (args.join(' ').toLowerCase().includes('protectors')) {
          return ok('Numerical Password:\n    Password: 123456-234567-345678-456789-567890-678901 (simulated)');
        }
        return ok('Volume C: [Windows]\n    Conversion Status:    Fully Encrypted\n    Percentage Encrypted: 100.0%\n    Protection Status:    Protection On');
      }

      if (cmd === 'bcdboot' || cmd === 'bcdedit' || cmd === 'diskpart' || cmd === 'defrag') {
        if (!this.isAdmin) return err(`Access is denied. "${cmd}" requires Administrator privileges.`);
        return good(`[Admin] ${cmd} completed successfully (simulated safe sandbox).`);
      }

      if (cmd === 'attrib') {
        const dirInfo = this.getNode(this.cwd);
        const flagArg = args.find((a) => /^[+-][rhsa]/i.test(a));
        const targetArg = args.find((a) => !/^[+-][rhsa]/i.test(a) && !a.startsWith('/'));
        if (flagArg && targetArg) {
          const key = findChildKey(dirInfo.node, targetArg);
          if (!key) return err(`File not found - ${targetArg}`);
          if (flagArg.toLowerCase() === '-h') dirInfo.node.children[key].hidden = false;
          if (flagArg.toLowerCase() === '+h') dirInfo.node.children[key].hidden = true;
          return good('');
        }
        const rows = Object.entries(dirInfo.node.children).map(([n, node]) => {
          const flags = `${node.type === 'file' ? 'A' : ' '}  ${node.hidden ? 'H' : ' '}   `;
          return `${flags}  ${this.cwd.join('\\')}\\${n}`;
        });
        return ok(rows.join('\n'));
      }

      if (cmd === 'robocopy') {
        const dryRun = args.some((a) => a.toLowerCase() === '/l');
        const src = args[0] || 'Documents';
        const dst = args[1] || 'Backup';
        return good(
          [
            '------------------------------------------------------------------------------',
            `   ROBOCOPY     ::     Robust File Copy for Windows ${dryRun ? '(DRY RUN /L)' : ''}`,
            `   Source : ${src}`,
            `     Dest : ${dst}`,
            '   Files :          3   Copied :          3   Skipped : 0   Failed : 0',
          ].join('\n')
        );
      }

      if (cmd === 'xcopy') {
        const dryRun = args.some((a) => a.toLowerCase() === '/l');
        return good(dryRun ? 'notes.txt\nreport.pdf\n2 File(s) (preview only)' : '2 File(s) copied');
      }

      if (cmd === 'fc') {
        const clean = args.filter((a) => !a.startsWith('/'));
        if (clean.length < 2) return err('FC: Insufficient number of file specifications');
        const a = this.getNode(this.resolvePath(clean[0]));
        const b = this.getNode(this.resolvePath(clean[1]));
        if (!a || !b || a.node.type !== 'file' || b.node.type !== 'file') return err('FC: cannot open file');
        if (a.node.content === b.node.content) return ok('FC: no differences encountered');
        return ok(`Comparing files ${clean[0]} and ${clean[1]}\n***** ${clean[0]}\n${a.node.content.split('\n')[0]}\n***** ${clean[1]}\n${b.node.content.split('\n')[0]}\n*****`);
      }

      if (cmd === 'clip') {
        this.lastClipboard = stdin || '';
        return good(`(copied ${this.lastClipboard.length} characters to simulated clipboard)`);
      }

      if (cmd === 'taskkill') {
        const target = args.find((a) => !a.startsWith('/')) || 'PID';
        return good(`SUCCESS: The process "${target}" has been terminated (simulated).`);
      }

      if (cmd === 'wmic') {
        const q = args.join(' ').toLowerCase();
        if (q.includes('bios')) return ok('SerialNumber\nCMDFORALL-2026-SN01');
        if (q.includes('memorychip')) return ok('BankLabel  Capacity    Speed\nBANK 0     8589934592  3200\nBANK 1     8589934592  3200');
        return ok('Model               Status\nNVMe SSD 512GB      OK');
      }

      if (cmd === 'start' || cmd === 'explorer') {
        return info(`(simulated launch: ${cmd} ${args.join(' ')})`);
      }

      if (cmd === 'choice') {
        this.env.ERRORLEVEL = '1';
        return ok('Continue [Y,N]? Y  (%ERRORLEVEL% set to 1)');
      }

      if (cmd === 'doskey') {
        if (args[0] && args[0].toLowerCase() === '/history') return ok(this.history.join('\n'));
        return ok('Macros configured in sandbox session.');
      }

      if (cmd === 'for') {
        const m = rawCmd.match(/^for\s+\/l\s+%([a-z])\s+in\s+\(\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)\s+do\s+@?(.+)$/i);
        if (m) {
          const [, v, sStr, stStr, eStr, body] = m;
          const start = Number(sStr);
          const step = Number(stStr) || 1;
          const end = Number(eStr);
          const out = [];
          let guard = 0;
          for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
            if (++guard > 30) break;
            const expandedBody = body.replace(new RegExp(`%${v}`, 'gi'), String(i));
            const r = this.execCommand(expandedBody, null);
            out.push(...r.lines);
          }
          return { lines: out, error: false };
        }
        return info('Tip: Try `for /l %i in (1,1,5) do echo Step %i` in the sandbox.');
      }

      if (cmd === 'if') {
        const m = rawCmd.match(/^if\s+(not\s+)?exist\s+("[^"]+"|\S+)\s+(.+)$/i);
        if (m) {
          const neg = Boolean(m[1]);
          const exists = Boolean(this.getNode(this.resolvePath(m[2])));
          if (neg ? !exists : exists) {
            return this.execCommand(m[3].replace(/^\(|\)$/g, ''), null);
          }
          return ok('');
        }
        return info('Tip: Try `if exist welcome.txt echo Found it!` in the sandbox.');
      }

      if (cmd === 'where') {
        const target = args[0] || 'node';
        return ok(`C:\\Program Files\\nodejs\\${target.replace(/\.exe$/i, '')}.exe`);
      }

      if (cmd === 'history' || (cmd === 'doskey' && args[0] && args[0].toLowerCase() === '/history')) {
        return ok(this.history.join('\n'));
      }

      if (cmd === 'chcp') {
        if (!args[0]) return ok('Active code page: 437');
        return good(`Active code page: ${args[0]}`);
      }

      if (cmd === 'tzutil') {
        if (args[0] && args[0].toLowerCase() === '/g') return ok('India Standard Time');
        if (args[0] && args[0].toLowerCase() === '/l') {
          return ok('(UTC+00:00) Coordinated Universal Time\nUTC\n(UTC+05:30) Chennai, Kolkata, Mumbai, New Delhi\nIndia Standard Time\n(UTC+09:00) Osaka, Sapporo, Tokyo\nTokyo Standard Time');
        }
        return ok('Usage: tzutil /g | /l | /s "Time Zone Name"');
      }

      if (cmd === 'winver') {
        return info('About Windows: Windows 11 Pro · Version 24H2 (OS Build 26100.2894)');
      }

      if (cmd === 'timeout') {
        const secs = args[1] || '5';
        return ok(`Waiting for ${secs} seconds, press a key to continue ... (simulated)`);
      }

      if (cmd === 'certutil' && (args[0] || '').toLowerCase() === '-hashfile') {
        const target = args[1] || 'welcome.txt';
        const alg = (args[2] || 'SHA256').toUpperCase();
        return good(`${alg} hash of ${target}:\n8f3d9a4c21e7b065f192d8c3a4e5b67890123456789abcdef0123456789fe12c\nCertUtil: -hashfile command completed successfully.`);
      }

      if (cmd === 'curl') {
        if (args.some((a) => a === '-I' || a === '--head')) {
          return ok('HTTP/1.1 200 OK\nContent-Type: text/html; charset=UTF-8\nContent-Length: 1256\nServer: CMD For All Sandbox');
        }
        return ok('{\n  "status": "ok",\n  "message": "Simulated curl response from CMD For All sandbox"\n}');
      }

      if (cmd === 'tar') {
        if (args.some((a) => a.includes('t'))) return ok('project/\nproject/index.html\nproject/app.js');
        return good('Archive operation completed successfully (simulated).');
      }

      if (cmd === 'winget') {
        const sub = (args[0] || 'search').toLowerCase();
        if (sub === 'upgrade') return ok('Name     Id            Version  Available\nGit      Git.Git       2.46.0   2.47.1\n7-Zip    7zip.7zip     24.08    24.09');
        if (sub === 'search') return ok('Name                          Id                         Version  Source\nMicrosoft Visual Studio Code  Microsoft.VisualStudioCode 1.96.0   winget');
        return good('Operation completed successfully (simulated).');
      }

      if (cmd === 'exit') {
        return info('You are in the CMD For All browser sandbox. Click "Reset Sandbox" anytime to start fresh.');
      }

      return err(`'${tokens[0]}' is not recognized as an internal or external command.\nType "help" to see all supported sandbox commands.`);
    }
  }

  window.CmdSandbox = CmdSandbox;
})();
