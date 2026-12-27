'use strict';

(function () {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Color-coded syntax anatomy tokenizer
  function highlightSyntax(syntax) {
    const src = String(syntax || '');
    const tokenRe = /("[^"]*")|(>>|>|<|\|\||&&|\||&)|(%~?[A-Za-z0-9_*]+%?|%%[A-Za-z])|(\[[^\]]+\])|(\/[A-Za-z0-9?:.\-_]+|-[A-Za-z0-9?:.\-_]+)/g;
    let out = '';
    let last = 0;
    let match;
    let isFirst = true;

    while ((match = tokenRe.exec(src)) !== null) {
      if (match.index > last) {
        const plain = src.slice(last, match.index);
        if (isFirst && plain.trim()) {
          const lead = plain.match(/^(\s*)(\S+)([\s\S]*)$/);
          if (lead) {
            out += `${esc(lead[1])}<span class="syn-cmd" title="Command">${esc(lead[2])}</span>${esc(lead[3])}`;
            isFirst = false;
          } else {
            out += esc(plain);
          }
        } else {
          out += esc(plain);
        }
      }

      const [tok, strTok, opTok, varTok, optTok, flagTok] = match;
      if (strTok) out += `<span class="syn-str" title="Quoted text or path">${esc(tok)}</span>`;
      else if (opTok) out += `<span class="syn-op" title="Pipe / Redirection / Chain operator">${esc(tok)}</span>`;
      else if (varTok) out += `<span class="syn-var" title="Variable / parameter">${esc(tok)}</span>`;
      else if (optTok) out += `<span class="syn-opt" title="Optional argument or switches">${esc(tok)}</span>`;
      else if (flagTok) out += `<span class="syn-flag" title="Command switch / flag">${esc(tok)}</span>`;
      else out += esc(tok);

      isFirst = false;
      last = tokenRe.lastIndex;
    }

    if (last < src.length) {
      const tail = src.slice(last);
      if (isFirst && tail.trim()) {
        const lead = tail.match(/^(\s*)(\S+)([\s\S]*)$/);
        if (lead) {
          out += `${esc(lead[1])}<span class="syn-cmd" title="Command">${esc(lead[2])}</span>${esc(lead[3])}`;
        } else {
          out += esc(tail);
        }
      } else {
        out += esc(tail);
      }
    }

    return out;
  }

  // Extract toggleable switch chips (or subcommand phrases) for the interactive Flag Builder
  function getBuilderFlags(cmd) {
    if (!cmd || !Array.isArray(cmd.parameters)) return [];
    const flags = [];
    for (const p of cmd.parameters) {
      const raw = String(p.flag || '').trim();
      if (!raw) continue;
      const firstPart = raw.split(/[|,]/)[0].trim();
      const switchMatch = firstPart.match(/^(\/[A-Za-z0-9?:]+|-{1,2}[A-Za-z0-9\-]+)/);
      const subCmdMatch = !switchMatch && firstPart.match(/^[a-z][a-z0-9]*(?:\s+[a-z0-9\-]+){0,2}$/i);
      const chosen = switchMatch ? switchMatch[1] : subCmdMatch ? firstPart : null;
      if (
        chosen &&
        chosen !== '/?' &&
        !/^(filename|file|path|dir|command|string|message|target|pattern|source|destination|comment|text|attr|value|variable|args|volume|drive|label|hostname|username|account|service|device|name|choices)$/i.test(chosen) &&
        !flags.some((f) => f.flag.toLowerCase() === chosen.toLowerCase())
      ) {
        flags.push({ flag: chosen, desc: p.desc });
      }
    }
    return flags.slice(0, 8);
  }

  // Lightweight edit-distance for typo-tolerant fuzzy command matching
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let corner = i - 1;
      prev[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const upper = prev[j];
        prev[j] = a[i - 1] === b[j - 1] ? corner : 1 + Math.min(corner, prev[j], prev[j - 1]);
        corner = upper;
      }
    }
    return prev[b.length];
  }

  function fuzzyScore(cmd, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return 1;

    const name = cmd.name.toLowerCase();
    if (name === q) return 100;
    if (name.startsWith(q)) return 85;
    if ((cmd.aliases || []).some((a) => a.toLowerCase() === q)) return 82;
    if ((cmd.intents || []).some((k) => k.toLowerCase().includes(q) || q.includes(k.toLowerCase()))) return 78;
    if (name.includes(q)) return 70;

    const hay = [
      cmd.summary,
      cmd.description,
      cmd.category,
      cmd.level,
      cmd.syntax,
      cmd.powershell || '',
      cmd.bash || '',
      ...(cmd.aliases || []),
      ...(cmd.tags || []),
      ...(cmd.intents || []),
      ...(cmd.parameters || []).map((p) => `${p.flag} ${p.desc}`),
      ...(cmd.examples || []).map((e) => `${e.title} ${e.command}`),
    ]
      .join(' ')
      .toLowerCase();

    if (hay.includes(q)) return 55;

    // Multi-word AND match across full metadata
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every((w) => hay.includes(w))) return 50;

    // Typo tolerance against command name and tags
    if (q.length >= 3 && q.length <= 16) {
      const dist = levenshtein(q, name);
      if (dist <= 2) return 40 - dist * 5;
      for (const a of cmd.aliases || []) {
        if (levenshtein(q, a.toLowerCase()) <= 1) return 36;
      }
      for (const t of cmd.tags || []) {
        if (t.length >= 4 && levenshtein(q, t.toLowerCase()) <= 1) return 28;
      }
    }

    return 0;
  }

  // Automated Windows Batch (.bat) pitfall checker
  function lintBatchScript(script) {
    const lines = String(script || '').split(/\r?\n/);
    const issues = [];
    let parenDepth = 0;

    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      const line = rawLine.trim();
      if (!line || /^rem\b/i.test(line)) return;

      // Track parenthesized block depth roughly
      if (/^\s*::/.test(rawLine) && parenDepth > 0) {
        issues.push({
          line: lineNum,
          severity: 'error',
          message: 'Avoid `::` comments inside `( ... )` blocks — use `rem` instead to prevent CMD syntax errors.',
        });
      }

      if (/^for\b/i.test(line) && /\s%[a-zA-Z]\b/.test(line) && !/%%[a-zA-Z]\b/.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'error',
          message: 'Inside a `.bat` file, use double percent (`%%i`) for `for` loop variables instead of `%i`.',
        });
      }

      if (/^\s*(npm|yarn|npx|pnpm)\b/i.test(rawLine)) {
        issues.push({
          line: lineNum,
          severity: 'warning',
          message: 'Prefix Node package commands with `call` (e.g., `call npm install`) so your script does not exit early.',
        });
      }

      if (/\bsc\s+config\b/i.test(line) && /\b(start|binpath|depend)=[^\s]/i.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'error',
          message: '`sc config` requires a space AFTER the equals sign (e.g., `start= demand`, not `start=demand`).',
        });
      }

      if (/^if\b/i.test(line) && /\s%[A-Za-z_][A-Za-z0-9_]*%==/.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'warning',
          message: 'Quote both sides in `if` comparisons (e.g., `if "%VAR%"=="value"`) so empty variables do not break syntax.',
        });
      }

      if (/^setx\s+path\b/i.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'danger',
          message: 'Avoid `setx PATH ...`: it silently truncates PATH at 1,024 characters and can corrupt system tools!',
        });
      }

      if (/\bdel\b.*\s\/s\b.*\s\/q\b.*\*|\brmdir\b.*\s\/s\b.*\s\/q\b.*%[A-Za-z_]+%/i.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'danger',
          message: 'Destructive silent deletion detected. Verify variables are non-empty and test paths with `echo` first.',
        });
      }

      if (/^robocopy\b/i.test(line) && /\s\/mir\b/i.test(line) && !/\s\/l\b/i.test(line)) {
        issues.push({
          line: lineNum,
          severity: 'warning',
          message: '`robocopy /MIR` deletes extra files in the destination. Consider testing with `/L` first.',
        });
      }

      const opens = (line.match(/\(/g) || []).length;
      const closes = (line.match(/\)/g) || []).length;
      parenDepth = Math.max(0, parenDepth + opens - closes);
    });

    if (!lines.some((l) => /@?echo\s+off/i.test(l)) && lines.filter((l) => l.trim()).length >= 3) {
      issues.push({
        line: 1,
        severity: 'tip',
        message: 'Add `@echo off` at line 1 to keep script output clean and hide raw command echoing.',
      });
    }

    return issues;
  }

  window.CMD_FEATURES = {
    highlightSyntax,
    getBuilderFlags,
    fuzzyScore,
    lintBatchScript,
  };
})();
