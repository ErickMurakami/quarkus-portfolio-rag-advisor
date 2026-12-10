'use strict';

const appState = {
  developerId: '', profile: null, advisor: null, retrieval: {}, activeTab: 'profile',
  forms: { advisorQuestion: '', retrievalQuestion: '', mode: 'FOCUSED' }, language: initialUiLanguage
};
function setText(node, key) {
  node.dataset.i18n = key;
  const value = translated(key, appState.language);
  if (node.textContent !== value) node.textContent = value;
}
const byId = id => document.getElementById(id);
const list = value => Array.isArray(value) ? value : [];
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}
function uiElement(tag, text, className) {
  const node = element(tag, null, className);
  if (text != null) setText(node, text);
  return node;
}
function status(id, message, error = false) {
  const node = byId(id);
  setText(node, message);
  node.classList.toggle('error', error);
}
function developerId() {
  const id = byId('developer-id').value.trim();
  if (!/^[1-9]\d*$/.test(id) || BigInt(id) > 9223372036854775807n) {
    throw new Error('Enter a positive developer ID within the supported range.');
  }
  appState.developerId = id;
  return id;
}
async function request(url, options = {}) {
  let response;
  try { response = await fetch(url, { ...options, signal: options.signal ?? AbortSignal.timeout(90000) }); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Unable to reach the server. Check the connection and try again.');
  }
  if (!response.ok) {
    const messages = {
      400: 'The request was rejected. Check the developer ID and question.',
      403: 'Operations are available only in the local development demo.',
      404: 'The requested developer or resource was not found.',
      409: 'A profile with this username or an active ingestion job may already exist.',
      413: 'The upload exceeds the supported size.',
      429: 'The service is busy. Please wait before trying again.'
    };
    // Never display server error bodies: they can include internal or private data.
    throw new Error(messages[response.status] ?? 'The server could not complete the request. Check that the developer exists and the backend is configured.');
  }
  try { return await response.json(); }
  catch { throw new Error('The server returned an unreadable response. Please try again.'); }
}
function sourceLink(name, reference) {
  const fallback = element('span', name);
  if (!reference) return fallback;
  try {
    const url = new URL(reference);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return fallback;
    const link = element('a', name);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.referrerPolicy = 'no-referrer';
    return link;
  } catch { return fallback; }
}
function tags(values) {
  const container = element('div', null, 'tags');
  list(values).forEach(value => container.append(element('span', value)));
  return container;
}

function technologyTag(name) {
  const tag = element('span', null, 'technology');
  const path = technologyLogo(name);
  if (path) {
    const logo = element('img', null, 'technology-logo');
    logo.src = path + '?v=pages-1';
    if (monochromeTechnologyLogos.has(path)) logo.dataset.monochrome = 'true';
    logo.alt = '';
    logo.width = 20;
    logo.height = 20;
    logo.loading = 'lazy';
    logo.decoding = 'async';
    logo.setAttribute('aria-hidden', 'true');
    logo.addEventListener('error', () => { logo.hidden = true; });
    tag.append(logo);
  }
  tag.append(element('span', name));
  return tag;
}
function technologyTags(names) {
  const container = element('div', null, 'technologies');
  names.forEach(name => container.append(technologyTag(name)));
  return container;
}
document.querySelectorAll('.app-technologies > span').forEach(tag => {
  const item = technologyTag(tag.textContent);
  tag.replaceWith(item);
});

const themeToggle = byId('theme-toggle');
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = theme === 'dark' ? 'Light theme' : 'Dark theme';
  setText(themeToggle, label);
  themeToggle.setAttribute('aria-label', translated(`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`, appState.language));
}
let savedTheme;
try { savedTheme = localStorage.getItem('portfolio-theme'); } catch { /* Storage is optional. */ }
setTheme(['light', 'dark'].includes(savedTheme) ? savedTheme : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try { localStorage.setItem('portfolio-theme', theme); } catch { /* Keep the session theme. */ }
});

