/* Pinyin-Tool Studio Controller — Zero markup injection, Full CJK IME Safety, 10/10 UI States */
(function () {
  'use strict';

  const DRAFT_KEY = 'pinyin-tool:draft:v1';
  const LARGE_ASYNC_THRESHOLD = 800;
  const CHUNK_SIZE = 500;
  const MAX_CHARS = 50000;

  const SAMPLES = Object.freeze({
    hsk: '你好！请问你学习中文多长时间了？\n我每天都会练习声调，用拼音标注纸复习生词特别有帮助。',
    business: '感谢各位今天参加季度产品复盘会议。\n本季度我们在银行合作项目上取得了重要进展，预算调整方案也已经确认完毕。',
    polyphone: '音乐厅旁边的银行很重要，孩子长大后明白便宜不一定最好。\n会计正在处理出差报销，请尽快调整日程安排。',
    partial: 'Mandarin Study Note (Level 2): 学习中文拼音标注练习。\nRare CJK fallback check: 𠮷 𪚥 — API v2.4 ready.',
    traditional: '學習漢語拼音標註練習，繁體與簡體中文皆可離線轉換並導出 Anki 閃卡。',
  });

  function init() {
    const engine = globalThis.PinyinEngine;
    if (!engine) {
      return;
    }

    const els = {
      offlineBadge: document.getElementById('offline-badge'),
      offlineBadgeText: document.getElementById('offline-badge-text'),
      interruptedState: document.getElementById('interrupted-state'),
      interruptedTitle: document.getElementById('interrupted-title'),
      interruptedMessage: document.getElementById('interrupted-message'),
      restoreDraftBtn: document.getElementById('restore-draft-btn'),
      dismissDraftBtn: document.getElementById('dismiss-draft-btn'),
      errorState: document.getElementById('error-state'),
      errorMessage: document.getElementById('error-message'),
      trimLimitBtn: document.getElementById('trim-limit-btn'),
      dismissErrorBtn: document.getElementById('dismiss-error-btn'),
      permissionPanel: document.getElementById('permission-denied-state'),
      dismissPermissionBtn: document.getElementById('dismiss-permission-btn'),
      manualCopyBox: document.getElementById('manual-copy-box'),
      selectManualCopyBtn: document.getElementById('select-manual-copy-btn'),
      imeIndicator: document.getElementById('ime-indicator'),
      charCounter: document.getElementById('char-counter'),
      sourceInput: document.getElementById('source-input'),
      toSimplifiedBtn: document.getElementById('to-simplified-btn'),
      toTraditionalBtn: document.getElementById('to-traditional-btn'),
      clearBtn: document.getElementById('clear-btn'),
      undoClearBtn: document.getElementById('undo-clear-btn'),
      cancelBtn: document.getElementById('cancel-btn'),
      loadingCancelBtn: document.getElementById('loading-cancel-btn'),
      toggleToneColors: document.getElementById('toggle-tone-colors'),
      toggleToneBadges: document.getElementById('toggle-tone-badges'),
      toggleKeepPunct: document.getElementById('toggle-keep-punct'),
      copyPlainBtn: document.getElementById('copy-plain-btn'),
      copyRubyBtn: document.getElementById('copy-ruby-btn'),
      copyMdBtn: document.getElementById('copy-md-btn'),
      copyAnkiBtn: document.getElementById('copy-anki-btn'),
      downloadAnkiBtn: document.getElementById('download-anki-btn'),
      printBtn: document.getElementById('print-btn'),
      liveFeedback: document.getElementById('live-feedback'),
      disabledReason: document.getElementById('disabled-reason'),
      loadingState: document.getElementById('loading-state'),
      loadingText: document.getElementById('loading-text'),
      partialState: document.getElementById('partial-state'),
      partialMessage: document.getElementById('partial-message'),
      unmappedCharsList: document.getElementById('unmapped-chars-list'),
      emptyState: document.getElementById('empty-state'),
      outputStage: document.getElementById('output-stage'),
      outputStats: document.getElementById('output-stats'),
      rubyTemplate: document.getElementById('renderItem'),
      rubyWorksheet: document.getElementById('ruby-worksheet'),
      textPreview: document.getElementById('text-preview'),
      paginationControls: document.getElementById('pagination-controls'),
      pagePrevBtn: document.getElementById('page-prev-btn'),
      pageIndicator: document.getElementById('page-indicator'),
      pageNextBtn: document.getElementById('page-next-btn'),
      pageSizeSelect: document.getElementById('page-size-select'),
    };

    const styleButtons = Array.from(document.querySelectorAll('[data-style]'));
    const viewButtons = Array.from(document.querySelectorAll('[data-view]'));
    const sampleButtons = Array.from(document.querySelectorAll('[data-sample]'));

    const state = {
      text: '',
      style: 'TONE',
      view: 'ruby',
      toneColors: true,
      toneBadges: false,
      keepPunctuation: true,
      isComposing: false,
      isProcessing: false,
      abortController: null,
      result: null,
      page: 1,
      pageSize: 240,
      savedDraft: null,
      undoSnapshot: '',
      interruptedKind: null,
      feedbackTimer: null,
      saveTimer: null,
    };

    function safeStorageGet(key) {
      try {
        return window.localStorage.getItem(key);
      } catch (_err) {
        return null;
      }
    }

    function safeStorageSet(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (_err) {
        // Storage disabled or full; keep working cleanly in memory.
      }
    }

    function safeStorageRemove(key) {
      try {
        window.localStorage.removeItem(key);
      } catch (_err) {
        // Ignore storage errors.
      }
    }

    function showFeedback(message) {
      if (state.feedbackTimer) {
        clearTimeout(state.feedbackTimer);
      }
      els.liveFeedback.textContent = message;
      if (message) {
        state.feedbackTimer = setTimeout(() => {
          els.liveFeedback.textContent = '';
        }, 3200);
      }
    }

    function updateOfflineStatus() {
      const offline = navigator.onLine === false;
      els.offlineBadge.setAttribute('data-offline', offline ? 'true' : 'false');
      els.offlineBadgeText.textContent = offline
        ? '离线模式 · 本地词典正常运行 (Offline)'
        : '在线 · 100% 离线词典就绪 (Offline Ready)';
    }

    function setError(message, showTrimButton) {
      if (!message) {
        els.errorState.hidden = true;
        els.trimLimitBtn.hidden = true;
        return;
      }
      els.errorMessage.textContent = message;
      els.trimLimitBtn.hidden = !showTrimButton;
      els.errorState.hidden = false;
    }

    function showPermissionFallback(textToCopy) {
      els.manualCopyBox.value = textToCopy;
      els.permissionPanel.hidden = false;
      els.manualCopyBox.focus();
      els.manualCopyBox.select();
    }

    function hidePermissionFallback() {
      els.permissionPanel.hidden = true;
      els.manualCopyBox.value = '';
    }

    function showInterrupted(kind, title, message, restoreLabel) {
      state.interruptedKind = kind;
      els.interruptedTitle.textContent = title;
      els.interruptedMessage.textContent = message;
      els.restoreDraftBtn.textContent = restoreLabel;
      els.interruptedState.hidden = false;
    }

    function hideInterrupted() {
      state.interruptedKind = null;
      els.interruptedState.hidden = true;
    }

    function setButtonDisabled(btn, disabled) {
      btn.disabled = disabled;
      btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    }

    function updateActionButtons() {
      const hasInput = state.text.trim().length > 0;
      const hasOutput = Boolean(state.result && state.result.tokens.length > 0);
      const locked = state.isProcessing;

      setButtonDisabled(els.toSimplifiedBtn, !hasInput || locked);
      setButtonDisabled(els.toTraditionalBtn, !hasInput || locked);
      setButtonDisabled(els.clearBtn, !hasInput || locked);

      const exportDisabled = !hasOutput || locked;
      setButtonDisabled(els.copyPlainBtn, exportDisabled);
      setButtonDisabled(els.copyRubyBtn, exportDisabled);
      setButtonDisabled(els.copyMdBtn, exportDisabled);
      setButtonDisabled(els.copyAnkiBtn, exportDisabled);
      setButtonDisabled(els.downloadAnkiBtn, exportDisabled);
      setButtonDisabled(els.printBtn, exportDisabled);

      els.cancelBtn.hidden = !locked;
      els.disabledReason.hidden = hasInput || locked;
    }

    function updateCharCounter() {
      const len = Array.from(state.text).length;
      els.charCounter.textContent = len.toLocaleString('en-US') + ' / ' + MAX_CHARS.toLocaleString('en-US') + ' 字';
    }

    function persistDraftDebounced() {
      if (state.saveTimer) {
        clearTimeout(state.saveTimer);
      }
      state.saveTimer = setTimeout(() => {
        if (!state.text.trim()) {
          safeStorageRemove(DRAFT_KEY);
          return;
        }
        const payload = JSON.stringify({
          text: state.text,
          style: state.style,
          view: state.view,
          toneColors: state.toneColors,
          toneBadges: state.toneBadges,
          keepPunctuation: state.keepPunctuation,
          savedAt: Date.now(),
        });
        safeStorageSet(DRAFT_KEY, payload);
      }, 220);
    }

    function checkSavedDraftOnLoad() {
      const raw = safeStorageGet(DRAFT_KEY);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.text === 'string' && parsed.text.trim().length > 0) {
          state.savedDraft = parsed;
          const previewLen = Array.from(parsed.text.trim()).length;
          showInterrupted(
            'draft',
            '检测到上次未完成的草稿：',
            '共 ' + previewLen + ' 字，点击“恢复草稿”可立即还原输入与设置。',
            '恢复草稿 / Restore'
          );
        }
      } catch (_err) {
        safeStorageRemove(DRAFT_KEY);
      }
    }

    function setLoading(busy, message) {
      state.isProcessing = busy;
      els.loadingState.hidden = !busy;
      els.loadingState.setAttribute('aria-busy', busy ? 'true' : 'false');
      if (message) {
        els.loadingText.textContent = message;
      }
      updateActionButtons();
    }

    function renderPartialBanner(stats) {
      if (!stats || !stats.isPartial) {
        els.partialState.hidden = true;
        els.unmappedCharsList.replaceChildren();
        return;
      }

      const notes = [];
      if (stats.hasUnknownCjk) {
        notes.push(
          '检测到 ' + stats.unknownCjkCount + ' 个离线词典外的生僻汉字，已在练习纸中用虚线原样保留：'
        );
      }
      if (stats.hasMixedAlnum) {
        notes.push(
          '检测到 ' + stats.mixedAlnumCount + ' 个英文或数字字符，已原样透传并仅标注 ' + stats.convertedCount + ' 个汉字。'
        );
      }

      els.partialMessage.textContent = notes.join(' ');
      els.unmappedCharsList.replaceChildren();
      for (const ch of stats.unknownChars.slice(0, 20)) {
        const chip = document.createElement('span');
        chip.className = 'unmapped-chip';
        chip.textContent = ch;
        els.unmappedCharsList.appendChild(chip);
      }
      els.partialState.hidden = false;
    }

    function renderStatsBar(stats) {
      els.outputStats.replaceChildren();
      const summary = document.createElement('span');
      summary.textContent =
        '已标注 ' + stats.convertedCount + ' 个汉字 · 多音字词组消歧 ' + stats.polyphonePhraseCount + ' 处';

      const tones = document.createElement('span');
      tones.textContent =
        '声调分布：1声 ' + stats.toneCounts[1] +
        ' · 2声 ' + stats.toneCounts[2] +
        ' · 3声 ' + stats.toneCounts[3] +
        ' · 4声 ' + stats.toneCounts[4] +
        ' · 轻声 ' + stats.toneCounts[0];

      els.outputStats.appendChild(summary);
      els.outputStats.appendChild(tones);
    }

    function createRubyTokenNode(tok) {
      const frag = els.rubyTemplate.content.cloneNode(true);
      const wrap = frag.querySelector('.ruby-token');
      const hanziEl = frag.querySelector('.hanzi-char');
      const pyEl = frag.querySelector('.pinyin-text');
      const badgeEl = frag.querySelector('.tone-badge-num');

      wrap.setAttribute('data-tone', String(tok.tone));
      hanziEl.textContent = tok.char;
      pyEl.textContent = tok.pinyin;
      badgeEl.textContent = tok.tone > 0 ? String(tok.tone) : '·';
      return frag;
    }

    function renderRubyPage() {
      if (!state.result) return;
      const tokens = state.result.tokens;
      const totalPages = Math.max(1, Math.ceil(tokens.length / state.pageSize));
      if (state.page > totalPages) {
        state.page = totalPages;
      }

      const start = (state.page - 1) * state.pageSize;
      const end = Math.min(tokens.length, start + state.pageSize);
      const slice = tokens.slice(start, end);

      const frag = document.createDocumentFragment();
      for (const tok of slice) {
        if (tok.kind === 'newline') {
          frag.appendChild(document.createElement('br'));
        } else if (tok.kind === 'hanzi') {
          frag.appendChild(createRubyTokenNode(tok));
        } else if (tok.kind === 'unknown_cjk') {
          const span = document.createElement('span');
          span.className = 'unknown-cjk-token';
          span.setAttribute('title', '离线词典未收录此生僻字');
          span.textContent = tok.char;
          frag.appendChild(span);
        } else {
          const span = document.createElement('span');
          span.className = 'other-token';
          span.textContent = tok.char;
          frag.appendChild(span);
        }
      }

      els.rubyWorksheet.setAttribute('data-tone-colors', state.toneColors ? 'true' : 'false');
      els.rubyWorksheet.setAttribute('data-tone-badges', state.toneBadges ? 'true' : 'false');
      els.rubyWorksheet.replaceChildren(frag);

      const showPagination = totalPages > 1;
      els.paginationControls.hidden = !showPagination;
      if (showPagination) {
        els.pageIndicator.textContent =
          '第 ' + state.page + ' / ' + totalPages + ' 页（共 ' + tokens.length.toLocaleString('en-US') + ' 项）';
        setButtonDisabled(els.pagePrevBtn, state.page <= 1);
        setButtonDisabled(els.pageNextBtn, state.page >= totalPages);
      }
    }

    function getExportContent(kind) {
      if (!state.result) return '';
      if (kind === 'plain') {
        return engine.formatPlainPinyin(state.result.tokens, {
          keepPunctuation: state.keepPunctuation,
        });
      }
      if (kind === 'ruby') {
        return engine.toRubyHtml(state.result.tokens, {
          includeToneAttr: true,
        });
      }
      if (kind === 'markdown') {
        return engine.toMarkdownTable(state.result.tokens);
      }
      if (kind === 'anki') {
        return engine.toAnkiTsv(state.result.tokens);
      }
      return '';
    }

    function renderOutput() {
      if (!state.result || state.result.tokens.length === 0) {
        els.emptyState.hidden = false;
        els.outputStage.hidden = true;
        els.partialState.hidden = true;
        els.paginationControls.hidden = true;
        updateActionButtons();
        return;
      }

      els.emptyState.hidden = true;
      els.outputStage.hidden = false;
      renderStatsBar(state.result.stats);
      renderPartialBanner(state.result.stats);

      if (state.view === 'ruby') {
        els.rubyWorksheet.hidden = false;
        els.textPreview.hidden = true;
        renderRubyPage();
      } else {
        els.rubyWorksheet.hidden = true;
        els.paginationControls.hidden = true;
        els.textPreview.hidden = false;
        els.textPreview.textContent = getExportContent(state.view);
      }
      updateActionButtons();
    }

    function cancelActiveProcessing(userInitiated) {
      if (state.abortController) {
        state.abortController.abort();
        state.abortController = null;
      }
      if (state.isProcessing) {
        setLoading(false);
        if (userInitiated) {
          showInterrupted(
            'cancelled',
            '长文本转换已中断：',
            '您的原始输入已完整保留，可以随时继续转换或调整文本长度。',
            '继续转换 / Resume'
          );
        }
      }
    }

    function mergeChunkResults(chunks, style) {
      const tokens = [];
      const unknownSet = new Set();
      const toneCounts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
      let totalChars = 0;
      let hanziCount = 0;
      let convertedCount = 0;
      let unknownCjkCount = 0;
      let mixedAlnumCount = 0;
      let polyphonePhraseCount = 0;

      for (const chunk of chunks) {
        for (const t of chunk.tokens) {
          tokens.push(t);
        }
        const s = chunk.stats;
        totalChars += s.totalChars;
        hanziCount += s.hanziCount;
        convertedCount += s.convertedCount;
        unknownCjkCount += s.unknownCjkCount;
        mixedAlnumCount += s.mixedAlnumCount;
        polyphonePhraseCount += s.polyphonePhraseCount;
        for (const k of [0, 1, 2, 3, 4]) {
          toneCounts[k] += s.toneCounts[k];
        }
        for (const ch of s.unknownChars) {
          unknownSet.add(ch);
        }
      }

      return {
        style,
        tokens,
        stats: {
          totalChars,
          hanziCount,
          convertedCount,
          unknownCjkCount,
          unknownChars: Array.from(unknownSet),
          mixedAlnumCount,
          polyphonePhraseCount,
          toneCounts,
          hasUnknownCjk: unknownCjkCount > 0,
          hasMixedAlnum: mixedAlnumCount > 0 && convertedCount > 0,
          isPartial: unknownCjkCount > 0 || (mixedAlnumCount > 0 && convertedCount > 0),
        },
      };
    }

    function runConversion() {
      cancelActiveProcessing(false);
      hidePermissionFallback();
      updateCharCounter();

      const raw = state.text;
      if (!raw.trim()) {
        setError('', false);
        state.result = null;
        state.page = 1;
        renderOutput();
        return;
      }

      const chars = Array.from(raw);
      if (chars.length > MAX_CHARS) {
        setError(
          '当前输入共 ' + chars.length.toLocaleString('en-US') +
          ' 字，超出单次安全上限 ' + MAX_CHARS.toLocaleString('en-US') +
          ' 字。您的完整草稿已保留，可点击右侧按钮截取前 50,000 字继续。',
          true
        );
        updateActionButtons();
        return;
      }

      setError('', false);
      if (state.interruptedKind === 'cancelled') {
        hideInterrupted();
      }

      if (chars.length < LARGE_ASYNC_THRESHOLD) {
        state.result = engine.tokenize(raw, state.style);
        state.page = 1;
        renderOutput();
        return;
      }

      // Async chunked processing with AbortController so large documents stay responsive
      const controller = new AbortController();
      state.abortController = controller;
      const chunks = [];
      let offset = 0;

      setLoading(true, '正在分段标注长文本（0 / ' + chars.length.toLocaleString('en-US') + ' 字）…');

      function step() {
        if (controller.signal.aborted) {
          return;
        }
        const nextEnd = Math.min(chars.length, offset + CHUNK_SIZE);
        const segment = chars.slice(offset, nextEnd).join('');
        chunks.push(engine.tokenize(segment, state.style));
        offset = nextEnd;

        if (offset < chars.length) {
          els.loadingText.textContent =
            '正在分段标注长文本（' + offset.toLocaleString('en-US') + ' / ' +
            chars.length.toLocaleString('en-US') + ' 字）…';
          setTimeout(step, 0);
        } else {
          state.abortController = null;
          state.result = mergeChunkResults(chunks, state.style);
          state.page = 1;
          setLoading(false);
          renderOutput();
        }
      }

      setTimeout(step, 0);
    }

    async function copyTextWithFallback(text, label) {
      if (!text) return;
      hidePermissionFallback();
      try {
        if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
          throw new Error('Clipboard API unavailable');
        }
        await navigator.clipboard.writeText(text);
        showFeedback('已复制 ' + label + ' 到剪贴板');
      } catch (_err) {
        showPermissionFallback(text);
        showFeedback('剪贴板受限，已为您打开手动复制框');
      }
    }

    function downloadAnkiFile() {
      const tsv = getExportContent('anki');
      if (!tsv) return;
      try {
        const blob = new Blob([tsv + '\n'], { type: 'text/tab-separated-values;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'pinyin-tool-anki.tsv';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showFeedback('已导出 pinyin-tool-anki.tsv');
      } catch (err) {
        setError('导出 Anki TSV 文件失败：' + (err && err.message ? err.message : String(err)), false);
      }
    }

    function setStyle(nextStyle) {
      state.style = nextStyle;
      for (const btn of styleButtons) {
        btn.setAttribute('aria-checked', btn.dataset.style === nextStyle ? 'true' : 'false');
      }
      persistDraftDebounced();
      runConversion();
    }

    function setView(nextView) {
      state.view = nextView;
      for (const btn of viewButtons) {
        btn.setAttribute('aria-checked', btn.dataset.view === nextView ? 'true' : 'false');
      }
      persistDraftDebounced();
      renderOutput();
    }

    function setInputText(nextText, shouldFocus) {
      state.text = nextText;
      els.sourceInput.value = nextText;
      if (nextText.trim()) {
        els.undoClearBtn.hidden = true;
      }
      persistDraftDebounced();
      runConversion();
      if (shouldFocus) {
        els.sourceInput.focus();
      }
    }

    // === Event Wiring (Full CJK IME Safety) ===
    els.sourceInput.addEventListener('compositionstart', () => {
      state.isComposing = true;
      els.imeIndicator.hidden = false;
    });

    els.sourceInput.addEventListener('compositionend', () => {
      state.isComposing = false;
      els.imeIndicator.hidden = true;
      state.text = els.sourceInput.value;
      persistDraftDebounced();
      runConversion();
    });

    els.sourceInput.addEventListener('input', () => {
      state.text = els.sourceInput.value;
      updateCharCounter();
      if (state.isComposing) {
        return;
      }
      if (state.interruptedKind === 'draft') {
        hideInterrupted();
      }
      if (state.text.trim()) {
        els.undoClearBtn.hidden = true;
      }
      persistDraftDebounced();
      runConversion();
    });

    els.sourceInput.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || state.isComposing) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        runConversion();
        showFeedback('已刷新拼音标注');
      }
    });

    for (const btn of styleButtons) {
      btn.addEventListener('click', () => setStyle(btn.dataset.style));
    }

    for (const btn of viewButtons) {
      btn.addEventListener('click', () => setView(btn.dataset.view));
    }

    for (const btn of sampleButtons) {
      btn.addEventListener('click', () => {
        const sample = SAMPLES[btn.dataset.sample];
        if (sample) {
          hideInterrupted();
          setInputText(sample, false);
        }
      });
    }

    els.toggleToneColors.addEventListener('change', () => {
      state.toneColors = els.toggleToneColors.checked;
      persistDraftDebounced();
      renderOutput();
    });

    els.toggleToneBadges.addEventListener('change', () => {
      state.toneBadges = els.toggleToneBadges.checked;
      persistDraftDebounced();
      renderOutput();
    });

    els.toggleKeepPunct.addEventListener('change', () => {
      state.keepPunctuation = els.toggleKeepPunct.checked;
      persistDraftDebounced();
      renderOutput();
    });

    els.toSimplifiedBtn.addEventListener('click', () => {
      setInputText(engine.toSimplified(state.text), false);
      showFeedback('已转换为简体中文');
    });

    els.toTraditionalBtn.addEventListener('click', () => {
      setInputText(engine.toTraditional(state.text), false);
      showFeedback('已转换为繁体中文');
    });

    els.clearBtn.addEventListener('click', () => {
      if (!state.text.trim()) return;
      state.undoSnapshot = state.text;
      els.undoClearBtn.hidden = false;
      safeStorageRemove(DRAFT_KEY);
      setInputText('', true);
      showFeedback('已清空内容，可随时点击“撤销清空”恢复');
    });

    els.undoClearBtn.addEventListener('click', () => {
      if (!state.undoSnapshot) return;
      const restored = state.undoSnapshot;
      state.undoSnapshot = '';
      els.undoClearBtn.hidden = true;
      setInputText(restored, false);
      showFeedback('已恢复清空前的内容');
    });

    els.cancelBtn.addEventListener('click', () => cancelActiveProcessing(true));
    els.loadingCancelBtn.addEventListener('click', () => cancelActiveProcessing(true));

    els.restoreDraftBtn.addEventListener('click', () => {
      if (state.interruptedKind === 'draft' && state.savedDraft) {
        const draft = state.savedDraft;
        state.savedDraft = null;
        if (engine.STYLES.includes(draft.style)) {
          state.style = draft.style;
          for (const btn of styleButtons) {
            btn.setAttribute('aria-checked', btn.dataset.style === state.style ? 'true' : 'false');
          }
        }
        if (['ruby', 'plain', 'markdown', 'anki'].includes(draft.view)) {
          state.view = draft.view;
          for (const btn of viewButtons) {
            btn.setAttribute('aria-checked', btn.dataset.view === state.view ? 'true' : 'false');
          }
        }
        if (typeof draft.toneColors === 'boolean') {
          state.toneColors = draft.toneColors;
          els.toggleToneColors.checked = draft.toneColors;
        }
        if (typeof draft.toneBadges === 'boolean') {
          state.toneBadges = draft.toneBadges;
          els.toggleToneBadges.checked = draft.toneBadges;
        }
        if (typeof draft.keepPunctuation === 'boolean') {
          state.keepPunctuation = draft.keepPunctuation;
          els.toggleKeepPunct.checked = draft.keepPunctuation;
        }
        hideInterrupted();
        setInputText(draft.text, false);
        showFeedback('已恢复上次草稿');
      } else if (state.interruptedKind === 'cancelled') {
        hideInterrupted();
        runConversion();
      }
    });

    els.dismissDraftBtn.addEventListener('click', () => {
      if (state.interruptedKind === 'draft') {
        state.savedDraft = null;
        safeStorageRemove(DRAFT_KEY);
      }
      hideInterrupted();
    });

    els.trimLimitBtn.addEventListener('click', () => {
      const trimmed = Array.from(state.text).slice(0, MAX_CHARS).join('');
      setError('', false);
      setInputText(trimmed, false);
      showFeedback('已截取前 50,000 字并完成标注');
    });

    els.dismissErrorBtn.addEventListener('click', () => setError('', false));
    els.dismissPermissionBtn.addEventListener('click', hidePermissionFallback);
    els.selectManualCopyBtn.addEventListener('click', () => {
      els.manualCopyBox.focus();
      els.manualCopyBox.select();
    });

    els.copyPlainBtn.addEventListener('click', () =>
      copyTextWithFallback(getExportContent('plain'), '纯拼音')
    );
    els.copyRubyBtn.addEventListener('click', () =>
      copyTextWithFallback(getExportContent('ruby'), 'Ruby HTML')
    );
    els.copyMdBtn.addEventListener('click', () =>
      copyTextWithFallback(getExportContent('markdown'), 'Markdown 对照表')
    );
    els.copyAnkiBtn.addEventListener('click', () =>
      copyTextWithFallback(getExportContent('anki'), 'Anki TSV')
    );
    els.downloadAnkiBtn.addEventListener('click', downloadAnkiFile);
    els.printBtn.addEventListener('click', () => {
      if (state.view !== 'ruby') {
        setView('ruby');
      }
      window.print();
    });

    els.pagePrevBtn.addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        renderRubyPage();
      }
    });

    els.pageNextBtn.addEventListener('click', () => {
      state.page += 1;
      renderRubyPage();
    });

    els.pageSizeSelect.addEventListener('change', () => {
      const parsed = Number.parseInt(els.pageSizeSelect.value, 10);
      if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 1000) {
        state.pageSize = parsed;
        state.page = 1;
        renderRubyPage();
      }
    });

    window.addEventListener('online', updateOfflineStatus);
    window.addEventListener('offline', updateOfflineStatus);
    window.addEventListener('beforeunload', (e) => {
      if (state.isProcessing) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // Initial boot
    updateOfflineStatus();
    updateCharCounter();
    updateActionButtons();
    checkSavedDraftOnLoad();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
