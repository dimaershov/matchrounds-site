const containerId = 'GTM-NSZG67Z4';
const measurementId = 'G-DVFEYFXW1J';
const preferenceKey = 'matchrounds-analytics';
const disableKey = 'ga-disable-' + measurementId;
const settings = document.querySelector('#analytics-settings');
const accessDialog = document.querySelector('#analytics-required');
const preferences = document.querySelector('#analytics-preferences');
const accept = document.querySelector('#allow-analytics');
const allowAndContinue = document.querySelector('#allow-analytics-and-continue');
const reject = document.querySelector('#decline-analytics');
const canonicalUrl = document.querySelector('link[rel="canonical"]').href;

function readPreference() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    return saved === 'granted' || saved === 'denied' ? saved : null;
  } catch {
    return null;
  }
}

// Keep the regional default separate from the user's saved choice.
let regionalDefault = document.documentElement.dataset.analyticsDefault;
const regionEndpoint = document.documentElement.dataset.regionEndpoint;
if (regionEndpoint && readPreference() === null) {
  try {
    const response = await fetch(regionEndpoint, {
      credentials: 'omit', signal: AbortSignal.timeout(3000),
    });
    if (response.ok && (await response.json()).analyticsByDefault === true) regionalDefault = 'granted';
  } catch {
    // Ask for consent if the regional lookup is unavailable.
  }
}
let preference = readPreference() ?? (regionalDefault === 'granted' ? 'granted' : null);
let loaded = false;

function gtag() {
  window.dataLayer.push(arguments);
}

function updateConsent() {
  const allowed = preference === 'granted';
  window[disableKey] = !allowed;
  if (!allowed) {
    if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' });
    return;
  }

  if (loaded) {
    gtag('consent', 'update', { analytics_storage: 'granted' });
    return;
  }

  window.dataLayer = window.dataLayer || [];
  gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: canonicalUrl,
  });
  gtag('consent', 'update', { analytics_storage: 'granted' });
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtm.js?id=' + containerId;
  document.head.append(script);
  loaded = true;
}

function syncDialogs() {
  if (preference === 'denied') {
    if (settings?.open) settings.close();
    if (!accessDialog.open) accessDialog.showModal();
  } else if (preference === 'granted') {
    if (settings?.open) settings.close();
    if (accessDialog.open) accessDialog.close();
  } else {
    settings?.showModal();
  }
}

function setPreference(value) {
  const withdrawingConsent = preference === 'granted' && value === 'denied';
  preference = value;
  try {
    localStorage.setItem(preferenceKey, value);
  } catch {
    // The current choice still applies for this page.
  }
  updateConsent();
  if (withdrawingConsent) {
    for (const name of ['_ga', '_ga_' + measurementId.slice(2)]) {
      document.cookie = name + '=; Max-Age=0; Path=/';
      document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
    }
  }
  syncDialogs();
}

if (typeof accessDialog?.showModal === 'function') {
  allowAndContinue.addEventListener('click', () => setPreference('granted'));
  accessDialog.addEventListener('cancel', event => event.preventDefault());
  if (settings) {
    preferences.hidden = false;
    preferences.addEventListener('click', () => settings.showModal());
    accept.addEventListener('click', () => setPreference('granted'));
    reject.addEventListener('click', () => setPreference('denied'));
    settings.addEventListener('cancel', event => {
      event.preventDefault();
      setPreference('denied');
    });
  }
  syncDialogs();
}
updateConsent();

export function trackSchedule(event, mode, participantCount) {
  if (preference !== 'granted') return;
  gtag('event', event, {
    send_to: measurementId,
    page_location: canonicalUrl,
    schedule_format: mode,
    participant_count: participantCount,
  });
}
