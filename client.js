/**
 * Browser half of the selection translation plugin.
 *
 * Renders into the frame-wide `shell.overlay` slot: a small pill appears beside
 * the current text selection, and clicking it asks the Host route for a
 * translation through the shipped translator service. No DOM outside this
 * component is read or written; the only document listeners are selection
 * gestures, viewport changes and Escape, all removed on disposal.
 */
window.__ModuleLoader__.load({
  id: 'dsh-selection-translate',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'selectionTranslate';
    const ENDPOINT = '/selection-translate/translate';
    const MAX_SELECTION_CHARS = 4000;
    const CARD_WIDTH = 360;
    const REQUEST_TIMEOUT_MS = 15000;

    const DICT = {
      zh: {
        trigger: '翻译',
        title: '翻译',
        loading: '翻译中…',
        retry: '重试',
        close: '关闭',
        copy: '复制',
        copied: '已复制',
        copyFailed: '复制失败，请手动选中',
        truncated: '选中内容较长，只翻译了开头部分。',
        already: '选中的内容已经是中文。',
        errUnavailable: '翻译服务不可用，请重新加载页面或重试。',
        errTimeout: '翻译超时，请重试。',
        errNetwork: '网络不通，连不上翻译服务，请检查网络后重试。',
        errHttp: '翻译服务返回错误，请稍后重试。',
        errResponse: '翻译服务返回了看不懂的内容，请重试。',
        failed: '翻译失败',
      },
      en: {
        trigger: 'Translate',
        title: 'Translation',
        loading: 'Translating…',
        retry: 'Retry',
        close: 'Close',
        copy: 'Copy',
        copied: 'Copied',
        copyFailed: 'Copy failed, select it manually',
        truncated: 'The selection was long, so only its beginning was translated.',
        already: 'The selection is already Chinese.',
        errUnavailable: 'Translation is unavailable. Reload the page or retry.',
        errTimeout: 'The translation timed out. Try again.',
        errNetwork: 'Cannot reach the translation service. Check the network and retry.',
        errHttp: 'The translation service returned an error. Try again later.',
        errResponse: 'The translation service returned an unusable response. Try again.',
        failed: 'Translation failed',
      },
    };

    /** Client-side reasons mapped to copy the reader can act on. */
    const ERROR_KEYS = {
      TIMEOUT: 'errTimeout',
      NETWORK: 'errNetwork',
      TRANSLATOR_UNAVAILABLE: 'errUnavailable',
      TRANSLATION_TIMEOUT: 'errTimeout',
      TRANSLATION_REQUEST_FAILED: 'errNetwork',
      TRANSLATION_HTTP_ERROR: 'errHttp',
      TRANSLATION_INVALID_RESPONSE: 'errResponse',
      TRANSLATION_RESPONSE_LIMIT: 'errResponse',
      TRANSLATION_TEXT_LIMIT: 'errResponse',
      EMPTY_TEXT: 'errResponse',
    };

    const CSS = [
      '.sst-root{position:fixed;inset:0;pointer-events:none;}',
      '.sst-pill{position:fixed;pointer-events:auto;display:inline-flex;align-items:center;height:26px;',
      'padding:0 10px;border-radius:13px;border:1px solid var(--dsw-alias-border-l2);',
      'background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);',
      'font:inherit;font-size:12px;line-height:1;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.16);}',
      '.sst-pill:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);}',
      '.sst-card{position:fixed;pointer-events:auto;box-sizing:border-box;display:flex;flex-direction:column;',
      'border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);',
      'color:var(--dsw-alias-label-primary);box-shadow:0 8px 28px rgba(0,0,0,.2);',
      'padding:10px 12px 11px;font-size:13px;line-height:1.65;overflow:hidden;}',
      '.sst-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex:none;}',
      '.sst-title{font-size:11px;letter-spacing:.04em;color:var(--dsw-alias-label-secondary);}',
      '.sst-actions{display:flex;align-items:center;gap:2px;}',
      '.sst-action{border:0;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:11px;line-height:1;padding:4px 6px;border-radius:6px;cursor:pointer;}',
      '.sst-action:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}',
      '.sst-body{white-space:pre-wrap;overflow-wrap:anywhere;overflow-y:auto;min-height:0;}',
      '.sst-muted{color:var(--dsw-alias-label-secondary);}',
      '.sst-error{color:var(--dsw-alias-state-error-primary);}',
      '.sst-note{margin-top:6px;font-size:11px;color:var(--dsw-alias-label-secondary);flex:none;}',
    ].join('');

    /** Look up copy through the Client locale service, with a local last resort. */
    function translator(ctx) {
      const local = () => {
        let active = 'zh';
        try {
          active = ctx.locale.getLocale().active || 'zh';
        } catch (error) {
          active = 'zh';
        }
        const dict = DICT[active] || DICT.zh;
        return (key) => dict[key] || DICT.zh[key] || key;
      };
      let bound;
      try {
        bound = ctx.locale.bind(NS);
        // A namespace that failed to register answers with the key itself.
        const probe = bound('trigger');
        if (typeof probe !== 'string' || probe === '' || probe === 'trigger') return local();
      } catch (error) {
        return local();
      }
      return (key) => {
        const value = bound(key);
        return typeof value === 'string' && value !== '' && value !== key ? value : local()(key);
      };
    }

    /** True when the node belongs to an input surface, where selection is editing. */
    function insideEditable(node) {
      let element = node && node.nodeType === 3 ? node.parentElement : node;
      while (element && element !== document.body) {
        const tag = element.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || element.isContentEditable === true) return true;
        element = element.parentElement;
      }
      return false;
    }

    /**
     * Read the current document selection and its geometry.
     * @returns trimmed text plus viewport anchors, or null when there is nothing to offer.
     */
    function captureSelection() {
      const selection = window.getSelection();
      if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return null;
      if (insideEditable(selection.anchorNode)) return null;
      const text = selection.toString().replace(/\s+/g, ' ').trim();
      if (text === '' || !/\p{L}/u.test(text)) return null;
      const range = selection.getRangeAt(0);
      const rects = range.getClientRects();
      const union = range.getBoundingClientRect();
      const lastLine = rects.length > 0 ? rects[rects.length - 1] : union;
      if (!union || (union.width === 0 && union.height === 0)) return null;
      return {
        text: text.slice(0, MAX_SELECTION_CHARS),
        anchor: {
          x: lastLine.left + lastLine.width / 2,
          lineTop: lastLine.top,
          lineBottom: lastLine.bottom,
          top: union.top,
          bottom: union.bottom,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        },
      };
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(value, max));
    }

    function pillPlacement(anchor) {
      const left = clamp(anchor.x - 26, 8, anchor.viewportWidth - 60);
      const below = anchor.lineBottom + 6;
      const top = below + 26 > anchor.viewportHeight ? Math.max(8, anchor.lineTop - 32) : below;
      return { left: Math.round(left) + 'px', top: Math.round(top) + 'px' };
    }

    /**
     * Place the card below the selection when there is room, otherwise anchor its
     * bottom edge above the selection so it grows upward instead of off-screen.
     */
    function cardPlacement(anchor) {
      const width = Math.min(CARD_WIDTH, anchor.viewportWidth - 24);
      const left = clamp(anchor.x - width / 2, 12, anchor.viewportWidth - width - 12);
      const roomBelow = anchor.viewportHeight - anchor.bottom - 10;
      const roomAbove = anchor.top - 10;
      const style = { left: Math.round(left) + 'px', width: Math.round(width) + 'px' };
      if (roomBelow >= 160 || roomBelow >= roomAbove) {
        style.top = Math.round(anchor.bottom + 8) + 'px';
        style.maxHeight = Math.round(Math.max(120, roomBelow)) + 'px';
      } else {
        style.bottom = Math.round(anchor.viewportHeight - anchor.top + 8) + 'px';
        style.maxHeight = Math.round(Math.max(120, roomAbove)) + 'px';
      }
      return style;
    }

    /** Build the overlay component for one plugin instance. */
    function createOverlay(ctx) {
      return function SelectionTranslateOverlay() {
        const [state, setState] = React.useState(null);
        const [copyState, setCopyState] = React.useState('idle');
        const [, setLocaleRevision] = React.useState(0);
        const rootRef = React.useRef(null);
        const abortRef = React.useRef(null);
        const textRef = React.useRef(null);
        const runRef = React.useRef(null);
        const t = translator(ctx);

        React.useEffect(() => {
          try {
            return ctx.locale.subscribe(() => setLocaleRevision((revision) => revision + 1));
          } catch (error) {
            return undefined;
          }
        }, []);

        const close = () => {
          textRef.current = null;
          if (abortRef.current !== null) {
            abortRef.current.abort();
            abortRef.current = null;
          }
          setCopyState('idle');
          setState(null);
        };

        /**
         * Adopt the current selection: a new fragment resets the card, the same
         * fragment only refreshes its anchor so the floating card follows it.
         */
        const adopt = () => {
          const found = captureSelection();
          if (found === null) {
            close();
            return;
          }
          if (textRef.current === found.text) {
            setState((current) => (current === null
              ? { anchor: found.anchor, text: found.text, phase: 'idle' }
              : { ...current, anchor: found.anchor }));
            return;
          }
          textRef.current = found.text;
          if (abortRef.current !== null) {
            abortRef.current.abort();
            abortRef.current = null;
          }
          setCopyState('idle');
          setState({ anchor: found.anchor, text: found.text, phase: 'idle' });
        };

        const run = (text) => {
          if (abortRef.current !== null) abortRef.current.abort();
          const controller = new AbortController();
          abortRef.current = controller;
          let timedOut = false;
          const timer = window.setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, REQUEST_TIMEOUT_MS);
          setCopyState('idle');
          setState((current) => (current === null
            ? current
            : { ...current, phase: 'loading', error: '', translation: '', truncated: false, skipped: null }));

          const fail = (key, detail) => {
            window.clearTimeout(timer);
            if (abortRef.current === controller) abortRef.current = null;
            if (detail !== '') {
              try {
                console.warn('[selection-translate] ' + detail);
              } catch (error) {
                // Console output is optional.
              }
            }
            setState((current) => (current === null || current.text !== text
              ? current
              : { ...current, phase: 'error', error: t(key), errorKey: key }));
          };

          fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ text }),
            signal: controller.signal,
          })
            .then((response) => response.json().then(
              (data) => ({ response, data }),
              () => ({ response, data: null }),
            ))
            .then(({ response, data }) => {
              window.clearTimeout(timer);
              if (controller.signal.aborted) return;
              if (abortRef.current === controller) abortRef.current = null;
              if (!response.ok || data === null || data.ok !== true) {
                const code = data !== null && typeof data.code === 'string' ? data.code : '';
                const key = ERROR_KEYS[code] || 'errResponse';
                const detail = String((data !== null && data.message) || ('HTTP ' + response.status));
                try {
                  console.warn('[selection-translate] ' + code + ' ' + detail);
                } catch (error) {
                  // Console output is optional.
                }
                setState((current) => (current === null || current.text !== text
                  ? current
                  : { ...current, phase: 'error', error: t(key), errorKey: key }));
                return;
              }
              setState((current) => (current === null || current.text !== text
                ? current
                : {
                  ...current,
                  phase: 'done',
                  translation: String(data.translation || ''),
                  truncated: data.truncated === true,
                  skipped: typeof data.skipped === 'string' ? data.skipped : null,
                }));
            })
            .catch((error) => {
              if (controller.signal.aborted) {
                if (timedOut) fail('errTimeout', 'request timed out after ' + REQUEST_TIMEOUT_MS + 'ms');
                return;
              }
              fail('errNetwork', String((error && error.message) || error));
            });
        };

        runRef.current = run;

        React.useEffect(() => {
          let pending = false;
          let selectionTimer = null;
          const onMouseUp = (event) => {
            const root = rootRef.current;
            if (root !== null && event.target instanceof Node && root.contains(event.target)) return;
            window.setTimeout(adopt, 0);
          };
          const onKeyUp = (event) => {
            if (event.key === 'Shift' || event.key.startsWith('Arrow')) window.setTimeout(adopt, 0);
          };
          // Touch selection (long-press and drag handles) fires no mouseup, so follow
          // selectionchange too. An empty selection is left to the pointer paths, which
          // keeps the card open while its own buttons are clicked.
          const onSelectionChange = () => {
            const selection = window.getSelection();
            if (selection === null || selection.isCollapsed) return;
            if (selectionTimer !== null) window.clearTimeout(selectionTimer);
            selectionTimer = window.setTimeout(adopt, 220);
          };
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              if (textRef.current !== null) {
                event.stopPropagation();
                close();
              }
              return;
            }
            if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'y' || event.key === 'Y')) {
              const found = captureSelection();
              if (found === null) return;
              event.preventDefault();
              textRef.current = found.text;
              setCopyState('idle');
              setState({ anchor: found.anchor, text: found.text, phase: 'idle' });
              runRef.current(found.text);
            }
          };
          const onViewportChange = (event) => {
            const root = rootRef.current;
            if (root !== null && event.target instanceof Node && root.contains(event.target)) return;
            if (pending) return;
            pending = true;
            window.requestAnimationFrame(() => {
              pending = false;
              adopt();
            });
          };
          document.addEventListener('mouseup', onMouseUp);
          document.addEventListener('keyup', onKeyUp);
          document.addEventListener('keydown', onKeyDown);
          document.addEventListener('selectionchange', onSelectionChange);
          document.addEventListener('scroll', onViewportChange, true);
          window.addEventListener('resize', onViewportChange);
          return () => {
            if (selectionTimer !== null) window.clearTimeout(selectionTimer);
            document.removeEventListener('mouseup', onMouseUp);
            document.removeEventListener('keyup', onKeyUp);
            document.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('selectionchange', onSelectionChange);
            document.removeEventListener('scroll', onViewportChange, true);
            window.removeEventListener('resize', onViewportChange);
          };
        }, []);

        React.useEffect(() => () => {
          if (abortRef.current !== null) abortRef.current.abort();
        }, []);

        React.useEffect(() => {
          if (copyState === 'idle') return undefined;
          const timer = window.setTimeout(() => setCopyState('idle'), 1600);
          return () => window.clearTimeout(timer);
        }, [copyState]);

        const copy = () => {
          const text = state !== null ? state.translation : '';
          if (text === '') return;
          const failed = () => setCopyState('failed');
          try {
            const written = navigator.clipboard.writeText(text);
            if (written && typeof written.then === 'function') written.then(() => setCopyState('copied'), failed);
            else setCopyState('copied');
          } catch (error) {
            failed();
          }
        };

        if (state === null) return null;

        const anchor = state.anchor;

        if (state.phase === 'idle') {
          return h('div', { ref: rootRef, className: 'sst-root' },
            h('style', null, CSS),
            h('button', {
              type: 'button',
              className: 'sst-pill',
              style: pillPlacement(anchor),
              title: state.text.slice(0, 160),
              onMouseDown: (event) => event.preventDefault(),
              onClick: () => run(state.text),
            }, t('trigger')),
          );
        }

        const copyable = state.phase === 'done' && state.translation !== '' && state.skipped === null;
        let body;
        if (state.phase === 'loading') {
          body = h('div', { className: 'sst-muted' }, t('loading'));
        } else if (state.phase === 'error') {
          body = h('div', null,
            h('div', { className: 'sst-error' }, state.error),
            h('button', { type: 'button', className: 'sst-action', onClick: () => run(state.text) }, t('retry')),
          );
        } else if (state.skipped === 'already-target') {
          body = h('div', { className: 'sst-muted' }, t('already'));
        } else {
          body = h('div', null, state.translation);
        }

        const status = copyState === 'copied' ? t('copied') : copyState === 'failed' ? t('copyFailed') : t('title');

        return h('div', { ref: rootRef, className: 'sst-root' },
          h('style', null, CSS),
          h('div', {
            className: 'sst-card',
            role: 'dialog',
            'aria-label': t('title'),
            style: cardPlacement(anchor),
          },
          h('div', { className: 'sst-head' },
            h('span', { className: 'sst-title', role: 'status', 'aria-live': 'polite' }, status),
            h('span', { className: 'sst-actions' },
              copyable
                ? h('button', { type: 'button', className: 'sst-action', onClick: copy }, t('copy'))
                : null,
              h('button', { type: 'button', className: 'sst-action', onClick: close, 'aria-label': t('close') }, '\u00d7'),
            ),
          ),
          h('div', {
            className: 'sst-body',
            'aria-live': 'polite',
            'aria-busy': state.phase === 'loading' ? 'true' : undefined,
          }, body),
          state.truncated ? h('div', { className: 'sst-note' }, t('truncated')) : null,
          ),
        );
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICT),
          'selection-translate: locale dictionary',
        );
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'selection-translate',
          order: 40,
        }, createOverlay(ctx)));
      },
    };
  },
});