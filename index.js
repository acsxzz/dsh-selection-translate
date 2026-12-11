/**
 * Host half of the selection translation plugin.
 *
 * One same-origin route forwards a selected fragment to the shipped `translator`
 * service (Bing or Google anonymous endpoints; no API key, no Session records).
 * The browser half owns selection detection, placement and display.
 *
 * No bare imports on purpose: a locally installed bundle resolves from its own
 * directory, which has no node_modules, so this file only uses `ctx` services.
 */

/** Anonymous endpoints the shipped translator can reach without credentials. */
const ANONYMOUS_PROVIDERS = ['bing', 'google'];

/** Route this plugin answers; the client half fetches the same path. */
const ROUTE = '/selection-translate/translate';

/** Reject oversized bodies before buffering them. */
const MAX_BODY_BYTES = 64 * 1024;

/** The translator's own per-request ceiling; keep configured values below it. */
const TRANSLATOR_CHAR_LIMIT = 4000;

const DEFAULT_SETTINGS = Object.freeze({
  provider: 'bing',
  targetLanguage: 'zh-CN',
  sourceLanguage: 'auto',
  maxChars: 1200,
});

/**
 * Read a tunable setting, falling back to the default when it is absent or unusable.
 * @param raw - plugin config from cordis.patch.yml.
 * @returns effective settings plus any provider value that was replaced.
 */
function normalizeSettings(raw) {
  const input = raw !== null && typeof raw === 'object' ? raw : {};
  const configured = typeof input.provider === 'string' ? input.provider.trim().toLowerCase() : '';
  const provider = ANONYMOUS_PROVIDERS.includes(configured) ? configured : DEFAULT_SETTINGS.provider;
  const targetLanguage = typeof input.targetLanguage === 'string' && input.targetLanguage.trim() !== ''
    ? input.targetLanguage.trim()
    : DEFAULT_SETTINGS.targetLanguage;
  const sourceLanguage = typeof input.sourceLanguage === 'string' && input.sourceLanguage.trim() !== ''
    ? input.sourceLanguage.trim()
    : DEFAULT_SETTINGS.sourceLanguage;
  const maxChars = Number.isInteger(input.maxChars) && input.maxChars > 0
    ? Math.min(input.maxChars, TRANSLATOR_CHAR_LIMIT)
    : DEFAULT_SETTINGS.maxChars;
  return {
    provider,
    targetLanguage,
    sourceLanguage,
    maxChars,
    replacedProvider: configured !== '' && configured !== provider ? configured : null,
  };
}

function sendJson(res, status, payload) {
  try {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    // The peer already went away; nothing left to answer.
  }
}

/**
 * Accept only callers whose page was served by this same host.
 *
 * A browser sends `Origin` on a same-origin POST, and that origin can be a LAN
 * address, a reverse-proxy host name or a Desktop `dsh-app:` page. Comparing it
 * with the request's own Host header keeps the "same-origin only" property for
 * every deployment shape instead of hard-coding loopback.
 */
function sameOrigin(req) {
  const headers = (req && req.headers) || {};
  if (String(headers['sec-fetch-site'] || '') === 'cross-site') return false;
  const origin = String(headers.origin || '');
  if (origin === '') return true;
  if (origin === 'null') return false;
  try {
    const url = new URL(origin);
    if (url.protocol === 'dsh-app:') return true;
    const forwarded = String(headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const host = forwarded !== '' ? forwarded : String(headers.host || '').toLowerCase();
    if (host !== '' && url.host.toLowerCase() === host) return true;
    return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Collect a bounded JSON body.
 * @param req - Node request.
 * @returns parsed payload, or a rejection carrying a client-safe code.
 */
function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('request body too large'), { code: 'REQUEST_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', () => reject(Object.assign(new Error('request failed'), { code: 'REQUEST_FAILED' })));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim() === '') return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(Object.assign(new Error('body is not JSON'), { code: 'INVALID_BODY' }));
      }
    });
  });
}

/**
 * Cut a long selection at a readable boundary without splitting a surrogate pair.
 * @param text - original selection.
 * @param limit - maximum UTF-16 code units to keep.
 * @returns the kept prefix.
 */
function cutText(text, limit) {
  let cut = Math.min(limit, text.length);
  const code = text.charCodeAt(cut - 1);
  if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
  const slice = text.slice(0, cut);
  const boundary = slice.search(/\s+\S*$/);
  if (boundary > cut * 0.6) return slice.slice(0, boundary).replace(/\s+$/, '');
  return slice;
}