const skillCategories = {
  LANGUAGE: 'Languages', FRAMEWORK: 'Frameworks', DATABASE: 'Databases',
  ARCHITECTURE: 'Architecture', TOOL: 'Tools', OTHER: 'Other'
};
let profileController;
let profileVersion = 0;
async function loadProfile() {
  const version = ++profileVersion;
  profileController?.abort();
  appState.profile = null;
  byId('profile-result').replaceChildren();
  byId('profile-result').setAttribute('aria-busy', 'false');
  let id;
  try { id = developerId(); }
  catch (error) { status('profile-status', error.message, true); return; }
  const controller = new AbortController();
  profileController = controller;
  const timeout = setTimeout(() => controller.abort(), 30000);
  status('profile-status', 'Loading developer profile…');
  byId('profile-result').setAttribute('aria-busy', 'true');
  try {
    const profile = await request(`/api/v1/developers/${id}`, { signal: controller.signal });
    if (version !== profileVersion) return;
    if (!profile || profile.id == null) { status('profile-status', 'No developer profile was returned.'); return; }
    appState.profile = profile;
    byId('selected-developer').textContent = `${profile.fullName || ''}${profile.githubUsername ? ' · @' + profile.githubUsername : ''}`;
    delete byId('selected-developer').dataset.i18n;
    const result = byId('profile-result');
    const identity = element('div', null, 'profile-identity');
    identity.append(profile.fullName ? element('h3', profile.fullName) : uiElement('h3', 'Unnamed developer'));
    const username = element('p', null, 'muted');
    username.append(profile.githubUsername
      ? sourceLink(`@${profile.githubUsername}`, `https://github.com/${encodeURIComponent(profile.githubUsername)}`)
      : uiElement('span', 'No GitHub username declared.'));
    identity.append(username);
    result.append(identity, uiElement('h3', 'Technical stack', 'stack-heading'));
    const skills = list(profile.skills).filter(Boolean);
    const skillCards = element('div', null, 'skill-cards');
    result.append(skillCards);
    for (const [category, label] of Object.entries(skillCategories)) {
      const names = skills.filter(skill => skill.category === category).map(skill => skill.name);
      if (names.length) {
        const group = element('section', null, 'skill-group workspace-card profile-skill-card'
          + (category === 'TOOL' ? ' skill-group--wide' : ''));
        group.append(uiElement('h4', label), technologyTags(names));
        skillCards.append(group);
      }
    }
    status('profile-status', skills.length ? 'Declared base stack · not verified by repository evidence' : 'No technical skills have been declared.');
  } catch (error) {
    if (version === profileVersion) status('profile-status', error.name === 'AbortError' ? 'Profile request timed out. Try refreshing.' : error.message, true);
  } finally {
    clearTimeout(timeout);
    if (version === profileVersion) byId('profile-result').setAttribute('aria-busy', 'false');
  }
}
let profileTimer;
byId('developer-id').addEventListener('input', () => {
  clearTimeout(profileTimer);
  ++profileVersion;
  profileController?.abort();
  appState.developerId = byId('developer-id').value.trim();
  appState.profile = null;
  setText(byId('selected-developer'), 'No developer selected');
  updateSelectionUrl();
  byId('profile-result').replaceChildren();
  byId('profile-result').setAttribute('aria-busy', 'false');
  status('profile-status', 'Waiting for developer ID…');
  document.dispatchEvent(new Event('developer-changed'));
  profileTimer = setTimeout(loadProfile, 350);
});
byId('profile-refresh').addEventListener('click', () => { clearTimeout(profileTimer); loadProfile(); });

