
/****************************************************
 INDICRED CAREER — WEBSITE-WIDE VISITOR TRACKER
****************************************************/

(() => {
  "use strict";

  // Replace with your NEW Apps Script Web App URL.
  const API_URL = "https://script.google.com/macros/s/AKfycbxNOudRU1uFiWPUceW4YH2Ef6589I7vSOmIucfOJi8jcU9VobX2r4NAzMlz2XhV131Ohw/exec";

  const CONFIG = {
    SESSION_TIMEOUT: 30 * 60 * 1000,
    SCROLL_THRESHOLDS: [25, 50, 75, 90, 100]
  };

  const STORAGE = {
    VISITOR: "indicred_visitor_id",
    SESSION: "indicred_session_id",
    LAST_ACTIVE: "indicred_last_active",
    FIRST_TOUCH: "indicred_first_touch"
  };

  if (!API_URL.startsWith("https://script.google.com/")) {
    console.error("Indicred Analytics: Configure API_URL first.");
    return;
  }

  const now = Date.now();

  function id(prefix) {
    return prefix + "-" +
      (crypto.randomUUID
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2) +
          Date.now().toString(36));
  }

  function getStorage(key, storage) {
    try {
      return storage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function setStorage(key, value, storage) {
    try {
      storage.setItem(key, value);
    } catch (error) {
      console.warn("Analytics storage unavailable.");
    }
  }

  // Persistent visitor identity.
  let visitorId = getStorage(
    STORAGE.VISITOR,
    localStorage
  );

  if (!visitorId) {
    visitorId = id("VIS");
    setStorage(STORAGE.VISITOR, visitorId, localStorage);
  }

  // Session identity with 30-minute inactivity timeout.
  let sessionId = getStorage(
    STORAGE.SESSION,
    sessionStorage
  );

  const lastActive = Number(
    getStorage(STORAGE.LAST_ACTIVE, sessionStorage) || 0
  );

  if (!sessionId || now - lastActive > CONFIG.SESSION_TIMEOUT) {
    sessionId = id("SES");
    setStorage(STORAGE.SESSION, sessionId, sessionStorage);
  }

  setStorage(STORAGE.LAST_ACTIVE, String(now), sessionStorage);

  // First-touch traffic attribution.
  const params = new URLSearchParams(location.search);

  function detectSource() {
    const utm = params.get("utm_source");

    if (utm) return utm.toLowerCase();

    const referrer = document.referrer;

    if (!referrer) return "direct";

    try {
      const host = new URL(referrer).hostname.toLowerCase();

      if (host.includes("google.")) return "google";
      if (host.includes("bing.")) return "bing";
      if (host.includes("linkedin.")) return "linkedin";
      if (host.includes("facebook.")) return "facebook";
      if (host.includes("instagram.")) return "instagram";
      if (host.includes("youtube.")) return "youtube";
      if (host.includes("t.co") || host.includes("x.com")) return "x";
      if (host === location.hostname) return "internal";

      return host;
    } catch (error) {
      return "referral";
    }
  }

  let firstTouch;

  try {
    firstTouch = JSON.parse(
      getStorage(STORAGE.FIRST_TOUCH, localStorage) || "null"
    );
  } catch (error) {
    firstTouch = null;
  }

  if (!firstTouch) {
    firstTouch = {
      source: detectSource(),
      medium: params.get("utm_medium") || "",
      campaign: params.get("utm_campaign") || "",
      content: params.get("utm_content") || "",
      term: params.get("utm_term") || "",
      landing_page: location.href,
      first_seen: new Date().toISOString()
    };

    setStorage(
      STORAGE.FIRST_TOUCH,
      JSON.stringify(firstTouch),
      localStorage
    );
  }

  // Device and browser detection.
  const ua = navigator.userAgent;

  function detectDevice() {
    if (/iPad|Tablet/i.test(ua)) return "tablet";
    if (/Mobi|Android|iPhone/i.test(ua)) return "mobile";
    return "desktop";
  }

  function detectOS() {
    if (/Windows/i.test(ua)) return "Windows";
    if (/Android/i.test(ua)) return "Android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
    if (/Mac OS/i.test(ua)) return "macOS";
    if (/Linux/i.test(ua)) return "Linux";
    return "Other";
  }

  function detectBrowser() {
    if (/Edg\//i.test(ua)) return "Edge";
    if (/OPR\//i.test(ua)) return "Opera";
    if (/Chrome\//i.test(ua)) return "Chrome";
    if (/Firefox\//i.test(ua)) return "Firefox";
    if (/Safari\//i.test(ua)) return "Safari";
    return "Other";
  }

  const pageStarted = Date.now();
  const sentScrolls = new Set();

  let maxScroll = 0;
  let pageEnded = false;

  function getBaseData() {
    return {
      visitor_id: visitorId,
      session_id: sessionId,

      page_url: location.href,
      page_title: document.title,
      referrer: document.referrer || "",

      landing_page: firstTouch.landing_page,

      device: detectDevice(),
      browser: detectBrowser(),
      os: detectOS(),

      screen: screen.width + "x" + screen.height,
      language: navigator.language || "",

      country: "",
      city: "",

      utm_source: firstTouch.source,
      utm_medium: firstTouch.medium,
      utm_campaign: firstTouch.campaign,
      utm_content: firstTouch.content,
      utm_term: firstTouch.term,

      load_time: Math.round(
        performance.now()
      )
    };
  }

  // Send an event to Apps Script.
  function track(event, extra = {}) {
    const payload = {
      type: "event",
      event,
      ...getBaseData(),
      ...extra
    };

    const body = JSON.stringify(payload);

    try {
      if (navigator.sendBeacon) {
        const blob = new Blob(
          [body],
          { type: "text/plain;charset=UTF-8" }
        );

        const queued = navigator.sendBeacon(API_URL, blob);

        if (queued) return;
      }

      fetch(API_URL, {
        method: "POST",
        mode: "no-cors",
        keepalive: true,
        headers: {
          "Content-Type": "text/plain;charset=UTF-8"
        },
        body
      }).catch(error => {
        console.warn("Analytics event failed:", error);
      });

    } catch (error) {
      console.warn("Analytics error:", error);
    }
  }

  // Initial pageview.
  track("pageview");

  // Scroll depth tracking.
  function handleScroll() {
    const scrollable =
      document.documentElement.scrollHeight - window.innerHeight;

    const percent = scrollable > 0
      ? Math.round((window.scrollY / scrollable) * 100)
      : 100;

    maxScroll = Math.max(maxScroll, Math.min(percent, 100));

    CONFIG.SCROLL_THRESHOLDS.forEach(threshold => {
      if (maxScroll >= threshold && !sentScrolls.has(threshold)) {
        sentScrolls.add(threshold);

        track("scroll", {
          scroll_depth: threshold
        });
      }
    });
  }

  window.addEventListener("scroll", handleScroll, {
    passive: true
  });

  // Track CTA clicks.
  document.addEventListener("click", event => {
    const target = event.target.closest(
      "[data-track], a[href^='tel:'], a[href^='mailto:'], a[href*='wa.me']"
    );

    if (!target) return;

    const label =
      target.getAttribute("data-track") ||
      target.getAttribute("aria-label") ||
      target.innerText?.trim().substring(0, 100) ||
      target.getAttribute("href") ||
      "CTA";

    track("cta_click", {
      event_label: label
    });
  });

  // Track page duration once when the visitor leaves.
  function endPage() {
    if (pageEnded) return;

    pageEnded = true;

    track("page_exit", {
      duration: Math.round(
        (Date.now() - pageStarted) / 1000
      ),
      scroll_depth: maxScroll
    });
  }

  window.addEventListener("pagehide", endPage);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      endPage();
    }
  });

  // Expose a simple event API for custom tracking.
  window.IndicredAnalytics = {
    track: (label, details = {}) => {
      track("custom", {
        event_label: label,
        ...details
      });
    },

    getVisitorId: () => visitorId,
    getSessionId: () => sessionId,
    getAttribution: () => ({ ...firstTouch })
  };

})();