/** Count Chinese characters and Latin letters to skip pointless zh-to-zh calls. */
function scriptCounts(text) {
  const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  return { cjk, latin };
}

/**
 * Build the request handler bound to one resolved configuration.
 * @param ctx - plugin context (for `ctx.translator`).
 * @param settings - effective plugin settings.
 * @param log - warning sink.
 * @returns Node request handler.
 */
function createHandler(ctx, settings, log) {
  return function handleTranslate(req, res) {
    if (req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        provider: settings.provider,
        targetLanguage: settings.targetLanguage,
        sourceLanguage: settings.sourceLanguage,
        maxChars: settings.maxChars,
        translator: typeof ctx.get('translator') === 'object',
      });
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'POST only' });
      return;
    }
    if (!sameOrigin(req)) {
      sendJson(res, 403, { ok: false, code: 'CROSS_ORIGIN', message: 'same-origin requests only' });
      return;
    }

    const translator = ctx.get('translator');
    if (translator === undefined || typeof translator.translate !== 'function') {
      sendJson(res, 503, {
        ok: false,
        code: 'TRANSLATOR_UNAVAILABLE',
        message: 'translation service is not mounted',
      });
      return;
    }

    readJson(req).then(async (payload) => {
      const source = typeof payload.text === 'string' ? payload.text.trim() : '';
      if (source === '') {
        sendJson(res, 400, { ok: false, code: 'EMPTY_TEXT', message: 'text is empty' });
        return;
      }
      let text = source;
      let truncated = false;
      if (text.length > settings.maxChars) {
        text = cutText(text, settings.maxChars);
        truncated = true;
      }
      const counts = scriptCounts(text);
      if (settings.targetLanguage.toLowerCase().startsWith('zh') && counts.cjk > 0 && counts.cjk >= counts.latin) {
        sendJson(res, 200, { ok: true, translation: text, provider: settings.provider, skipped: 'already-target', truncated });
        return;
      }

      const controller = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const spec = translator.resolve({
          text,
          targetLanguage: settings.targetLanguage,
          sourceLanguage: settings.sourceLanguage,
          provider: settings.provider,
        });
        const translation = await translator.translate(spec, controller.signal);
        sendJson(res, 200, {
          ok: true,
          translation,
          provider: spec.provider,
          targetLanguage: spec.targetLanguage,
          truncated,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        const code = typeof error?.code === 'string' ? error.code : 'TRANSLATION_FAILED';
        log('translation failed: ' + code + ' ' + String((error && error.message) || error));
        sendJson(res, 502, {
          ok: false,
          code,
          message: typeof error?.message === 'string' ? error.message : 'translation failed',
        });
      }
    }, (error) => {
      const code = typeof error?.code === 'string' ? error.code : 'INVALID_BODY';
      sendJson(res, code === 'REQUEST_TOO_LARGE' ? 413 : 400, { ok: false, code, message: 'request body was rejected' });
    });
  };
}

/**
 * Mount the route once the optional Web carrier exists.
 * @param ctx - plugin context.
 * @param config - plugin config.
 */
export function apply(ctx, config) {
  const settings = normalizeSettings(config);
  const log = (message) => {
    try {
      console.warn('[selection-translate] ' + message);
    } catch {
      // A logging failure must never stop the plugin.
    }
  };
  if (settings.replacedProvider !== null) {
    log('provider "' + settings.replacedProvider + '" needs a Session; using "' + settings.provider + '"');
  }

  const handler = createHandler(ctx, settings, log);
  let registered = false;

  const register = () => {
    if (registered) return false;
    let webServer;
    try {
      webServer = ctx.get('webServer');
    } catch {
      webServer = undefined;
    }
    if (webServer === undefined || typeof webServer.register !== 'function') return false;
    registered = true;
    try {
      ctx.effect(
        () => webServer.register({ kind: 'exact', path: ROUTE, handler }),
        'selection-translate: translate route',
      );
    } catch (error) {
      registered = false;
      log('route registration failed: ' + String((error && error.message) || error));
      return false;
    }
    return true;
  };

  if (register()) return;
  try {
    if (typeof ctx.inject === 'function') ctx.inject(['webServer'], () => register());
  } catch (error) {
    log('webServer injection failed: ' + String((error && error.message) || error));
  }
}