'use strict';

(function () {
  const STORAGE_KEY = 'cmd_for_all_state_v1';
  const ICONS = window.CMD_ICONS || {};
  const FEAT = window.CMD_FEATURES || {};

  const DEFAULT_PREFS = {
    theme: 'dark',
    learned: [],
    saved: [],
    notes: {},
    completedChallenges: [],
    completedPlaybookSteps: [],
    flashcards: {}, // { [cmdId]: { interval, due, reps } }
    quizBest: 0,
  };

  const BATCH_TEMPLATES = {
    backup: `@echo off\nsetlocal EnableDelayedExpansion\n\nrem Daily Documents backup script\nset "SRC=%USERPROFILE%\\Documents"\nset "DST=D:\\Backup\\Documents"\n\nif not exist "%DST%" mkdir "%DST%"\nrobocopy "%SRC%" "%DST%" /e /r:2 /w:3 /xd node_modules\necho Backup complete with code %ERRORLEVEL%\nendlocal`,
    menu: `@echo off\n:menu\ncls\necho === WINDOWS TOOLKIT ===\necho [1] Flush DNS\necho [2] Check Network IP\necho [3] Exit\nchoice /c 123 /n /m "Choose option: "\nif errorlevel 3 goto :eof\nif errorlevel 2 (ipconfig /all & pause & goto :menu)\nif errorlevel 1 (ipconfig /flushdns & pause & goto :menu)`,
    pitfalls: `for %i in (*.txt) do echo %i\nif %ENV%==prod echo Production\nnpm install\nsc config Spooler start=disabled\nsetx PATH "C:\\MyTools"`,
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const p = JSON.parse(raw);
      return {
        ...DEFAULT_PREFS,
        ...p,
        learned: Array.isArray(p.learned) ? p.learned : [],
        saved: Array.isArray(p.saved) ? p.saved : [],
        completedChallenges: Array.isArray(p.completedChallenges) ? p.completedChallenges : [],
        completedPlaybookSteps: Array.isArray(p.completedPlaybookSteps) ? p.completedPlaybookSteps : [],
        flashcards: p.flashcards && typeof p.flashcards === 'object' ? p.flashcards : {},
        notes: p.notes && typeof p.notes === 'object' ? p.notes : {},
        quizBest: Number.isFinite(Number(p.quizBest)) ? Number(p.quizBest) : 0,
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderInlineCode(text) {
    return esc(text).replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  }

  const state = {
    bundle: null,
    prefs: loadPrefs(),
    route: 'home',
    filters: { level: 'all', category: 'all', status: 'all', q: '', sort: 'order' },
    sandboxTab: 'terminal',
    batchCode: BATCH_TEMPLATES.backup,
    quizTab: 'quiz',
    quizLevel: 'all',
    quizQuestions: [],
    quizIndex: 0,
    quizScore: 0,
    quizStreak: 0,
    quizAnswered: null,
    quizDone: false,
    flashLevel: 'all',
    flashFlipped: false,
    flashCurrentId: null,
    detailOsTab: 'cmd',
    builderSelectedFlags: [],
    lastFocusedEl: null,
    sandbox: new window.CmdSandbox(),
    sandboxLog: [
      { text: 'Microsoft Windows [Version 10.0.26100.2894]', kind: 'info' },
      { text: 'CMD For All Interactive Sandbox — safe in-memory terminal.', kind: 'info' },
      { text: 'Toggle Standard vs Admin mode above to test real UAC permissions.\n', kind: 'out' },
    ],
    sandboxHistIdx: -1,
    activeDetailId: null,
    deferredInstallPrompt: null,
    swWaiting: null,
  };

  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    state.prefs.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    document.getElementById('meta-theme-color')?.setAttribute('content', t === 'light' ? '#f4f7fb' : '#0b0f14');
    const iconEl = document.getElementById('theme-icon');
    if (iconEl) iconEl.innerHTML = t === 'light' ? ICONS.moon : ICONS.sun;
    savePrefs(state.prefs);
  }

  function showToast(message, actionLabel, onAction) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(message)}</span>`;
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        el.remove();
      });
      el.appendChild(btn);
    }
    region.appendChild(el);
    setTimeout(() => el.remove(), actionLabel ? 8000 : 2500);
  }

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    if (btn) {
      if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn.classList.add('copied');
      btn.innerHTML = `${ICONS.check} Copied`;
      btn._copyTimer = setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = btn.dataset.origHtml;
        delete btn._copyTimer;
      }, 1400);
    } else {
      showToast('Copied to clipboard');
    }
  }

  function getCommand(id) {
    if (!state.bundle) return null;
    const lower = String(id || '').toLowerCase();
    return (
      state.bundle.commands.find((c) => c.id.toLowerCase() === lower) ||
      state.bundle.commands.find((c) => (c.aliases || []).some((a) => a.toLowerCase() === lower)) ||
      null
    );
  }

  function getLevelStats(level) {
    const list = state.bundle.commands.filter((c) => c.level === level);
    const done = list.filter((c) => state.prefs.learned.includes(c.id)).length;
    return { total: list.length, done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
  }

  function getFilteredCommands() {
    const { level, category, status, q, sort } = state.filters;
    const query = q.trim();
    let list = state.bundle.commands.slice();

    if (level !== 'all') list = list.filter((c) => c.level === level);
    if (category !== 'all') list = list.filter((c) => c.category === category);
    if (status === 'learned') list = list.filter((c) => state.prefs.learned.includes(c.id));
    if (status === 'unlearned') list = list.filter((c) => !state.prefs.learned.includes(c.id));
    if (status === 'saved') list = list.filter((c) => state.prefs.saved.includes(c.id));
    if (status === 'admin') list = list.filter((c) => c.adminRequired);
    if (status === 'safe') list = list.filter((c) => !c.destructive && !c.adminRequired);
    if (status === 'destructive') list = list.filter((c) => c.destructive);

    if (query) {
      const scored = list
        .map((cmd) => ({ cmd, score: FEAT.fuzzyScore ? FEAT.fuzzyScore(cmd, query) : 1 }))
        .filter((item) => item.score > 0);
      scored.sort((a, b) => b.score - a.score || a.cmd.order - b.cmd.order);
      return scored.map((item) => item.cmd);
    }

    if (sort === 'alpha') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'level') {
      const rank = { beginner: 0, intermediate: 1, advanced: 2 };
      list.sort((a, b) => rank[a.level] - rank[b.level] || a.name.localeCompare(b.name));
    } else list.sort((a, b) => a.order - b.order);

    return list;
  }

  function updatePageTitle(route, cmd) {
    if (cmd) {
      document.title = `${cmd.name} — Windows CMD Command Guide | CMD For All`;
      return;
    }
    const map = {
      home: 'CMD For All — Learn Windows Command Prompt (Beginner to Advanced)',
      commands: 'All Windows CMD Commands | CMD For All',
      playbooks: 'Scenario Playbooks & Workflows | CMD For All',
      sandbox: 'Interactive CMD Sandbox & Batch Checker | CMD For All',
      quiz: 'Quiz, Flashcards & Cheat Sheet | CMD For All',
      saved: 'Saved Commands & Progress | CMD For All',
    };
    document.title = map[route] || map.home;
  }

  function parsePath(pathname) {
    const clean = pathname.replace(/\/+$/, '') || '/';
    if (clean.startsWith('/commands/')) {
      try {
        return { route: 'commands', cmdId: decodeURIComponent(clean.slice('/commands/'.length)) };
      } catch {
        return { route: 'commands', cmdId: null };
      }
    }
    if (clean === '/commands') return { route: 'commands', cmdId: null };
    if (clean === '/playbooks') return { route: 'playbooks', cmdId: null };
    if (clean === '/sandbox') return { route: 'sandbox', cmdId: null };
    if (clean === '/quiz') return { route: 'quiz', cmdId: null };
    if (clean === '/saved') return { route: 'saved', cmdId: null };
    return { route: 'home', cmdId: null };
  }

  function setRoute(route, opts = {}) {
    state.route = route;
    if (opts.level) state.filters.level = opts.level;
    if (opts.category) state.filters.category = opts.category;
    if (opts.status) state.filters.status = opts.status;

    const pathMap = {
      home: '/',
      commands: '/commands',
      playbooks: '/playbooks',
      sandbox: '/sandbox',
      quiz: '/quiz',
      saved: '/saved',
    };
    const nextPath = opts.cmdId ? `/commands/${encodeURIComponent(opts.cmdId)}` : pathMap[route] || '/';
    if (!opts.skipPush && window.location.pathname !== nextPath) {
      history.pushState({ route, cmdId: opts.cmdId || null }, '', nextPath);
    }

    document.querySelectorAll('[data-nav]').forEach((el) => {
      const isActive = el.dataset.nav === route || (route === 'playbooks' && el.classList.contains('bottom-nav-item') && el.dataset.nav === 'commands');
      el.classList.toggle('active', isActive);
    });

    if (route === 'quiz' && !state.quizQuestions.length) initQuiz(state.quizLevel);
    if (route === 'quiz' && !state.flashCurrentId) pickNextFlashcard();

    updatePageTitle(route, null);
    render();
    if (!opts.preserveScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    if (opts.focusSearch) {
      requestAnimationFrame(() => document.getElementById('cmd-search-input')?.focus());
    }
  }

  function renderCmdCard(cmd) {
    const isLearned = state.prefs.learned.includes(cmd.id);
    const isSaved = state.prefs.saved.includes(cmd.id);
    const aliasText = cmd.aliases?.length ? `<span class="cmd-alias">(${esc(cmd.aliases.join(', '))})</span>` : '';
    const extraBadges = [
      cmd.adminRequired ? `<span class="badge badge-admin" title="Requires Administrator">${ICONS.shield} Admin</span>` : '',
      cmd.destructive ? `<span class="badge badge-danger" title="Modifies or deletes data">Caution</span>` : '',
    ].filter(Boolean).join('');

    return `
      <button type="button" class="cmd-card ${isLearned ? 'is-learned' : ''}" data-open-cmd="${esc(cmd.id)}">
        <div class="cmd-card-head">
          <div class="cmd-title-group">
            <span class="cmd-name">${esc(cmd.name)}</span>${aliasText}
          </div>
          <div class="cmd-badges">
            <span class="badge badge-${cmd.level}">${cmd.level}</span>
          </div>
        </div>
        <p class="cmd-summary">${renderInlineCode(cmd.summary)}</p>
        <div class="cmd-syntax-preview">${esc(cmd.syntax)}</div>
        <div class="cmd-flags-row">
          ${extraBadges || `<span class="badge badge-neutral">Safe</span>`}
        </div>
        <div class="cmd-card-foot">
          <span class="cmd-card-meta">${esc(cmd.category)} · ${cmd.examples.length} ex</span>
          <span class="mini-status ${isLearned ? 'learned' : ''}">
            ${isLearned ? `${ICONS.check} Learned` : isSaved ? 'Saved' : 'Open →'}
          </span>
        </div>
      </button>
    `;
  }

  // ── Views ──────────────────────────────────────────────────────────────
  function renderHome() {
    const counts = state.bundle.meta.counts;
    const totalLearned = state.prefs.learned.length;
    const totalPct = Math.round((totalLearned / counts.total) * 100);
    const beg = getLevelStats('beginner');
    const inter = getLevelStats('intermediate');
    const adv = getLevelStats('advanced');

    return `
      <div class="fade-in">
        <section class="hero">
          <div style="display:flex;flex-direction:column;gap:14px;">
            <span class="hero-badge">${ICONS.terminal} Offline-Ready Interactive PWA</span>
            <h1>Master <span class="hero-gradient">Windows CMD</span> from Zero to Pro</h1>
            <p>
              Learn ${counts.total} Command Prompt commands with ${counts.examples} real examples, interactive flag builder, PowerShell &amp; Linux equivalents, scenario playbooks, UAC-aware sandbox, batch pitfall checker, quizzes, and spaced-repetition flashcards.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-primary" data-jump-level="beginner">
                ${totalLearned > 0 ? 'Continue Learning' : 'Start Beginner Track'} ${ICONS.arrowRight}
              </button>
              <button type="button" class="btn btn-secondary" data-nav="playbooks">
                Scenario Playbooks
              </button>
              <button type="button" class="btn btn-secondary" data-nav="sandbox">
                ${ICONS.play} Sandbox
              </button>
            </div>
          </div>

          <div class="hero-terminal" aria-label="Sample Command Prompt session">
            <div class="term-chrome">
              <div class="term-dots"><i></i><i></i><i></i></div>
              <span>Administrator: Command Prompt</span>
              <span>C:\\</span>
            </div>
            <div class="term-body">
              <div><span class="term-prompt">C:\\Users\\Learner&gt;</span> certutil -hashfile app.zip SHA256</div>
              <div class="term-ok">8f3d9a4c21e7...fe12c (verified)</div>
              <div style="margin-top:6px;"><span class="term-prompt">C:\\Users\\Learner&gt;</span> netstat -ano | findstr :3000</div>
              <div class="term-out">TCP  0.0.0.0:3000  LISTENING  12480</div>
              <div style="margin-top:6px;"><span class="term-prompt">C:\\Users\\Learner&gt;</span> dism /Online /Cleanup-Image /CheckHealth</div>
              <div class="term-ok">No component store corruption detected.</div>
            </div>
          </div>
        </section>

        <div class="hero-stats">
          <div class="stat-tile">
            <div class="stat-value">${counts.total}</div>
            <div class="stat-label">Commands</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${counts.examples}</div>
            <div class="stat-label">Real Examples</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${totalPct}%</div>
            <div class="stat-label">${totalLearned} Learned</div>
          </div>
        </div>

        <section class="section">
          <div class="section-head">
            <h2>Choose Your Learning Track</h2>
            <button type="button" class="section-link" data-jump-level="all">View all ${ICONS.arrowRight}</button>
          </div>
          <div class="tracks-grid">
            <button type="button" class="track-card beginner" data-jump-level="beginner">
              <div class="track-top">
                <span class="track-tag">Level 1 · Beginner</span>
                <span class="track-count">${beg.total} commands</span>
              </div>
              <h3>Everyday Essentials</h3>
              <p>Navigation, files, folders, reading text, launching apps, UTF-8 encoding, and interactive menus.</p>
              <div class="progress-row">
                <div class="progress-meta"><span>${beg.done} of ${beg.total} learned</span><span>${beg.pct}%</span></div>
                <div class="progress-bar"><div class="progress-fill" style="width:${beg.pct}%"></div></div>
              </div>
            </button>

            <button type="button" class="track-card intermediate" data-jump-level="intermediate">
              <div class="track-top">
                <span class="track-tag">Level 2 · Intermediate</span>
                <span class="track-count">${inter.total} commands</span>
              </div>
              <h3>Power User &amp; Networking</h3>
              <p>Robocopy backups, curl, tar, SSH/SCP, Winget, SHA256 hashes, DNS/IP diagnostics, ports, and benchmarks.</p>
              <div class="progress-row">
                <div class="progress-meta"><span>${inter.done} of ${inter.total} learned</span><span>${inter.pct}%</span></div>
                <div class="progress-bar"><div class="progress-fill" style="width:${inter.pct}%"></div></div>
              </div>
            </button>

            <button type="button" class="track-card advanced" data-jump-level="advanced">
              <div class="track-top">
                <span class="track-tag">Level 3 · Advanced</span>
                <span class="track-count">${adv.total} commands</span>
              </div>
              <h3>Admin, Repair &amp; Batch Scripting</h3>
              <p>SFC/DISM, bcdboot, BitLocker, packet capture, ACL permissions, drivers, registry, loops, and automation.</p>
              <div class="progress-row">
                <div class="progress-meta"><span>${adv.done} of ${adv.total} learned</span><span>${adv.pct}%</span></div>
                <div class="progress-bar"><div class="progress-fill" style="width:${adv.pct}%"></div></div>
              </div>
            </button>
          </div>
        </section>

        <section class="section">
          <div class="section-head">
            <h2>Quick Start Essentials</h2>
            <button type="button" class="section-link" data-open-cheat="true">Cheat sheet ${ICONS.arrowRight}</button>
          </div>
          <div class="guides-grid">
            ${state.bundle.guides
              .map(
                (g) => `
              <article class="guide-card">
                <span class="badge badge-${g.level}">${g.level}</span>
                <h3>${esc(g.title)}</h3>
                <ol>${g.steps.map((s) => `<li>${renderInlineCode(s)}</li>`).join('')}</ol>
              </article>
            `
              )
              .join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderCommandsView() {
    const filtered = getFilteredCommands();
    const { level, category, status, q, sort } = state.filters;

    return `
      <div class="fade-in">
        <div class="page-header">
          <h1>Command Reference</h1>
          <p>Typo-tolerant &amp; intent search — try <em>"wifi password"</em>, <em>"stuck port"</em>, <em>"zip folder"</em>, or <em>"blue screen"</em>.</p>
        </div>

        <div class="filter-panel">
          <div class="search-box">
            <span class="search-icon">${ICONS.search}</span>
            <input
              id="cmd-search-input"
              type="search"
              class="search-input"
              placeholder="Search commands, flags, symptoms, PowerShell or Bash…"
              value="${esc(q)}"
              autocomplete="off"
              aria-label="Search commands"
            />
            <button type="button" class="clear-search-btn" id="clear-search-btn" aria-label="Clear search" ${q ? '' : 'hidden'}>×</button>
          </div>

          <div class="chip-row" role="tablist" aria-label="Filter by difficulty">
            ${['all', 'beginner', 'intermediate', 'advanced']
              .map((lvl) => {
                const count = lvl === 'all' ? state.bundle.meta.counts.total : state.bundle.meta.counts[lvl];
                const label = lvl === 'all' ? 'All Levels' : lvl[0].toUpperCase() + lvl.slice(1);
                return `<button type="button" class="chip ${level === lvl ? `active lvl-${lvl}` : ''}" data-filter-level="${lvl}">${label} (${count})</button>`;
              })
              .join('')}
          </div>

          <div class="chip-row" aria-label="Filter by safety">
            ${[
              ['all', 'All Safety'],
              ['safe', 'Safe / Read-Only'],
              ['admin', 'Admin Only'],
              ['destructive', 'Caution / Destructive'],
              ['learned', 'Learned'],
              ['saved', 'Saved'],
            ]
              .map(([val, label]) => `<button type="button" class="chip ${status === val ? 'active' : ''}" data-filter-status="${val}">${label}</button>`)
              .join('')}
          </div>

          <div class="filter-controls">
            <select class="select-input" id="filter-category" aria-label="Filter by category">
              <option value="all" ${category === 'all' ? 'selected' : ''}>All Categories</option>
              ${state.bundle.categories
                .map((c) => `<option value="${esc(c.name)}" ${category === c.name ? 'selected' : ''}>${esc(c.name)} (${c.count})</option>`)
                .join('')}
            </select>

            <select class="select-input" id="filter-sort" aria-label="Sort commands">
              <option value="order" ${sort === 'order' ? 'selected' : ''}>Learning Order</option>
              <option value="alpha" ${sort === 'alpha' ? 'selected' : ''}>A – Z</option>
              <option value="level" ${sort === 'level' ? 'selected' : ''}>Difficulty</option>
            </select>

            <span class="results-meta" id="results-meta">${filtered.length} result${filtered.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        <div id="cmd-results-container">
          ${renderCommandsGrid(filtered)}
        </div>
      </div>
    `;
  }

  function renderCommandsGrid(list) {
    if (!list.length) {
      return `
        <div class="empty-state">
          <h3>No matching commands</h3>
          <p>Try a broader keyword or reset your active filters.</p>
          <button type="button" class="btn btn-secondary" id="reset-filters-btn">Reset Filters</button>
        </div>
      `;
    }
    return `<div class="cmd-grid">${list.map(renderCmdCard).join('')}</div>`;
  }

  function renderPlaybooksView() {
    const playbooks = state.bundle.playbooks || [];
    return `
      <div class="fade-in">
        <div class="page-header">
          <h1>Scenario Playbooks</h1>
          <p>Real-world multi-command workflows to solve everyday Windows, networking, backup, and repair problems.</p>
        </div>

        <div class="playbooks-grid">
          ${playbooks
            .map(
              (pb) => `
            <article class="playbook-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;align-items:center;">
                  <span class="badge badge-${pb.level}">${pb.level}</span>
                  ${pb.adminRecommended ? `<span class="badge badge-admin">${ICONS.shield} Admin</span>` : ''}
                </div>
                <span class="track-count">~${esc(pb.estimatedTime)}</span>
              </div>
              <div>
                <h2 style="margin:0 0 4px;font-size:1.12rem;">${esc(pb.title)}</h2>
                <p style="margin:0;color:var(--text-secondary);font-size:0.86rem;">${renderInlineCode(pb.summary)}</p>
              </div>
              <div class="playbook-steps">
                ${pb.steps
                  .map((st, idx) => {
                    const key = `${pb.id}:${idx}`;
                    const done = state.prefs.completedPlaybookSteps.includes(key);
                    return `
                    <div class="playbook-step ${done ? 'done' : ''}">
                      <input type="checkbox" class="pb-check" data-pb-step="${esc(key)}" ${done ? 'checked' : ''} aria-label="Mark step ${idx + 1} done" />
                      <div class="pb-body">
                        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                          <strong style="font-size:0.88rem;">${idx + 1}. ${esc(st.title)}</strong>
                          ${st.cmdId ? `<button type="button" class="section-link mono" style="font-size:0.74rem;" data-open-cmd="${esc(st.cmdId)}">${esc(st.cmdId)} →</button>` : ''}
                        </div>
                        <div class="code-block">
                          <div class="code-block-head">
                            <span>Command</span>
                            <button type="button" class="copy-btn" data-copy-text="${esc(st.command)}">${ICONS.copy} Copy</button>
                          </div>
                          <pre style="padding:8px 10px;font-size:0.78rem;">${esc(st.command)}</pre>
                        </div>
                        <div style="font-size:0.78rem;color:var(--text-muted);">${renderInlineCode(st.note)}</div>
                      </div>
                    </div>
                  `;
                  })
                  .join('')}
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function renderSandboxView() {
    const tab = state.sandboxTab;

    let body = '';
    if (tab === 'batch') {
      const issues = FEAT.lintBatchScript ? FEAT.lintBatchScript(state.batchCode) : [];
      body = `
        <div class="batch-layout">
          <div class="terminal-window">
            <div class="term-chrome">
              <div class="term-dots"><i></i><i></i><i></i></div>
              <span>script.bat — Batch Pitfall Checker</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="copy-btn" id="download-bat-btn">${ICONS.download} Download .bat</button>
              </div>
            </div>
            <textarea class="batch-editor" id="batch-editor" spellcheck="false" aria-label="Batch script editor">${esc(state.batchCode)}</textarea>
            <div class="quick-cmds">
              <button type="button" class="quick-cmd-btn" data-batch-tpl="backup">Template: Backup</button>
              <button type="button" class="quick-cmd-btn" data-batch-tpl="menu">Template: Menu</button>
              <button type="button" class="quick-cmd-btn" data-batch-tpl="pitfalls">Demo: Common Bugs</button>
            </div>
          </div>

          <aside>
            <div class="section-head" style="margin-top:0;">
              <h2>Live Pitfall Diagnostics</h2>
              <span class="track-count" id="batch-lint-count">${issues.length} item${issues.length === 1 ? '' : 's'}</span>
            </div>
            <div class="lint-list" id="batch-lint-list">
              ${renderLintIssues(issues)}
            </div>
          </aside>
        </div>
      `;
    } else {
      const quickCmds = ['dir /a', 'for /l %i in (1,1,4) do echo Step %i', 'if exist welcome.txt echo Found!', 'robocopy Docs Backup /l', 'ipconfig /flushdns', 'netstat -ano | findstr 3000', 'curl -I https://example.com', 'certutil -hashfile welcome.txt SHA256', 'sfc /scannow', 'cls'];
      const doneCount = state.prefs.completedChallenges.length;
      const errCode = state.sandbox.getErrorLevel();

      body = `
        <div class="sandbox-layout">
          <div class="terminal-window">
            <div class="term-chrome">
              <div class="term-dots"><i></i><i></i><i></i></div>
              <span>${state.sandbox.isAdmin ? 'Administrator: ' : ''}Command Prompt (Sandbox)</span>
              <button type="button" class="copy-btn" id="reset-sandbox-btn">Reset</button>
            </div>
            <div class="uac-bar">
              <button type="button" class="uac-pill ${state.sandbox.isAdmin ? 'admin-on' : ''}" id="toggle-uac-btn" title="Toggle Administrator elevation">
                ${ICONS.shield} ${state.sandbox.isAdmin ? 'Mode: Administrator' : 'Mode: Standard User'}
              </button>
              <span class="err-pill ${errCode !== '0' ? 'nonzero' : ''}" id="sandbox-err-pill">%ERRORLEVEL% = ${esc(errCode)}</span>
            </div>
            <div class="terminal-output" id="sandbox-output">
              ${state.sandboxLog.map((l) => `<div class="term-line term-line-${l.kind}">${esc(l.text)}</div>`).join('')}
            </div>
            <form class="terminal-input-row" id="sandbox-form" autocomplete="off">
              <span class="term-cwd" id="sandbox-cwd">${esc(state.sandbox.getPrompt())}</span>
              <input
                type="text"
                class="term-input"
                id="sandbox-input"
                placeholder="Type a command (e.g. dir /a)…"
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                aria-label="CMD sandbox input"
              />
            </form>
            <div class="quick-cmds" aria-label="Quick command shortcuts">
              ${quickCmds.map((q) => `<button type="button" class="quick-cmd-btn" data-run-quick="${esc(q)}">${esc(q)}</button>`).join('')}
            </div>
          </div>

          <aside>
            <div class="section-head" style="margin-top:0;">
              <h2>Practice Missions</h2>
              <span class="track-count">${doneCount}/${state.bundle.challenges.length}</span>
            </div>
            <div class="challenge-list">
              ${state.bundle.challenges
                .map((ch) => {
                  const done = state.prefs.completedChallenges.includes(ch.id);
                  return `
                    <div class="challenge-card ${done ? 'done' : ''}">
                      <div class="challenge-head">
                        <span class="badge badge-${ch.level}">${ch.level}</span>
                        ${done ? `<span class="badge badge-learned">${ICONS.check} Complete</span>` : ''}
                      </div>
                      <h3>${esc(ch.title)}</h3>
                      <p>${renderInlineCode(ch.goal)}</p>
                      <div style="font-size:0.76rem;color:var(--text-muted);">${renderInlineCode(ch.hint)}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </aside>
        </div>
      `;
    }

    return `
      <div class="fade-in">
        <div class="page-header">
          <h1>Sandbox &amp; Batch Builder</h1>
          <p>Test commands safely with simulated UAC permissions, or write <code class="inline-code">.bat</code> scripts with live pitfall checks.</p>
        </div>
        <div class="subtabs">
          <button type="button" class="subtab ${tab === 'terminal' ? 'active' : ''}" data-sandbox-tab="terminal">CMD Terminal</button>
          <button type="button" class="subtab ${tab === 'batch' ? 'active' : ''}" data-sandbox-tab="batch">Batch Script Checker</button>
        </div>
        ${body}
      </div>
    `;
  }

  function renderLintIssues(issues) {
    if (!issues.length) {
      return '<div class="lint-item ok"><strong>Looks great!</strong> No common CMD batch pitfalls detected.</div>';
    }
    return issues
      .map(
        (it) => `<div class="lint-item ${it.severity}"><strong>Line ${it.line} (${it.severity.toUpperCase()}):</strong> ${renderInlineCode(it.message)}</div>`
      )
      .join('');
  }

  // ── Quiz, Spaced-Repetition Flashcards & Printable Cheat Sheet ─────────
  function initQuiz(level) {
    state.quizLevel = level;
    const pool = level === 'all' ? state.bundle.quiz.slice() : state.bundle.quiz.filter((q) => q.level === level);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.quizQuestions = pool;
    state.quizIndex = 0;
    state.quizScore = 0;
    state.quizStreak = 0;
    state.quizAnswered = null;
    state.quizDone = false;
  }

  function pickNextFlashcard() {
    const pool = state.flashLevel === 'all' ? state.bundle.commands : state.bundle.commands.filter((c) => c.level === state.flashLevel);
    if (!pool.length) return;
    const now = Date.now();
    const due = pool.filter((c) => !state.prefs.flashcards[c.id] || state.prefs.flashcards[c.id].due <= now);
    const list = due.length ? due : pool;
    const pick = list[Math.floor(Math.random() * list.length)];
    state.flashCurrentId = pick.id;
    state.flashFlipped = false;
  }

  function rateFlashcard(rating) {
    const id = state.flashCurrentId;
    if (!id) return;
    const cur = state.prefs.flashcards[id] || { interval: 0, reps: 0, due: 0 };
    const day = 86400000;
    if (rating === 'again') {
      state.prefs.flashcards[id] = { interval: 0, reps: 0, due: Date.now() + 60000 };
    } else if (rating === 'good') {
      const nextInt = cur.interval === 0 ? 1 : cur.interval * 2;
      state.prefs.flashcards[id] = { interval: nextInt, reps: cur.reps + 1, due: Date.now() + nextInt * day };
    } else {
      const nextInt = cur.interval === 0 ? 4 : cur.interval * 3;
      state.prefs.flashcards[id] = { interval: nextInt, reps: cur.reps + 1, due: Date.now() + nextInt * day };
    }
    savePrefs(state.prefs);
    pickNextFlashcard();
    render();
  }

  function renderQuizView() {
    const qTab = state.quizTab;
    let bodyHtml = '';

    if (qTab === 'cheat') {
      bodyHtml = `
        <div class="no-print" style="display:flex;justify-content:flex-end;margin-bottom:12px;">
          <button type="button" class="btn btn-secondary btn-sm" id="print-cheat-btn">Print / Save PDF</button>
        </div>
        <div class="operators-grid">
          ${state.bundle.operators
            .map(
              (op) => `
            <article class="op-card">
              <div class="op-symbol">${esc(op.symbol)}</div>
              <div class="op-body">
                <strong>${esc(op.title)}</strong>
                <p>${esc(op.desc)}</p>
                <div class="op-ex">Example: <code class="inline-code">${esc(op.example)}</code></div>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      `;
    } else if (qTab === 'flashcards') {
      const card = getCommand(state.flashCurrentId) || state.bundle.commands[0];
      const pool = state.flashLevel === 'all' ? state.bundle.commands : state.bundle.commands.filter((c) => c.level === state.flashLevel);
      const mastered = pool.filter((c) => (state.prefs.flashcards[c.id]?.reps || 0) >= 1).length;

      bodyHtml = `
        <div class="flashcard-wrap">
          <div class="chip-row" style="justify-content:center;">
            ${['all', 'beginner', 'intermediate', 'advanced']
              .map((lvl) => `<button type="button" class="chip ${state.flashLevel === lvl ? `active lvl-${lvl}` : ''}" data-flash-level="${lvl}">${lvl === 'all' ? 'All' : lvl[0].toUpperCase() + lvl.slice(1)}</button>`)
              .join('')}
          </div>
          <div style="text-align:center;font-size:0.8rem;color:var(--text-muted);font-weight:600;">
            Reviewed ${mastered} of ${pool.length} in this deck · Tap card to flip
          </div>
          <button type="button" class="flashcard" id="flashcard-flip-btn" aria-label="Flip flashcard">
            <span class="badge badge-${card.level}">${card.level} · ${esc(card.category)}</span>
            ${
              !state.flashFlipped
                ? `
                  <div style="font-size:1.15rem;font-weight:700;max-width:44ch;">${renderInlineCode(card.summary)}</div>
                  <div style="font-size:0.8rem;color:var(--text-muted);">Tap to reveal the Windows CMD command</div>
                `
                : `
                  <div class="flashcard-cmd">${esc(card.name)}</div>
                  <code class="inline-code" style="font-size:0.84rem;">${esc(card.syntax)}</code>
                  <div style="font-size:0.84rem;color:var(--text-secondary);">Example: <code class="inline-code">${esc(card.examples[0]?.command.split('\n')[0] || '')}</code></div>
                `
            }
          </button>
          ${
            state.flashFlipped
              ? `
                <div class="flashcard-actions">
                  <button type="button" class="btn btn-danger btn-sm" data-flash-rate="again">Again (1m)</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-flash-rate="good">Good (1d+)</button>
                  <button type="button" class="btn btn-primary btn-sm" data-flash-rate="easy">Easy (4d+)</button>
                </div>
              `
              : `<button type="button" class="btn btn-secondary full-width" id="flashcard-reveal-btn">Show Answer</button>`
          }
        </div>
      `;
    } else if (state.quizDone) {
      const total = state.quizQuestions.length;
      const pct = Math.round((state.quizScore / total) * 100);
      bodyHtml = `
        <div class="quiz-card" style="text-align:center;">
          <span class="badge badge-${pct >= 80 ? 'beginner' : pct >= 50 ? 'intermediate' : 'advanced'}">Quiz Complete</span>
          <h2 style="margin:12px 0 6px;font-size:2rem;">${state.quizScore} / ${total} (${pct}%)</h2>
          <p class="muted">${pct >= 80 ? 'Outstanding command mastery!' : pct >= 50 ? 'Solid progress! Try a few more commands in the sandbox.' : 'Keep practicing — you’ve got this!'}</p>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="quiz-restart-btn">Play Again</button>
            <button type="button" class="btn btn-secondary" data-nav="commands">Review Commands</button>
          </div>
        </div>
      `;
    } else {
      const q = state.quizQuestions[state.quizIndex];
      const total = state.quizQuestions.length;
      const pct = Math.round((state.quizIndex / total) * 100);
      bodyHtml = `
        <div class="chip-row" style="margin-bottom:12px;">
          ${['all', 'beginner', 'intermediate', 'advanced']
            .map((lvl) => `<button type="button" class="chip ${state.quizLevel === lvl ? `active lvl-${lvl}` : ''}" data-quiz-level="${lvl}">${lvl === 'all' ? 'Mixed' : lvl[0].toUpperCase() + lvl.slice(1)}</button>`)
            .join('')}
        </div>
        <div class="quiz-card">
          <div class="quiz-top">
            <span class="badge badge-${q.level}">${q.level}</span>
            <span class="track-count">Question ${state.quizIndex + 1} of ${total} · Score ${state.quizScore} · Streak ${state.quizStreak}</span>
          </div>
          <div class="progress-bar" style="margin-bottom:12px;"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="quiz-question">${renderInlineCode(q.question)}</div>
          <div class="quiz-options">
            ${q.options
              .map((opt, idx) => {
                let cls = 'quiz-option';
                if (state.quizAnswered !== null) {
                  if (idx === q.answer) cls += ' correct';
                  else if (idx === state.quizAnswered) cls += ' wrong';
                }
                return `<button type="button" class="${cls}" data-quiz-opt="${idx}" ${state.quizAnswered !== null ? 'disabled' : ''}>${esc(opt)}</button>`;
              })
              .join('')}
          </div>
          ${
            state.quizAnswered !== null
              ? `
            <div class="quiz-feedback">
              <strong>${state.quizAnswered === q.answer ? 'Correct!' : 'Not quite:'}</strong>
              ${renderInlineCode(q.explanation)}
              <div style="margin-top:12px;">
                <button type="button" class="btn btn-primary btn-sm" id="quiz-next-btn">
                  ${state.quizIndex + 1 < total ? 'Next Question' : 'See Final Score'} ${ICONS.arrowRight}
                </button>
              </div>
            </div>
          `
              : ''
          }
        </div>
      `;
    }

    return `
      <div class="fade-in">
        <div class="page-header">
          <h1>Quiz, Flashcards &amp; Cheat Sheet</h1>
          <p>Practice active recall with quizzes and spaced-repetition flashcards, or print a quick reference sheet.</p>
        </div>
        <div class="subtabs no-print">
          <button type="button" class="subtab ${qTab === 'quiz' ? 'active' : ''}" data-quiz-tab="quiz">Quiz</button>
          <button type="button" class="subtab ${qTab === 'flashcards' ? 'active' : ''}" data-quiz-tab="flashcards">Flashcards</button>
          <button type="button" class="subtab ${qTab === 'cheat' ? 'active' : ''}" data-quiz-tab="cheat">Cheat Sheet</button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderSavedView() {
    const total = state.bundle.meta.counts.total;
    const learnedCount = state.prefs.learned.length;
    const overallPct = Math.round((learnedCount / total) * 100);
    const savedCmds = state.prefs.saved.map(getCommand).filter(Boolean);
    const notedCmds = Object.keys(state.prefs.notes).filter((id) => state.prefs.notes[id]?.trim()).map(getCommand).filter(Boolean);

    return `
      <div class="fade-in">
        <div class="page-header">
          <h1>Saved &amp; Progress</h1>
          <p>All progress, bookmarks, playbook checklists, flashcards, and notes stay offline on your device.</p>
        </div>

        <section class="progress-summary-card">
          <div class="progress-row">
            <div class="progress-meta">
              <strong style="color:var(--text);font-size:0.95rem;">Overall Mastery</strong>
              <span>${learnedCount} / ${total} (${overallPct}%)</span>
            </div>
            <div class="progress-bar" style="height:10px;"><div class="progress-fill" style="width:${overallPct}%"></div></div>
          </div>

          <div class="tracks-grid">
            ${['beginner', 'intermediate', 'advanced']
              .map((lvl) => {
                const st = getLevelStats(lvl);
                const colorVar = lvl === 'beginner' ? '--beg' : lvl === 'intermediate' ? '--int' : '--adv';
                return `
                  <div class="meta-box">
                    <strong>${lvl}</strong>
                    <div style="font-size:1.1rem;font-weight:800;margin-bottom:6px;">${st.done} / ${st.total} (${st.pct}%)</div>
                    <div class="progress-bar"><div class="progress-fill" style="width:${st.pct}%;background:var(${colorVar});"></div></div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="saved-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="export-progress-btn">${ICONS.download} Export Progress</button>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
              ${ICONS.upload} Import Progress
              <input type="file" id="import-progress-input" accept="application/json" hidden />
            </label>
            <button type="button" class="btn btn-secondary btn-sm" id="manual-install-btn">Install App Guide</button>
            <button type="button" class="btn btn-danger btn-sm" id="reset-progress-btn">Reset All Data</button>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><h2>Bookmarked Commands (${savedCmds.length})</h2></div>
          ${
            savedCmds.length
              ? `<div class="cmd-grid">${savedCmds.map(renderCmdCard).join('')}</div>`
              : `<div class="empty-state"><h3>No bookmarks yet</h3><p>Open any command and tap Save to keep it handy here.</p><button type="button" class="btn btn-secondary" data-nav="commands">Browse Commands</button></div>`
          }
        </section>

        ${
          notedCmds.length
            ? `
          <section class="section">
            <div class="section-head"><h2>Your Personal Notes (${notedCmds.length})</h2></div>
            <div class="guides-grid">
              ${notedCmds
                .map(
                  (c) => `
                <article class="guide-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <button type="button" class="section-link mono" data-open-cmd="${esc(c.id)}" style="font-size:1rem;">${esc(c.name)}</button>
                    <span class="badge badge-${c.level}">${c.level}</span>
                  </div>
                  <p style="margin:0;color:var(--text-secondary);font-size:0.86rem;white-space:pre-wrap;">${esc(state.prefs.notes[c.id])}</p>
                </article>
              `
                )
                .join('')}
            </div>
          </section>
        `
            : ''
        }
      </div>
    `;
  }

  // ── Command Detail Sheet (Flag Builder + Syntax Anatomy + OS Switcher + Deep Link) ──
  function openCommandDetail(id, opts = {}) {
    const cmd = getCommand(id);
    if (!cmd) return;

    if (!state.activeDetailId) state.lastFocusedEl = document.activeElement;
    if (state.activeDetailId !== cmd.id) {
      state.builderSelectedFlags = [];
      state.detailOsTab = 'cmd';
    }
    state.activeDetailId = cmd.id;

    const deepUrl = `/commands/${encodeURIComponent(cmd.id)}`;
    if (!opts.skipPush && window.location.pathname !== deepUrl) {
      history.pushState({ route: state.route, cmdId: cmd.id }, '', deepUrl);
    }
    updatePageTitle(state.route, cmd);

    const all = state.bundle.commands;
    const idx = all.findIndex((c) => c.id === cmd.id);
    const prev = idx > 0 ? all[idx - 1] : null;
    const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
    const isLearned = state.prefs.learned.includes(cmd.id);
    const isSaved = state.prefs.saved.includes(cmd.id);
    const note = state.prefs.notes[cmd.id] || '';
    const builderFlags = FEAT.getBuilderFlags ? FEAT.getBuilderFlags(cmd) : [];
    const builtCmd = [cmd.name, ...state.builderSelectedFlags].join(' ');
    const shareUrl = `${window.location.origin}${deepUrl}`;

    const osValue =
      state.detailOsTab === 'powershell'
        ? cmd.powershell || 'Same native command works in PowerShell'
        : state.detailOsTab === 'bash'
        ? cmd.bash || '—'
        : builtCmd;

    const backdrop = document.getElementById('detail-backdrop');
    const content = document.getElementById('detail-content');

    content.innerHTML = `
      <div class="detail-head">
        <div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <span class="badge badge-${cmd.level}">${cmd.level}</span>
            <span class="badge badge-neutral">${esc(cmd.category)}</span>
            ${cmd.adminRequired ? `<span class="badge badge-admin">${ICONS.shield} Admin Required</span>` : ''}
            ${cmd.destructive ? `<span class="badge badge-danger">${ICONS.alert} Caution</span>` : ''}
          </div>
          <h2 class="detail-title" id="detail-title">${esc(cmd.name)}</h2>
          ${cmd.aliases?.length ? `<div class="muted" style="margin:0;font-size:0.82rem;">Aliases: <code class="inline-code">${esc(cmd.aliases.join(', '))}</code></div>` : ''}
        </div>
        <button type="button" class="icon-btn" id="close-detail-btn" aria-label="Close details">${ICONS.close}</button>
      </div>

      <p class="detail-desc">${renderInlineCode(cmd.description)}</p>

      <div class="detail-action-row">
        <button type="button" class="btn ${isLearned ? 'btn-primary' : 'btn-secondary'} btn-sm" id="toggle-learned-btn">
          ${ICONS.check} ${isLearned ? 'Learned' : 'Mark as Learned'}
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="toggle-saved-btn">
          ${isSaved ? ICONS.bookmarkFill : ICONS.bookmark} ${isSaved ? 'Saved' : 'Save'}
        </button>
        <button type="button" class="btn btn-secondary btn-sm" data-copy-text="${esc(shareUrl)}">
          ${ICONS.copy} Copy Link
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="try-in-sandbox-btn">
          ${ICONS.terminal} Try in Sandbox
        </button>
      </div>

      ${
        cmd.warnings?.length
          ? `
        <div class="warning-box">
          <div style="flex-shrink:0;margin-top:2px;">${ICONS.alert}</div>
          <div>
            <strong>Safety Warning</strong>
            <ul>${cmd.warnings.map((w) => `<li>${renderInlineCode(w)}</li>`).join('')}</ul>
          </div>
        </div>
      `
          : ''
      }

      <div class="detail-section">
        <h3>Syntax Anatomy</h3>
        <div class="code-block">
          <div class="code-block-head">
            <span>Windows CMD</span>
            <button type="button" class="copy-btn" data-copy-text="${esc(cmd.syntax)}">${ICONS.copy} Copy</button>
          </div>
          <pre>${FEAT.highlightSyntax ? FEAT.highlightSyntax(cmd.syntax) : esc(cmd.syntax)}</pre>
        </div>
        <div class="syntax-legend">
          <span><i style="background:#38bdf8"></i>Command</span>
          <span><i style="background:#fbbf24"></i>Flag</span>
          <span><i style="background:#a5b4fc"></i>Optional</span>
          <span><i style="background:#34d399"></i>Quoted</span>
          <span><i style="background:#fb7185"></i>Operator</span>
        </div>
      </div>

      ${
        builderFlags.length
          ? `
        <div class="detail-section">
          <h3>Interactive Flag Builder</h3>
          <div class="flag-builder">
            <div class="builder-chips">
              ${builderFlags
                .map((f) => {
                  const active = state.builderSelectedFlags.includes(f.flag);
                  return `<button type="button" class="builder-chip ${active ? 'active' : ''}" data-toggle-flag="${esc(f.flag)}" title="${esc(f.desc)}">${esc(f.flag)}</button>`;
                })
                .join('')}
            </div>
            <div class="code-block">
              <div class="code-block-head">
                <span>Live Command</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="copy-btn" data-copy-text="${esc(builtCmd)}">${ICONS.copy} Copy</button>
                  <button type="button" class="copy-btn" id="run-built-btn">${ICONS.play} Sandbox</button>
                </div>
              </div>
              <pre>${esc(builtCmd)}</pre>
            </div>
            <p class="builder-explain">
              ${
                state.builderSelectedFlags.length
                  ? state.builderSelectedFlags
                      .map((fl) => {
                        const info = builderFlags.find((b) => b.flag === fl);
                        return `<code class="inline-code">${esc(fl)}</code> ${renderInlineCode(info?.desc || '')}`;
                      })
                      .join(' · ')
                  : 'Tap flags above to compose a custom command and see what each switch does.'
              }
            </p>
          </div>
        </div>
      `
          : ''
      }

      <div class="detail-section">
        <h3>Cross-Platform Comparison</h3>
        <div class="os-switcher">
          <div class="os-tabs">
            <button type="button" class="os-tab ${state.detailOsTab === 'cmd' ? 'active' : ''}" data-os-tab="cmd">Windows CMD</button>
            <button type="button" class="os-tab ${state.detailOsTab === 'powershell' ? 'active' : ''}" data-os-tab="powershell">PowerShell</button>
            <button type="button" class="os-tab ${state.detailOsTab === 'bash' ? 'active' : ''}" data-os-tab="bash">Linux / macOS</button>
          </div>
          <div class="os-body">
            <span>${esc(osValue)}</span>
            <button type="button" class="copy-btn" data-copy-text="${esc(osValue)}">${ICONS.copy}</button>
          </div>
        </div>
      </div>

      ${
        cmd.parameters?.length
          ? `
        <div class="detail-section">
          <h3>Parameters &amp; Flags</h3>
          <div class="params-list">
            ${cmd.parameters.map((p) => `<div class="param-row"><span class="param-flag">${esc(p.flag)}</span><span class="param-desc">${renderInlineCode(p.desc)}</span></div>`).join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="detail-section">
        <h3>Real-World Examples (${cmd.examples.length})</h3>
        ${cmd.examples
          .map(
            (ex) => `
          <div class="example-card">
            <div class="example-title">${esc(ex.title)}</div>
            <div class="code-block">
              <div class="code-block-head">
                <span>Command</span>
                <button type="button" class="copy-btn" data-copy-text="${esc(ex.command)}">${ICONS.copy} Copy</button>
              </div>
              <pre>${esc(ex.command)}</pre>
              ${ex.output ? `<pre class="code-output">${esc(ex.output)}</pre>` : ''}
            </div>
            <p class="example-exp">${renderInlineCode(ex.explanation)}</p>
          </div>
        `
          )
          .join('')}
      </div>

      ${
        cmd.tips?.length
          ? `<div class="detail-section"><h3>Tips &amp; Best Practices</h3><ul class="tips-list">${cmd.tips.map((t) => `<li>${renderInlineCode(t)}</li>`).join('')}</ul></div>`
          : ''
      }

      <div class="meta-strip">
        <div class="meta-box">
          <strong>Windows Versions</strong>
          <span>${esc(cmd.windowsVersions)}</span>
        </div>
        <div class="meta-box">
          <strong>Safety Level</strong>
          <span>${cmd.destructive ? 'Caution — modifies or deletes data' : cmd.adminRequired ? 'Requires Administrator privileges' : 'Safe for standard users'}</span>
        </div>
      </div>

      ${
        cmd.related?.length
          ? `
        <div class="detail-section">
          <h3>Related Commands</h3>
          <div style="display:flex;flex-wrap:wrap;gap:7px;">
            ${cmd.related.map((rid) => `<button type="button" class="chip mono" data-open-cmd="${esc(rid)}">${esc(rid)}</button>`).join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="detail-section">
        <h3>Personal Notes (Saved Offline)</h3>
        <textarea class="notes-textarea" id="cmd-note-input" placeholder="Write your own shortcut, reminder, or real-world snippet for ${esc(cmd.name)}…">${esc(note)}</textarea>
      </div>

      <div class="detail-pager">
        ${prev ? `<button type="button" class="btn btn-secondary btn-sm" data-open-cmd="${esc(prev.id)}">${ICONS.arrowLeft} ${esc(prev.name)}</button>` : '<span></span>'}
        ${next ? `<button type="button" class="btn btn-secondary btn-sm" data-open-cmd="${esc(next.id)}">${esc(next.name)} ${ICONS.arrowRight}</button>` : '<span></span>'}
      </div>
    `;

    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    if (!opts.keepScroll) content.scrollTop = 0;

    document.getElementById('close-detail-btn')?.addEventListener('click', closeCommandDetail);

    document.getElementById('toggle-learned-btn')?.addEventListener('click', () => {
      if (state.prefs.learned.includes(cmd.id)) {
        state.prefs.learned = state.prefs.learned.filter((x) => x !== cmd.id);
        showToast(`Unmarked ${cmd.name}`);
      } else {
        state.prefs.learned.push(cmd.id);
        showToast(`Marked ${cmd.name} as learned!`);
      }
      savePrefs(state.prefs);
      openCommandDetail(cmd.id, { skipPush: true, keepScroll: true });
      render();
    });

    document.getElementById('toggle-saved-btn')?.addEventListener('click', () => {
      if (state.prefs.saved.includes(cmd.id)) {
        state.prefs.saved = state.prefs.saved.filter((x) => x !== cmd.id);
        showToast(`Removed ${cmd.name} from saved`);
      } else {
        state.prefs.saved.push(cmd.id);
        showToast(`Saved ${cmd.name}`);
      }
      savePrefs(state.prefs);
      openCommandDetail(cmd.id, { skipPush: true, keepScroll: true });
      render();
    });

    const launchSandboxWith = (sample) => {
      closeCommandDetail({ skipPush: true });
      state.sandboxTab = 'terminal';
      setRoute('sandbox');
      requestAnimationFrame(() => {
        const inp = document.getElementById('sandbox-input');
        if (inp) {
          inp.value = sample;
          inp.focus();
        }
      });
    };

    document.getElementById('try-in-sandbox-btn')?.addEventListener('click', () => {
      launchSandboxWith(cmd.examples[0]?.command.split('\n')[0] || cmd.name);
    });

    document.getElementById('run-built-btn')?.addEventListener('click', () => {
      launchSandboxWith(builtCmd);
    });

    content.querySelectorAll('[data-toggle-flag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fl = btn.dataset.toggleFlag;
        if (state.builderSelectedFlags.includes(fl)) {
          state.builderSelectedFlags = state.builderSelectedFlags.filter((f) => f !== fl);
        } else {
          state.builderSelectedFlags.push(fl);
        }
        openCommandDetail(cmd.id, { skipPush: true, keepScroll: true });
      });
    });

    content.querySelectorAll('[data-os-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.detailOsTab = btn.dataset.osTab;
        openCommandDetail(cmd.id, { skipPush: true, keepScroll: true });
      });
    });

    document.getElementById('cmd-note-input')?.addEventListener('input', (e) => {
      const val = e.target.value;
      if (val.trim()) state.prefs.notes[cmd.id] = val;
      else delete state.prefs.notes[cmd.id];
      savePrefs(state.prefs);
    });

    if (!opts.keepScroll) {
      document.getElementById('close-detail-btn')?.focus();
    }
  }

  function closeCommandDetail(opts = {}) {
    const backdrop = document.getElementById('detail-backdrop');
    if (backdrop) backdrop.hidden = true;
    document.body.style.overflow = '';
    const hadId = state.activeDetailId;
    state.activeDetailId = null;
    updatePageTitle(state.route, null);

    if (hadId && !opts.skipPush) {
      const pathMap = { home: '/', commands: '/commands', playbooks: '/playbooks', sandbox: '/sandbox', quiz: '/quiz', saved: '/saved' };
      history.pushState({ route: state.route, cmdId: null }, '', pathMap[state.route] || '/');
    }

    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
      state.lastFocusedEl = null;
    }
  }

  function stepDetailCommand(delta) {
    if (!state.activeDetailId || !state.bundle) return;
    const all = state.bundle.commands;
    const idx = all.findIndex((c) => c.id === state.activeDetailId);
    const next = all[idx + delta];
    if (next) openCommandDetail(next.id);
  }

  // ── Sandbox Runner ─────────────────────────────────────────────────────
  function runSandboxCommand(cmdText) {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    state.sandboxLog.push({ text: `${state.sandbox.getPrompt()} ${trimmed}`, kind: 'cmd' });
    const res = state.sandbox.execute(trimmed);
    if (res.clear) state.sandboxLog = [];
    for (const line of res.lines) state.sandboxLog.push(line);
    state.sandboxHistIdx = state.sandbox.history.length;

    for (const ch of state.bundle.challenges) {
      if (state.prefs.completedChallenges.includes(ch.id)) continue;
      try {
        if (new RegExp(ch.pattern, 'i').test(trimmed)) {
          state.prefs.completedChallenges.push(ch.id);
          savePrefs(state.prefs);
          showToast(`Mission Complete: ${ch.title}!`);
        }
      } catch {
        // Ignore invalid pattern
      }
    }

    render();
    requestAnimationFrame(() => {
      const out = document.getElementById('sandbox-output');
      if (out) out.scrollTop = out.scrollHeight;
      document.getElementById('sandbox-input')?.focus();
    });
  }

  function render() {
    if (!state.bundle) return;
    const main = document.getElementById('main-content');
    if (!main) return;

    if (state.route === 'home') main.innerHTML = renderHome();
    else if (state.route === 'commands') main.innerHTML = renderCommandsView();
    else if (state.route === 'playbooks') main.innerHTML = renderPlaybooksView();
    else if (state.route === 'sandbox') main.innerHTML = renderSandboxView();
    else if (state.route === 'quiz') main.innerHTML = renderQuizView();
    else if (state.route === 'saved') main.innerHTML = renderSavedView();

    bindViewEvents();
  }

  function bindViewEvents() {
    const searchInput = document.getElementById('cmd-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.filters.q = e.target.value;
        const filtered = getFilteredCommands();
        const container = document.getElementById('cmd-results-container');
        const meta = document.getElementById('results-meta');
        if (container) container.innerHTML = renderCommandsGrid(filtered);
        if (meta) meta.textContent = `${filtered.length} result${filtered.length === 1 ? '' : 's'}`;
        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn) clearBtn.hidden = !state.filters.q;
      });
    }

    document.getElementById('clear-search-btn')?.addEventListener('click', () => {
      state.filters.q = '';
      render();
      document.getElementById('cmd-search-input')?.focus();
    });

    document.getElementById('filter-category')?.addEventListener('change', (e) => {
      state.filters.category = e.target.value;
      render();
    });

    document.getElementById('filter-sort')?.addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      render();
    });

    // Playbook checkboxes
    document.querySelectorAll('[data-pb-step]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.dataset.pbStep;
        if (cb.checked && !state.prefs.completedPlaybookSteps.includes(key)) {
          state.prefs.completedPlaybookSteps.push(key);
        } else if (!cb.checked) {
          state.prefs.completedPlaybookSteps = state.prefs.completedPlaybookSteps.filter((k) => k !== key);
        }
        savePrefs(state.prefs);
        cb.closest('.playbook-step')?.classList.toggle('done', cb.checked);
      });
    });

    // Sandbox controls
    const sbForm = document.getElementById('sandbox-form');
    const sbInput = document.getElementById('sandbox-input');
    if (sbForm && sbInput) {
      sbForm.addEventListener('submit', (e) => {
        e.preventDefault();
        runSandboxCommand(sbInput.value);
      });
      sbInput.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (state.sandboxHistIdx > 0) {
            state.sandboxHistIdx--;
            sbInput.value = state.sandbox.history[state.sandboxHistIdx] || '';
          }
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (state.sandboxHistIdx < state.sandbox.history.length - 1) {
            state.sandboxHistIdx++;
            sbInput.value = state.sandbox.history[state.sandboxHistIdx] || '';
          } else {
            state.sandboxHistIdx = state.sandbox.history.length;
            sbInput.value = '';
          }
        } else if (e.key === 'Tab') {
          e.preventDefault();
          sbInput.value = state.sandbox.autocomplete(sbInput.value);
        }
      });
      const out = document.getElementById('sandbox-output');
      if (out) out.scrollTop = out.scrollHeight;
    }

    document.getElementById('toggle-uac-btn')?.addEventListener('click', () => {
      state.sandbox.setAdmin(!state.sandbox.isAdmin);
      showToast(state.sandbox.isAdmin ? 'Switched to Administrator prompt' : 'Switched to Standard User prompt');
      render();
    });

    document.getElementById('reset-sandbox-btn')?.addEventListener('click', () => {
      state.sandbox.reset();
      state.sandboxLog = [
        { text: 'Sandbox reset. Virtual filesystem restored.', kind: 'info' },
        { text: 'Type "help" to see available commands.\n', kind: 'out' },
      ];
      render();
    });

    // Batch editor live linting
    const batchEditor = document.getElementById('batch-editor');
    if (batchEditor) {
      batchEditor.addEventListener('input', () => {
        state.batchCode = batchEditor.value;
        const list = document.getElementById('batch-lint-list');
        const countEl = document.getElementById('batch-lint-count');
        if (FEAT.lintBatchScript) {
          const issues = FEAT.lintBatchScript(state.batchCode);
          if (list) list.innerHTML = renderLintIssues(issues);
          if (countEl) countEl.textContent = `${issues.length} item${issues.length === 1 ? '' : 's'}`;
        }
      });
    }

    document.getElementById('download-bat-btn')?.addEventListener('click', () => {
      const blob = new Blob([state.batchCode.replace(/\r?\n/g, '\r\n')], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cmd-for-all-script.bat';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded cmd-for-all-script.bat');
    });

    // Quiz, Flashcards, Print Cheat Sheet
    document.getElementById('quiz-next-btn')?.addEventListener('click', () => {
      if (state.quizIndex + 1 < state.quizQuestions.length) {
        state.quizIndex++;
        state.quizAnswered = null;
      } else {
        state.quizDone = true;
        if (state.quizScore > state.prefs.quizBest) {
          state.prefs.quizBest = state.quizScore;
          savePrefs(state.prefs);
        }
      }
      render();
    });

    document.getElementById('quiz-restart-btn')?.addEventListener('click', () => {
      initQuiz(state.quizLevel);
      render();
    });

    const flipHandler = () => {
      state.flashFlipped = !state.flashFlipped;
      render();
    };
    document.getElementById('flashcard-flip-btn')?.addEventListener('click', flipHandler);
    document.getElementById('flashcard-reveal-btn')?.addEventListener('click', flipHandler);
    document.getElementById('print-cheat-btn')?.addEventListener('click', () => window.print());

    // Saved view actions
    document.getElementById('export-progress-btn')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.prefs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'cmd-for-all-progress.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Progress exported');
    });

    document.getElementById('import-progress-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Invalid shape');
          }
          state.prefs = {
            ...DEFAULT_PREFS,
            ...parsed,
            learned: Array.isArray(parsed.learned) ? parsed.learned : [],
            saved: Array.isArray(parsed.saved) ? parsed.saved : [],
            completedChallenges: Array.isArray(parsed.completedChallenges) ? parsed.completedChallenges : [],
            completedPlaybookSteps: Array.isArray(parsed.completedPlaybookSteps) ? parsed.completedPlaybookSteps : [],
            flashcards: parsed.flashcards && typeof parsed.flashcards === 'object' ? parsed.flashcards : {},
            notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
            quizBest: Number.isFinite(Number(parsed.quizBest)) ? Number(parsed.quizBest) : 0,
          };
          savePrefs(state.prefs);
          applyTheme(state.prefs.theme);
          render();
          showToast('Progress imported!');
        } catch {
          showToast('Invalid JSON backup file');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('manual-install-btn')?.addEventListener('click', () => {
      document.getElementById('install-backdrop').hidden = false;
    });

    document.getElementById('reset-progress-btn')?.addEventListener('click', () => {
      if (!window.confirm('Reset all learned commands, bookmarks, flashcards, playbooks, and notes?')) return;
      const keepTheme = state.prefs.theme;
      state.prefs = { ...DEFAULT_PREFS, theme: keepTheme };
      savePrefs(state.prefs);
      render();
      showToast('All local progress cleared');
    });
  }

  function setupTouchGestures() {
    const sheet = document.getElementById('detail-sheet');
    if (!sheet) return;
    let startX = 0;
    let startY = 0;
    let ignoreHorizontal = false;

    sheet.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      ignoreHorizontal = Boolean(e.target.closest('pre, code, .code-block, .builder-chips, .os-tabs, textarea, input'));
    }, { passive: true });

    sheet.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const scroller = document.getElementById('detail-content');
      if (dy > 95 && Math.abs(dx) < 60 && scroller && scroller.scrollTop <= 2) {
        closeCommandDetail();
      } else if (!ignoreHorizontal && Math.abs(dx) > 95 && Math.abs(dy) < 55) {
        if (dx < 0) stepDetailCommand(1);
        else stepDetailCommand(-1);
      }
    }, { passive: true });
  }

  function setupFocusTrap() {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const instBackdrop = document.getElementById('install-backdrop');
      const modalRoot = state.activeDetailId
        ? document.getElementById('detail-sheet')
        : instBackdrop && !instBackdrop.hidden
        ? instBackdrop.querySelector('.info-modal')
        : null;
      if (!modalRoot) return;
      const focusable = Array.from(
        modalRoot.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  function setupGlobalEvents() {
    document.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-copy-text]');
      if (copyBtn) {
        e.stopPropagation();
        copyText(copyBtn.dataset.copyText, copyBtn);
        return;
      }
      const openCmd = e.target.closest('[data-open-cmd]');
      if (openCmd) {
        openCommandDetail(openCmd.dataset.openCmd);
        return;
      }
      const jumpLvl = e.target.closest('[data-jump-level]');
      if (jumpLvl) {
        setRoute('commands', { level: jumpLvl.dataset.jumpLevel, category: 'all', status: 'all' });
        return;
      }
      const filterLvl = e.target.closest('[data-filter-level]');
      if (filterLvl) {
        state.filters.level = filterLvl.dataset.filterLevel;
        render();
        return;
      }
      const filterStatus = e.target.closest('[data-filter-status]');
      if (filterStatus) {
        state.filters.status = filterStatus.dataset.filterStatus;
        render();
        return;
      }
      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        e.preventDefault();
        setRoute(navBtn.dataset.nav);
        return;
      }
      const sbTab = e.target.closest('[data-sandbox-tab]');
      if (sbTab) {
        state.sandboxTab = sbTab.dataset.sandboxTab;
        render();
        return;
      }
      const tplBtn = e.target.closest('[data-batch-tpl]');
      if (tplBtn) {
        state.batchCode = BATCH_TEMPLATES[tplBtn.dataset.batchTpl] || '';
        render();
        return;
      }
      const openCheat = e.target.closest('[data-open-cheat]');
      if (openCheat) {
        state.quizTab = 'cheat';
        setRoute('quiz');
        return;
      }
      const qTab = e.target.closest('[data-quiz-tab]');
      if (qTab) {
        state.quizTab = qTab.dataset.quizTab;
        if (state.quizTab === 'quiz' && !state.quizQuestions.length) initQuiz(state.quizLevel);
        if (state.quizTab === 'flashcards' && !state.flashCurrentId) pickNextFlashcard();
        render();
        return;
      }
      const qLvl = e.target.closest('[data-quiz-level]');
      if (qLvl) {
        initQuiz(qLvl.dataset.quizLevel);
        render();
        return;
      }
      const fLvl = e.target.closest('[data-flash-level]');
      if (fLvl) {
        state.flashLevel = fLvl.dataset.flashLevel;
        pickNextFlashcard();
        render();
        return;
      }
      const fRate = e.target.closest('[data-flash-rate]');
      if (fRate) {
        rateFlashcard(fRate.dataset.flashRate);
        return;
      }
      const qOpt = e.target.closest('[data-quiz-opt]');
      if (qOpt && state.quizAnswered === null) {
        const picked = Number(qOpt.dataset.quizOpt);
        const current = state.quizQuestions[state.quizIndex];
        state.quizAnswered = picked;
        if (picked === current.answer) {
          state.quizScore++;
          state.quizStreak++;
        } else {
          state.quizStreak = 0;
        }
        render();
        return;
      }
      const quickCmd = e.target.closest('[data-run-quick]');
      if (quickCmd) {
        runSandboxCommand(quickCmd.dataset.runQuick);
        return;
      }
      if (e.target.id === 'reset-filters-btn') {
        state.filters = { level: 'all', category: 'all', status: 'all', q: '', sort: 'order' };
        render();
      }
    });

    document.getElementById('detail-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'detail-backdrop') closeCommandDetail();
    });
    document.getElementById('install-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'install-backdrop') e.target.hidden = true;
    });
    document.getElementById('close-install-modal')?.addEventListener('click', () => {
      document.getElementById('install-backdrop').hidden = true;
    });
    document.getElementById('got-it-install')?.addEventListener('click', () => {
      document.getElementById('install-backdrop').hidden = true;
    });
    document.getElementById('theme-toggle')?.addEventListener('click', () => {
      applyTheme(state.prefs.theme === 'dark' ? 'light' : 'dark');
    });
    document.getElementById('quick-search-btn')?.addEventListener('click', () => {
      setRoute('commands', { focusSearch: true });
    });

    document.addEventListener('keydown', (e) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setRoute('commands', { focusSearch: true });
      } else if (e.key === 'Escape') {
        if (state.activeDetailId) closeCommandDetail();
        const inst = document.getElementById('install-backdrop');
        if (inst && !inst.hidden) inst.hidden = true;
      } else if (state.activeDetailId && !typing) {
        if (e.key === 'ArrowRight') stepDetailCommand(1);
        if (e.key === 'ArrowLeft') stepDetailCommand(-1);
      }
    });

    window.addEventListener('popstate', () => {
      const parsed = parsePath(window.location.pathname);
      setRoute(parsed.route, { skipPush: true });
      if (parsed.cmdId) openCommandDetail(parsed.cmdId, { skipPush: true });
      else if (state.activeDetailId) closeCommandDetail({ skipPush: true });
    });

    const syncOnline = () => {
      const pill = document.getElementById('offline-pill');
      if (pill) pill.hidden = navigator.onLine;
    };
    window.addEventListener('online', () => {
      syncOnline();
      showToast('Back online');
    });
    window.addEventListener('offline', () => {
      syncOnline();
      showToast('Offline mode — all cached commands stay available');
    });
    syncOnline();
    setupTouchGestures();
    setupFocusTrap();
  }

  function setupPWA() {
    const installBtn = document.getElementById('install-btn');
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (installBtn && !isStandalone) installBtn.hidden = false;
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      if (installBtn) installBtn.hidden = true;
      showToast('CMD For All installed on your device!');
    });

    installBtn?.addEventListener('click', async () => {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        const { outcome } = await state.deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') installBtn.hidden = true;
        state.deferredInstallPrompt = null;
      } else {
        document.getElementById('install-backdrop').hidden = false;
      }
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', async () => {
        try {
          const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                state.swWaiting = nw;
                showToast('New version available', 'Update', () => {
                  state.swWaiting?.postMessage({ type: 'SKIP_WAITING' });
                });
              }
            });
          });
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (state.swWaiting) window.location.reload();
          });
        } catch (err) {
          console.warn('Service worker registration skipped:', err);
        }
      });
    }
  }

  async function init() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = ICONS[el.dataset.icon] || '';
    });

    applyTheme(state.prefs.theme);
    setupGlobalEvents();
    setupPWA();

    try {
      const res = await fetch('/api/bundle');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.bundle = await res.json();
      const parsed = parsePath(window.location.pathname);
      setRoute(parsed.route, { skipPush: true });
      if (parsed.cmdId) {
        requestAnimationFrame(() => openCommandDetail(parsed.cmdId, { skipPush: true }));
      }
    } catch (err) {
      const main = document.getElementById('main-content');
      if (main) {
        main.innerHTML = `
          <div class="empty-state" style="margin-top:2rem;">
            <h3>Couldn’t load command library</h3>
            <p>${esc(err.message || 'Please make sure the Node.js server is running and try again.')}</p>
            <button type="button" class="btn btn-primary" onclick="location.reload()">Retry</button>
          </div>
        `;
      }
    }
  }

  init();
})();
