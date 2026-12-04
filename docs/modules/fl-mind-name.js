/* fl-mind-name.js
 * v-names-everywhere-v0.1
 * One answer: who is the mind in use?
 * Reads the page state and PROVIDERS. Writes nothing.
 * The label joins a real model name and a short provider word with a middle dot.
 */
(function () {
  'use strict';

  var SHORT = {
    ollama: 'Ollama',
    lmstudio: 'LM Studio',
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    google: 'Google',
    groq: 'Groq',
    xai: 'xAI',
    together: 'Together AI',
    openrouter: 'OpenRouter',
    mistral: 'Mistral AI',
    deepseek: 'DeepSeek',
    huggingface: 'Hugging Face',
    browser: 'Browser AI',
    'custom-openai': 'Custom endpoint',
    custom: 'Custom endpoint',
    'openai-compat-local': 'Local server',
    mesh: 'Mesh peer'
  };

  var GENERIC = {
    llama: 1,
    qwen: 1,
    'qwen-7b': 1,
    'qwen-3b': 1,
    mixtral: 1,
    deepseek: 1,
    'deepseek-r1-7b': 1,
    'deepseek-r1-1.5b': 1,
    grok: 1
  };

  function stripParen(name) {
    return String(name).replace(/\s*\([^)]*\)\s*$/, '').replace(/^\s+|\s+$/g, '');
  }

  function providerLabel(providerKey) {
    var key = providerKey == null ? '' : String(providerKey);
    if (!key) return '';
    if (key === 'mesh') return 'Mesh peer';
    if (key === 'browser') return 'Browser AI';
    if (key === 'openai-compat-local') return 'Local server';
    if (key === 'custom-openai' || key === 'custom') return 'Custom endpoint';
    var derived = '';
    try {
      if (typeof PROVIDERS !== 'undefined' && PROVIDERS && PROVIDERS[key] && PROVIDERS[key].name) {
        derived = stripParen(PROVIDERS[key].name);
      }
    } catch (e) {}
    if (derived) return derived;
    if (SHORT[key]) return SHORT[key];
    return key;
  }

  function pageState() {
    try {
      if (typeof state !== 'undefined' && state) return state;
    } catch (e) {}
    return null;
  }

  function kindOf(st) {
    if (!st) return 'none';
    if (st.provider === 'browser') return 'browser';
    if (st.provider === 'openai-compat-local') return 'local';
    if (st.meshInference) return 'mesh';
    if (st.isLocal) return 'local';
    if (st.apiKey) return 'cloud';
    return 'none';
  }

  function selectedModel() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem) {
        return localStorage.getItem('fl_selected_model') || '';
      }
    } catch (e) {}
    return '';
  }

  function modelLabel() {
    var st = pageState();
    var kind = kindOf(st);
    if (kind === 'none' || !st) return '';
    if (kind === 'mesh') return st.meshModel || st.ollamaModel || '';
    if (kind === 'browser') {
      try {
        if (typeof BrowserAI !== 'undefined' && BrowserAI && BrowserAI.modelName) return String(BrowserAI.modelName);
      } catch (e) {}
      return '';
    }
    if (kind === 'local') {
      if (st.ollamaModel) return String(st.ollamaModel);
      try {
        if (typeof FLActiveModel !== 'undefined' && FLActiveModel && typeof FLActiveModel.get === 'function') {
          var got = FLActiveModel.get();
          if (got && got.model) return String(got.model);
        }
      } catch (e2) {}
      var picked = selectedModel();
      return picked ? String(picked) : '';
    }
    var models = null;
    try {
      if (typeof PROVIDERS !== 'undefined' && PROVIDERS && st.provider && PROVIDERS[st.provider]) {
        models = PROVIDERS[st.provider].models || null;
      }
    } catch (e3) {}
    var key = st.model ? String(st.model) : '';
    if (!key) return '';
    if (models && Object.prototype.hasOwnProperty.call(models, key)) {
      return models[key] ? String(models[key]) : '';
    }
    if (GENERIC[key]) return '';
    return key;
  }

  function labelFor(model, provider) {
    var m = model ? String(model) : '';
    var p = provider ? String(provider) : '';
    if (m && p) return m + ' \u00B7 ' + p;
    if (p) return p;
    if (m) return m;
    return '';
  }

  function current() {
    var st = pageState();
    var kind = kindOf(st);
    if (kind === 'none' || !st) {
      return { kind: 'none', provider: '', model: '', label: '', providerKey: '' };
    }
    var providerKey = st.provider || '';
    var use = providerKey;
    if (kind === 'mesh') use = 'mesh';
    else if (kind === 'browser') use = 'browser';
    else if (kind === 'local' && !providerKey) use = 'ollama';
    var provider = providerLabel(use);
    var model = modelLabel();
    return {
      kind: kind,
      provider: provider,
      model: model,
      label: labelFor(model, provider),
      providerKey: providerKey
    };
  }

  function knownKey(raw) {
    if (!raw) return false;
    if (raw === 'mesh' || raw === 'browser' || raw === 'openai-compat-local' || raw === 'custom-openai' || raw === 'custom') return true;
    if (SHORT[raw]) return true;
    try {
      if (typeof PROVIDERS !== 'undefined' && PROVIDERS && PROVIDERS[raw]) return true;
    } catch (e) {}
    return false;
  }

  function describe(prov) {
    if (!prov || typeof prov !== 'object') return '';
    var model = prov.model == null ? '' : String(prov.model);
    var raw = prov.provider == null ? '' : String(prov.provider);
    var provider = raw ? (knownKey(raw) ? providerLabel(raw) : raw) : '';
    return labelFor(model, provider);
  }

  window.FlMindName = {
    current: current,
    describe: describe,
    providerLabel: providerLabel,
    modelLabel: modelLabel,
    labelFor: labelFor
  };
})();