function questionBody(id) {
  const question = byId(id).value.trim();
  if (!question) throw new Error('Enter a question before continuing.');
  return JSON.stringify({ question });
}
function similarity(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `Cosine similarity ${value.toFixed(3)}` : 'Similarity unavailable';
}
function setAdvisorState(state, message) {
  const headings = {
    idle: 'Ready to analyze', changed: 'Developer selection changed',
    loading: 'Analyzing evidence', complete: 'Analysis ready',
    empty: 'No analysis available', error: 'Analysis could not complete'
  };
  byId('advisor-state').dataset.state = state;
  setText(byId('advisor-state-title'), headings[state]);
  byId('advisor-progress').hidden = state !== 'loading';
  status('advisor-status', message, state === 'error');
}
function advisorCard(title) {
  const card = element('article', null, 'advisor-card analysis-section');
  card.append(uiElement('h3', title));
  return card;
}
function renderAdvisor(data) {
  appState.advisor = data;
  const result = byId('advisor-result');
  if (!data || typeof data.answer !== 'string' || !data.answer.trim()) {
    setAdvisorState('empty', 'No analysis was returned. Try a different question.');
    return;
  }
  const answer = advisorCard('Analysis');
  answer.append(element('p', data.answer, 'prose'));
  result.append(answer);
  const strengths = advisorCard('Demonstrated strengths');
  const items = element('ul');
  list(data.strengths).forEach(value => items.append(element('li', value)));
  strengths.append(items.children.length ? items : uiElement('p', 'No strengths were returned.', 'muted'));
  result.append(strengths);
  const tips = advisorCard('Recommendations');
  list(data.tips).filter(Boolean).forEach(tip => {
    const card = element('article', null, 'advisor-tip');
    const heading = element('div', null, 'result-title');
    heading.append(tip.title ? element('h4', tip.title) : uiElement('h4', 'Recommendation'));
    if (['HIGH', 'MEDIUM', 'LOW'].includes(tip.priority)) {
      heading.append(uiElement('span', tip.priority, `priority priority-${tip.priority.toLowerCase()}`));
    }
    card.append(heading, element('p', tip.description, 'prose'));
    if (list(tip.relatedRepos).length) card.append(tags(tip.relatedRepos));
    tips.append(card);
  });
  if (!list(data.tips).some(Boolean)) tips.append(uiElement('p', 'No recommendations were returned.', 'muted'));
  result.append(tips);
  const sources = advisorCard('Sources');
  list(data.sources).filter(Boolean).forEach(source => {
    const row = element('div', null, 'source-row');
    row.append(sourceLink(source.repo, source.sourceReference), uiElement('span', similarity(source.similarity), 'similarity'));
    if (!source.sourceReference) row.append(uiElement('span', 'Source without a public link', 'muted'));
    sources.append(row);
  });
  if (!list(data.sources).length) sources.append(uiElement('p', 'No evidence sources were returned.', 'muted'));
  result.append(sources);
  setAdvisorState('complete', 'Analysis complete. Review recommendations against the source evidence.');
}
const advisorForm = byId('advisor-form');
let advisorController;
let advisorVersion = 0;
if (advisorForm) {
  advisorForm.querySelectorAll('[data-question]').forEach(button => button.addEventListener('click', () => {
    byId('advisor-question').value = translated(button.dataset.question, appState.language);
    appState.forms.advisorQuestion = byId('advisor-question').value;
    byId('advisor-question').focus();
  }));
  advisorForm.addEventListener('submit', async event => {
    event.preventDefault();
    let id, body;
    try { id = developerId(); body = questionBody('advisor-question'); }
    catch (error) { setAdvisorState('error', error.message); return; }
    const version = ++advisorVersion;
    advisorController?.abort();
    const controller = new AbortController();
    advisorController = controller;
    const timeout = setTimeout(() => controller.abort(), 90000);
    const button = advisorForm.querySelector('[type="submit"]');
    button.disabled = true;
    setText(button, 'Analyzing…');
    appState.advisor = null;
    byId('advisor-result').replaceChildren();
    byId('advisor-result').setAttribute('aria-busy', 'true');
    setAdvisorState('loading', 'Analyzing repository evidence…');
    try {
      const data = await request(`/api/v1/developers/${id}/advisor`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal
      });
      if (version === advisorVersion) renderAdvisor(data);
    } catch (error) {
      if (version === advisorVersion) setAdvisorState('error', error.name === 'AbortError' ? 'Analysis timed out. Please try again.' : error.message);
    } finally {
      clearTimeout(timeout);
      if (version === advisorVersion) {
        button.disabled = false;
        setText(button, 'Analyze portfolio');
        byId('advisor-result').setAttribute('aria-busy', 'false');
      }
    }
  });
  document.addEventListener('developer-changed', () => {
    const hadAdvisorOutput = byId('advisor-state').dataset.state !== 'idle';
    ++advisorVersion;
    advisorController?.abort();
    appState.advisor = null;
    byId('advisor-result').replaceChildren();
    byId('advisor-result').setAttribute('aria-busy', 'false');
    const button = advisorForm.querySelector('[type="submit"]');
    button.disabled = false;
    setText(button, 'Analyze portfolio');
    if (hadAdvisorOutput) setAdvisorState('changed', 'Developer changed. Run a new analysis.');
    else setAdvisorState('idle', 'Select a developer and ask a question to begin.');
  });
}

let retrievalController;
let retrievalVersion = 0;
const retrievalForm = byId('retrieval-form');
function clearRetrieval() {
  const hadOutput = Object.keys(appState.retrieval).length > 0 || byId('retrieval-results').children.length > 0;
  appState.retrieval = {};
  ++retrievalVersion;
  retrievalController?.abort();
  byId('retrieval-results').replaceChildren();
  byId('retrieval-results').setAttribute('aria-busy', 'false');
  retrievalForm.querySelectorAll('[type="submit"]').forEach(button => { button.disabled = false; });
  status('retrieval-status', hadOutput ? 'Inputs changed. Search again to refresh evidence.' : 'Ask a question to inspect public evidence.');
}
function renderEvidence(panel, chunks, mode) {
  if (!Array.isArray(chunks)) throw new Error('The server returned an unreadable evidence response.');
  if (!chunks.length) {
    panel.append(uiElement('p', mode === 'OVERVIEW'
      ? 'No public evidence met the OVERVIEW similarity threshold (0.65). The developer may also have no indexed public documents.'
      : 'No public evidence was found. This developer may have no indexed public documents.', 'notice'));
    return;
  }
  const repositories = new Set(chunks.map(chunk => chunk.sourceReference));
  panel.append(uiElement('p', `${chunks.length} chunks · ${repositories.size} distinct repositories`, 'note'));
  chunks.forEach((chunk, index) => {
    const card = element('article', null, 'result-entry workspace-card');
    const head = element('header', null, 'result-head');
    const heading = element('h4', null, 'result-repo');
    heading.append(sourceLink(chunk.repo, chunk.sourceReference));
    head.append(heading, uiElement('span', similarity(chunk.similarity), 'similarity'));
    if (chunk.sourceReference) {
      const reference = element('p', null, 'result-reference');
      reference.append(uiElement('span', 'Document reference', 'result-reference-label'), element('span', chunk.sourceReference, 'result-reference-value'));
      head.append(reference);
    }
    // The full, unmodified text always stays in the DOM; CSS clamps the preview.
    const content = element('p', chunk.content, 'prose result-content');
    const id = `evidence-${mode.toLowerCase()}-${index + 1}`;
    content.id = id;
    const foot = element('footer', null, 'result-foot');
    foot.append(uiElement('span', `Excerpt ${index + 1} of ${chunks.length}`, 'result-index'));
    const text = String(chunk.content ?? '');
    if (text.length > 280 || text.split('\n').length > 4) {
      content.classList.toggle('is-collapsed', true);
      const toggle = uiElement('button', 'View full excerpt', 'secondary result-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', id);
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(expanded));
        content.classList.toggle('is-collapsed', !expanded);
        setText(toggle, expanded ? 'Collapse excerpt' : 'View full excerpt');
      });
      foot.append(toggle);
    }
    card.append(head, content, foot);
    panel.append(card);
  });
}
retrievalForm.addEventListener('submit', async event => {
  event.preventDefault();
  let id, body;
  try { id = developerId(); body = questionBody('retrieval-question'); }
  catch (error) { status('retrieval-status', error.message, true); return; }
  const modes = event.submitter?.value === 'compare' ? ['FOCUSED', 'OVERVIEW'] : [retrievalForm.querySelector('[name="mode"]:checked').value];
  const version = ++retrievalVersion;
  retrievalController?.abort();
  const controller = new AbortController();
  retrievalController = controller;
  const timeout = setTimeout(() => controller.abort(), 90000);
  const results = byId('retrieval-results');
  results.replaceChildren();
  results.className = modes.length === 2 ? 'comparison' : '';
  results.setAttribute('aria-busy', 'true');
  retrievalForm.querySelectorAll('[type="submit"]').forEach(button => { button.disabled = true; });
  status('retrieval-status', `Searching public evidence for developer ${id}…`);
  const outcomes = await Promise.all(modes.map(async mode => {
    const panel = element('section', null, 'evidence-panel');
    panel.setAttribute('aria-label', `${mode} results`);
    panel.append(element('h3', mode));
    results.append(panel);
    try {
      const chunks = await request(`/api/v1/developers/${id}/retrieval?mode=${mode}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: controller.signal
      });
      if (version !== retrievalVersion) return false;
      appState.retrieval[mode] = { developerId: id, question: JSON.parse(body).question, chunks };
      renderEvidence(panel, chunks, mode);
      return true;
    } catch (error) {
      if (version === retrievalVersion) appState.retrieval[mode] = { error: error.message };
      if (version === retrievalVersion) panel.append(uiElement('p', error.name === 'AbortError' ? 'Search timed out. Please try again.' : error.message, 'error'));
      return false;
    }
  }));
  clearTimeout(timeout);
  if (version === retrievalVersion) {
    results.setAttribute('aria-busy', 'false');
    retrievalForm.querySelectorAll('[type="submit"]').forEach(button => { button.disabled = false; });
    status('retrieval-status', outcomes.every(Boolean) ? `Search complete · developer ${id} · public sources only` : 'Some evidence searches could not complete. Review the message for each mode.', !outcomes.every(Boolean));
  }
});
byId('retrieval-question').addEventListener('input', clearRetrieval);
document.addEventListener('developer-changed', clearRetrieval);

// Keep the selection resolver separate so a future ?github= lookup can be added
// here when a supported API contract exists. No username endpoint is assumed.
function selectionFromUrl(url) {
  return { developerId: url.searchParams.get('developerId') ?? '' };
}
function updateSelectionUrl() {
  const url = new URL(window.location.href);
  const value = appState.developerId;
  if (/^[1-9]\d*$/.test(value) && BigInt(value) <= 9223372036854775807n) url.searchParams.set('developerId', value);
  else url.searchParams.delete('developerId');
  window.history.replaceState(null, '', url);
}
const tabNames = ['profile', 'retrieval', 'advisor', 'setup'];
function activateTab(name, focus = false) {
  if (!tabNames.includes(name) || byId(`tab-${name}`).disabled) return;
  appState.activeTab = name;
  for (const current of tabNames) {
    const selected = current === name;
    byId(`tab-${current}`).setAttribute('aria-selected', String(selected));
    byId(`tab-${current}`).tabIndex = selected ? 0 : -1;
    byId(current).hidden = !selected;
  }
  if (focus) byId(`tab-${name}`).focus();
}
for (const [index, name] of tabNames.entries()) {
  byId(`tab-${name}`).addEventListener('click', () => activateTab(name));
  byId(`tab-${name}`).addEventListener('keydown', event => {
    const available = tabNames.filter(tab => !byId(`tab-${tab}`).disabled);
    const currentIndex = available.indexOf(name);
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    let target = offset ? (currentIndex + offset + available.length) % available.length : null;
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = available.length - 1;
    if (target != null) { event.preventDefault(); activateTab(available[target], true); }
  });
}
function applyLanguage() {
  translateUi(appState.language);
}
byId('language-toggle').addEventListener('click', () => {
  appState.language = appState.language === 'pt' ? 'en' : 'pt';
  try { localStorage.setItem('portfolio-language', appState.language); } catch { /* Optional storage. */ }
  applyLanguage();
});
byId('advisor-question')?.addEventListener('input', () => { appState.forms.advisorQuestion = byId('advisor-question').value; });
byId('retrieval-question').addEventListener('input', () => { appState.forms.retrievalQuestion = byId('retrieval-question').value; });
retrievalForm.querySelectorAll('[name="mode"]').forEach(input => input.addEventListener('change', () => { appState.forms.mode = input.value; }));
function loadUrlSelection() {
  const selection = selectionFromUrl(new URL(window.location.href));
  if (selection.developerId !== appState.developerId) {
    byId('developer-id').value = selection.developerId;
    byId('developer-id').dispatchEvent(new Event('input'));
  }
}
window.addEventListener('popstate', loadUrlSelection);
activateTab('profile');
applyLanguage();
loadUrlSelection();
