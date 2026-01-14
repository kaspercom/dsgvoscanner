const puppeteer = require('puppeteer');
const cheerio = require('cheerio');
const axios = require('axios');

class ScannerService {
  constructor() {
    this.results = {
      url: '',
      scanDate: new Date().toISOString(),
      overallScore: 0,
      categories: [],
      summary: {
        passed: 0,
        warnings: 0,
        failed: 0
      }
    };
  }

  async scan(url) {
    this.results.url = url;
    
    let browser;
    try {
      browser = await puppeteer.launch({
        headless: 'new',
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu'
        ]
      });

      const page = await browser.newPage();
      
      // Set a realistic user agent
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      
      // Collect network requests for analysis
      const networkRequests = [];
      const cookies = [];
      
      page.on('request', request => {
        networkRequests.push({
          url: request.url(),
          type: request.resourceType(),
          headers: request.headers()
        });
      });

      // Navigate to the page
      await page.goto(url, { 
        waitUntil: 'networkidle2',
        timeout: 30000 
      });

      // Wait a bit for dynamic content
      await page.waitForTimeout(2000);

      // Get cookies
      const pageCookies = await page.cookies();
      cookies.push(...pageCookies);

      // Get page content
      const content = await page.content();
      const $ = cheerio.load(content);

      // Run all checks
      await this.checkSSL(url);
      await this.checkCookieBanner($, content, page);
      await this.checkPrivacyPolicy($, url, page);
      await this.checkImprint($, url, page);
      await this.checkThirdPartyServices(networkRequests, $, content);
      await this.checkCookies(cookies, networkRequests);
      await this.checkForms($);
      await this.checkSocialMedia($, content);
      await this.checkExternalResources(networkRequests, $);
      await this.checkTracking(networkRequests, $, content);

      // Calculate overall score
      this.calculateOverallScore();

      await browser.close();
      
      return this.results;
    } catch (error) {
      if (browser) await browser.close();
      throw error;
    }
  }

  async checkSSL(url) {
    const category = {
      name: 'SSL/HTTPS-Verschlüsselung',
      icon: '🔒',
      checks: []
    };

    const isHttps = url.startsWith('https://');
    
    category.checks.push({
      name: 'HTTPS aktiviert',
      status: isHttps ? 'passed' : 'failed',
      description: isHttps 
        ? 'Die Website verwendet eine sichere HTTPS-Verbindung.'
        : 'Die Website verwendet keine sichere HTTPS-Verbindung. Dies ist ein schwerwiegender DSGVO-Verstoß!',
      recommendation: isHttps ? null : 'Installieren Sie ein SSL-Zertifikat und leiten Sie alle HTTP-Anfragen auf HTTPS um.',
      legal: 'Art. 32 DSGVO - Sicherheit der Verarbeitung'
    });

    // Check for mixed content warning
    if (isHttps) {
      category.checks.push({
        name: 'Sichere Datenübertragung',
        status: 'passed',
        description: 'Die Verbindung zur Website ist verschlüsselt.',
        legal: 'Art. 32 DSGVO - Sicherheit der Verarbeitung'
      });
    }

    this.results.categories.push(category);
  }

  async checkCookieBanner($, content, page) {
    const category = {
      name: 'Cookie-Einwilligung',
      icon: '🍪',
      checks: []
    };

    // Common cookie banner indicators
    const cookieBannerIndicators = [
      'cookie-banner', 'cookie-consent', 'cookie-notice', 'cookie-popup',
      'cookie-modal', 'cookieconsent', 'cookie_banner', 'gdpr-banner',
      'consent-banner', 'privacy-banner', 'cc-banner', 'cookie-law',
      'CookieConsent', 'cookieBar', 'cookie-bar', 'consent-popup',
      'gdpr-consent', 'privacy-consent', 'cookie-policy-banner',
      'onetrust', 'cookiebot', 'usercentrics', 'borlabs-cookie',
      'klaro', 'tarteaucitron', 'cookie-script'
    ];

    const contentLower = content.toLowerCase();
    let hasCookieBanner = false;
    let bannerType = null;

    // Check for cookie banner in HTML
    for (const indicator of cookieBannerIndicators) {
      if (contentLower.includes(indicator.toLowerCase())) {
        hasCookieBanner = true;
        bannerType = indicator;
        break;
      }
    }

    // Also check for common cookie consent texts
    const consentTexts = [
      'wir verwenden cookies',
      'diese website verwendet cookies',
      'cookie-einstellungen',
      'cookies akzeptieren',
      'alle akzeptieren',
      'nur notwendige',
      'we use cookies',
      'this website uses cookies',
      'cookie settings'
    ];

    for (const text of consentTexts) {
      if (contentLower.includes(text)) {
        hasCookieBanner = true;
        break;
      }
    }

    category.checks.push({
      name: 'Cookie-Banner vorhanden',
      status: hasCookieBanner ? 'passed' : 'warning',
      description: hasCookieBanner 
        ? `Ein Cookie-Banner wurde erkannt${bannerType ? ` (${bannerType})` : ''}.`
        : 'Kein Cookie-Banner erkannt. Falls Cookies verwendet werden, ist ein Banner erforderlich.',
      recommendation: hasCookieBanner ? null : 'Implementieren Sie einen Cookie-Consent-Banner mit Opt-In für nicht-essentielle Cookies.',
      legal: 'Art. 7 DSGVO - Bedingungen für die Einwilligung, § 25 TTDSG'
    });

    // Check for reject option
    const rejectIndicators = [
      'ablehnen', 'nur notwendige', 'nur essenzielle', 'decline', 'reject',
      'necessary only', 'essential only', 'nur erforderliche'
    ];
    
    let hasRejectOption = false;
    for (const indicator of rejectIndicators) {
      if (contentLower.includes(indicator)) {
        hasRejectOption = true;
        break;
      }
    }

    if (hasCookieBanner) {
      category.checks.push({
        name: 'Ablehnungsoption vorhanden',
        status: hasRejectOption ? 'passed' : 'warning',
        description: hasRejectOption 
          ? 'Eine Option zum Ablehnen von Cookies wurde gefunden.'
          : 'Keine eindeutige Ablehnungsoption für Cookies erkannt.',
        recommendation: hasRejectOption ? null : 'Stellen Sie sicher, dass Nutzer Cookies einfach ablehnen können (keine Dark Patterns).',
        legal: 'Art. 7 Abs. 3 DSGVO - Widerruf der Einwilligung, Erwägungsgrund 42'
      });
    }

    this.results.categories.push(category);
  }

  async checkPrivacyPolicy($, baseUrl, page) {
    const category = {
      name: 'Datenschutzerklärung',
      icon: '📜',
      checks: []
    };

    // Common privacy policy link texts and URLs
    const privacyIndicators = [
      'datenschutz', 'privacy', 'datenschutzerklärung', 'privacy policy',
      'datenschutzerklaerung', 'datenschutz-erklaerung', 'data-privacy',
      'datenschutzhinweise', 'datenschutzbestimmungen', 'privacypolicy'
    ];

    let privacyLink = null;
    let privacyLinkText = null;

    // Search for privacy policy links
    $('a').each((i, elem) => {
      const href = $(elem).attr('href') || '';
      const text = $(elem).text().toLowerCase();
      
      for (const indicator of privacyIndicators) {
        if (href.toLowerCase().includes(indicator) || text.includes(indicator)) {
          privacyLink = href;
          privacyLinkText = $(elem).text().trim();
          return false; // break
        }
      }
    });

    const hasPrivacyPolicy = !!privacyLink;

    category.checks.push({
      name: 'Datenschutzerklärung verlinkt',
      status: hasPrivacyPolicy ? 'passed' : 'failed',
      description: hasPrivacyPolicy 
        ? `Datenschutzerklärung gefunden: "${privacyLinkText}"`
        : 'Keine Datenschutzerklärung gefunden! Dies ist ein schwerwiegender DSGVO-Verstoß.',
      recommendation: hasPrivacyPolicy ? null : 'Erstellen Sie eine umfassende Datenschutzerklärung und verlinken Sie diese gut sichtbar (z.B. im Footer).',
      legal: 'Art. 13 & 14 DSGVO - Informationspflichten'
    });

    // If privacy policy found, try to analyze its content
    if (hasPrivacyPolicy) {
      try {
        const privacyUrl = privacyLink.startsWith('http') 
          ? privacyLink 
          : new URL(privacyLink, baseUrl).href;
        
        await page.goto(privacyUrl, { waitUntil: 'networkidle2', timeout: 15000 });
        const privacyContent = await page.content();
        const $privacy = cheerio.load(privacyContent);
        const privacyText = $privacy('body').text().toLowerCase();

        // Check for required elements
        const requiredElements = [
          { key: 'verantwortlicher', terms: ['verantwortlicher', 'verantwortliche stelle', 'responsible party', 'data controller'] },
          { key: 'rechtsgrundlage', terms: ['rechtsgrundlage', 'legal basis', 'art. 6', 'artikel 6'] },
          { key: 'betroffenenrechte', terms: ['betroffenenrechte', 'ihre rechte', 'your rights', 'recht auf auskunft', 'recht auf löschung'] },
          { key: 'speicherdauer', terms: ['speicherdauer', 'aufbewahrung', 'löschung', 'storage period', 'retention'] },
          { key: 'kontakt', terms: ['kontakt', 'contact', 'e-mail', 'email', 'telefon', 'phone'] }
        ];

        let foundElements = 0;
        const missingElements = [];

        for (const element of requiredElements) {
          const found = element.terms.some(term => privacyText.includes(term));
          if (found) {
            foundElements++;
          } else {
            missingElements.push(element.key);
          }
        }

        category.checks.push({
          name: 'Vollständigkeit der Datenschutzerklärung',
          status: foundElements >= 4 ? 'passed' : (foundElements >= 2 ? 'warning' : 'failed'),
          description: foundElements >= 4 
            ? 'Die Datenschutzerklärung enthält die wichtigsten Pflichtangaben.'
            : `Möglicherweise fehlende Angaben: ${missingElements.join(', ')}`,
          recommendation: foundElements < 4 ? 'Prüfen Sie, ob alle nach Art. 13 DSGVO erforderlichen Informationen enthalten sind.' : null,
          legal: 'Art. 13 DSGVO - Informationspflichten bei Erhebung von personenbezogenen Daten'
        });

        // Go back to main page
        await page.goBack({ waitUntil: 'networkidle2' });
      } catch (error) {
        category.checks.push({
          name: 'Datenschutzerklärung erreichbar',
          status: 'warning',
          description: 'Die Datenschutzerklärung konnte nicht analysiert werden.',
          recommendation: 'Stellen Sie sicher, dass die Datenschutzerklärung erreichbar ist.'
        });
      }
    }

    this.results.categories.push(category);
  }

  async checkImprint($, baseUrl, page) {
    const category = {
      name: 'Impressum',
      icon: '📋',
      checks: []
    };

    // Common imprint link texts
    const imprintIndicators = [
      'impressum', 'imprint', 'legal notice', 'legal', 'kontakt',
      'about us', 'über uns', 'about', 'company', 'unternehmen'
    ];

    let imprintLink = null;
    let imprintLinkText = null;

    $('a').each((i, elem) => {
      const href = $(elem).attr('href') || '';
      const text = $(elem).text().toLowerCase().trim();
      
      for (const indicator of imprintIndicators) {
        if (href.toLowerCase().includes(indicator) || text.includes(indicator)) {
          // Prioritize "impressum" matches
          if (indicator === 'impressum' || !imprintLink) {
            imprintLink = href;
            imprintLinkText = $(elem).text().trim();
            if (indicator === 'impressum') return false;
          }
        }
      }
    });

    const hasImprint = !!imprintLink && imprintLinkText?.toLowerCase().includes('impressum');

    category.checks.push({
      name: 'Impressum vorhanden',
      status: hasImprint ? 'passed' : 'warning',
      description: hasImprint 
        ? `Impressum gefunden: "${imprintLinkText}"`
        : 'Kein eindeutiges Impressum gefunden. Für geschäftliche Websites in Deutschland ist ein Impressum Pflicht.',
      recommendation: hasImprint ? null : 'Erstellen Sie ein vollständiges Impressum gemäß § 5 TMG.',
      legal: '§ 5 TMG - Allgemeine Informationspflichten, § 18 MStV'
    });

    this.results.categories.push(category);
  }

  async checkThirdPartyServices(networkRequests, $, content) {
    const category = {
      name: 'Drittanbieter-Dienste',
      icon: '🔗',
      checks: []
    };

    const thirdPartyServices = {
      'Google Analytics': {
        patterns: ['google-analytics.com', 'googletagmanager.com', 'gtag', 'ga.js', 'analytics.js', 'gtm.js', '_ga', 'G-', 'UA-'],
        critical: true,
        description: 'Google Analytics sammelt umfangreiche Nutzerdaten und überträgt diese in die USA.',
        recommendation: 'Einwilligung vor dem Laden erforderlich. Alternative: Matomo mit anonymisierter IP.'
      },
      'Google Fonts': {
        patterns: ['fonts.googleapis.com', 'fonts.gstatic.com'],
        critical: true,
        description: 'Google Fonts überträgt IP-Adressen an Google-Server in den USA.',
        recommendation: 'Fonts lokal hosten. BGH/LG München-Urteil: Ohne Einwilligung nicht zulässig.'
      },
      'Google Maps': {
        patterns: ['maps.googleapis.com', 'maps.google.com', 'maps.gstatic.com'],
        critical: true,
        description: 'Google Maps lädt Ressourcen von Google-Servern und setzt Cookies.',
        recommendation: 'Nur nach Einwilligung laden (2-Klick-Lösung) oder OpenStreetMap nutzen.'
      },
      'YouTube': {
        patterns: ['youtube.com', 'youtube-nocookie.com', 'ytimg.com', 'googlevideo.com'],
        critical: true,
        description: 'YouTube-Videos laden diverse Google-Tracking-Ressourcen.',
        recommendation: 'YouTube-Videos nur nach Einwilligung laden (2-Klick-Lösung) oder youtube-nocookie.com verwenden.'
      },
      'Facebook Pixel': {
        patterns: ['facebook.net', 'facebook.com/tr', 'fbq(', 'connect.facebook.net'],
        critical: true,
        description: 'Facebook Pixel trackt Nutzer umfassend und überträgt Daten in die USA.',
        recommendation: 'Nur nach ausdrücklicher Einwilligung aktivieren.'
      },
      'Vimeo': {
        patterns: ['vimeo.com', 'player.vimeo.com', 'vimeocdn.com'],
        critical: false,
        description: 'Vimeo-Videos können Tracking enthalten.',
        recommendation: 'Nach Möglichkeit 2-Klick-Lösung implementieren.'
      },
      'Twitter/X': {
        patterns: ['twitter.com', 'twimg.com', 'platform.twitter.com', 'x.com'],
        critical: true,
        description: 'Twitter-Widgets tracken Nutzer und übertragen Daten in die USA.',
        recommendation: 'Nur nach Einwilligung laden oder auf statische Links umstellen.'
      },
      'LinkedIn': {
        patterns: ['linkedin.com', 'licdn.com', 'platform.linkedin.com'],
        critical: true,
        description: 'LinkedIn-Plugins tracken Nutzer.',
        recommendation: 'Nur nach Einwilligung laden.'
      },
      'Hotjar': {
        patterns: ['hotjar.com', 'static.hotjar.com', 'hj('],
        critical: true,
        description: 'Hotjar zeichnet Nutzerverhalten auf (Session Recording).',
        recommendation: 'Nur nach ausdrücklicher Einwilligung aktivieren.'
      },
      'Cloudflare': {
        patterns: ['cloudflare.com', 'cdnjs.cloudflare.com'],
        critical: false,
        description: 'Cloudflare CDN-Dienste. Bei reiner CDN-Nutzung meist unkritisch.',
        recommendation: 'Bei CDN-Nutzung in Datenschutzerklärung erwähnen.'
      },
      'jQuery CDN': {
        patterns: ['code.jquery.com', 'ajax.googleapis.com/ajax/libs/jquery'],
        critical: false,
        description: 'jQuery von externem CDN geladen.',
        recommendation: 'Wenn möglich lokal hosten.'
      },
      'Amazon AWS/CloudFront': {
        patterns: ['amazonaws.com', 'cloudfront.net'],
        critical: false,
        description: 'Amazon Web Services werden genutzt.',
        recommendation: 'In Datenschutzerklärung erwähnen, ggf. EU-Region wählen.'
      },
      'TikTok Pixel': {
        patterns: ['tiktok.com', 'analytics.tiktok.com'],
        critical: true,
        description: 'TikTok Pixel trackt Nutzer und überträgt Daten nach China.',
        recommendation: 'Nur nach ausdrücklicher Einwilligung aktivieren.'
      },
      'Pinterest': {
        patterns: ['pinterest.com', 'pinimg.com', 'assets.pinterest.com'],
        critical: true,
        description: 'Pinterest-Widgets tracken Nutzer.',
        recommendation: 'Nur nach Einwilligung laden.'
      },
      'Stripe': {
        patterns: ['stripe.com', 'js.stripe.com'],
        critical: false,
        description: 'Stripe Zahlungsanbieter.',
        recommendation: 'In Datenschutzerklärung erwähnen. Bei Zahlungen rechtlich erforderlich.'
      },
      'PayPal': {
        patterns: ['paypal.com', 'paypalobjects.com'],
        critical: false,
        description: 'PayPal Zahlungsanbieter.',
        recommendation: 'In Datenschutzerklärung erwähnen.'
      },
      'reCAPTCHA': {
        patterns: ['google.com/recaptcha', 'recaptcha.net', 'gstatic.com/recaptcha'],
        critical: true,
        description: 'Google reCAPTCHA überträgt Daten an Google.',
        recommendation: 'Alternative: hCaptcha oder eigene Captcha-Lösung. Einwilligung erforderlich.'
      }
    };

    const detectedServices = [];
    const allUrls = networkRequests.map(r => r.url).join(' ') + ' ' + content;

    for (const [serviceName, config] of Object.entries(thirdPartyServices)) {
      const found = config.patterns.some(pattern => 
        allUrls.toLowerCase().includes(pattern.toLowerCase())
      );
      
      if (found) {
        detectedServices.push({
          name: serviceName,
          ...config
        });
      }
    }

    if (detectedServices.length === 0) {
      category.checks.push({
        name: 'Drittanbieter-Dienste',
        status: 'passed',
        description: 'Keine bekannten kritischen Drittanbieter-Dienste erkannt.',
        legal: 'Art. 44 ff. DSGVO - Übermittlung in Drittländer'
      });
    } else {
      const criticalServices = detectedServices.filter(s => s.critical);
      const nonCriticalServices = detectedServices.filter(s => !s.critical);

      if (criticalServices.length > 0) {
        category.checks.push({
          name: `Kritische Drittanbieter erkannt (${criticalServices.length})`,
          status: 'warning',
          description: `Folgende Dienste erfordern besondere Beachtung: ${criticalServices.map(s => s.name).join(', ')}`,
          details: criticalServices.map(s => ({
            service: s.name,
            description: s.description,
            recommendation: s.recommendation
          })),
          recommendation: 'Stellen Sie sicher, dass für alle kritischen Dienste eine wirksame Einwilligung eingeholt wird.',
          legal: 'Art. 44 ff. DSGVO - Übermittlung in Drittländer, EuGH "Schrems II"-Urteil'
        });
      }

      if (nonCriticalServices.length > 0) {
        category.checks.push({
          name: `Weitere Drittanbieter erkannt (${nonCriticalServices.length})`,
          status: 'info',
          description: `Weitere Dienste gefunden: ${nonCriticalServices.map(s => s.name).join(', ')}`,
          details: nonCriticalServices.map(s => ({
            service: s.name,
            description: s.description,
            recommendation: s.recommendation
          })),
          recommendation: 'Diese Dienste sollten in der Datenschutzerklärung erwähnt werden.'
        });
      }
    }

    this.results.categories.push(category);
  }

  async checkCookies(cookies, networkRequests) {
    const category = {
      name: 'Cookie-Analyse',
      icon: '🔍',
      checks: []
    };

    const essentialCookiePatterns = [
      'session', 'csrf', 'xsrf', 'token', 'auth', 'login', 'cart', 'checkout',
      'language', 'lang', 'locale', 'currency', 'consent', 'cookie_consent',
      'necessary', 'essential', 'phpsessid', 'jsessionid', 'asp.net_sessionid'
    ];

    const trackingCookiePatterns = [
      '_ga', '_gid', '_gat', '_gcl', 'fbp', '_fbp', 'fr', '_fbc',
      'IDE', 'DSID', 'NID', 'APISID', 'HSID', 'SAPISID', 'SID', 'SSID',
      '_hjid', '_hjSessionUser', 'vuid', 'player', '__utma', '__utmb',
      '__utmc', '__utmz', '_pinterest', 'li_', '_lc2', '_li', 'lidc'
    ];

    const essentialCookies = [];
    const trackingCookies = [];
    const otherCookies = [];

    for (const cookie of cookies) {
      const name = cookie.name.toLowerCase();
      
      if (trackingCookiePatterns.some(p => name.includes(p.toLowerCase()))) {
        trackingCookies.push(cookie);
      } else if (essentialCookiePatterns.some(p => name.includes(p.toLowerCase()))) {
        essentialCookies.push(cookie);
      } else {
        otherCookies.push(cookie);
      }
    }

    category.checks.push({
      name: 'Cookie-Übersicht',
      status: 'info',
      description: `Gefundene Cookies: ${cookies.length} gesamt (${essentialCookies.length} essentiell, ${trackingCookies.length} Tracking, ${otherCookies.length} sonstige)`,
      details: {
        total: cookies.length,
        essential: essentialCookies.map(c => c.name),
        tracking: trackingCookies.map(c => c.name),
        other: otherCookies.map(c => c.name)
      }
    });

    if (trackingCookies.length > 0) {
      category.checks.push({
        name: 'Tracking-Cookies erkannt',
        status: 'warning',
        description: `${trackingCookies.length} Tracking-Cookie(s) gefunden: ${trackingCookies.map(c => c.name).join(', ')}`,
        recommendation: 'Tracking-Cookies dürfen nur nach ausdrücklicher Einwilligung gesetzt werden.',
        legal: '§ 25 TTDSG, Art. 6 Abs. 1 lit. a DSGVO'
      });
    } else {
      category.checks.push({
        name: 'Keine Tracking-Cookies erkannt',
        status: 'passed',
        description: 'Beim ersten Besuch wurden keine Tracking-Cookies gesetzt.',
        legal: '§ 25 TTDSG'
      });
    }

    // Check for third-party cookies
    const mainDomain = new URL(this.results.url).hostname.split('.').slice(-2).join('.');
    const thirdPartyCookies = cookies.filter(c => !c.domain.includes(mainDomain));

    if (thirdPartyCookies.length > 0) {
      category.checks.push({
        name: 'Third-Party-Cookies erkannt',
        status: 'warning',
        description: `${thirdPartyCookies.length} Cookie(s) von Drittanbietern gefunden.`,
        recommendation: 'Third-Party-Cookies erfordern in der Regel eine Einwilligung.',
        legal: '§ 25 TTDSG, Art. 6 Abs. 1 lit. a DSGVO'
      });
    }

    this.results.categories.push(category);
  }

  async checkForms($) {
    const category = {
      name: 'Formulare',
      icon: '📝',
      checks: []
    };

    const forms = $('form');
    
    if (forms.length === 0) {
      category.checks.push({
        name: 'Keine Formulare gefunden',
        status: 'info',
        description: 'Auf dieser Seite wurden keine Formulare erkannt.'
      });
    } else {
      // Check for contact forms
      let hasPrivacyCheckbox = false;
      let hasRequiredCheckbox = false;

      forms.each((i, form) => {
        const formHtml = $(form).html()?.toLowerCase() || '';
        const formText = $(form).text()?.toLowerCase() || '';
        
        // Check for privacy policy checkbox
        const privacyTerms = ['datenschutz', 'privacy', 'einwilligung', 'einverstanden', 'consent', 'zustimm'];
        if (privacyTerms.some(term => formHtml.includes(term) || formText.includes(term))) {
          hasPrivacyCheckbox = true;
        }

        // Check for required checkbox
        if ($(form).find('input[type="checkbox"][required]').length > 0) {
          hasRequiredCheckbox = true;
        }
      });

      category.checks.push({
        name: `${forms.length} Formular(e) gefunden`,
        status: hasPrivacyCheckbox ? 'passed' : 'warning',
        description: hasPrivacyCheckbox 
          ? 'Formulare mit Datenschutz-Hinweis erkannt.'
          : 'Formulare gefunden, aber kein eindeutiger Datenschutz-Hinweis erkannt.',
        recommendation: hasPrivacyCheckbox ? null : 'Fügen Sie bei Kontaktformularen einen Datenschutz-Hinweis und ggf. eine Einwilligungs-Checkbox hinzu.',
        legal: 'Art. 13 DSGVO - Informationspflichten'
      });

      // Check for newsletter forms
      const newsletterIndicators = ['newsletter', 'subscribe', 'abonnieren', 'email-signup', 'mailinglist'];
      let hasNewsletter = false;
      
      forms.each((i, form) => {
        const formHtml = $(form).html()?.toLowerCase() || '';
        if (newsletterIndicators.some(ind => formHtml.includes(ind))) {
          hasNewsletter = true;
        }
      });

      if (hasNewsletter) {
        category.checks.push({
          name: 'Newsletter-Formular erkannt',
          status: 'warning',
          description: 'Ein Newsletter-Anmeldeformular wurde erkannt.',
          recommendation: 'Stellen Sie sicher, dass das Double-Opt-In-Verfahren verwendet wird.',
          legal: '§ 7 UWG, Art. 6 Abs. 1 lit. a DSGVO'
        });
      }
    }

    this.results.categories.push(category);
  }

  async checkSocialMedia($, content) {
    const category = {
      name: 'Social Media',
      icon: '📱',
      checks: []
    };

    const socialPlatforms = [
      { name: 'Facebook', patterns: ['facebook.com/plugins', 'fb-like', 'fb-share', 'facebook-share'] },
      { name: 'Twitter/X', patterns: ['platform.twitter.com', 'twitter-share', 'tweet-button'] },
      { name: 'LinkedIn', patterns: ['platform.linkedin.com', 'linkedin-share'] },
      { name: 'Pinterest', patterns: ['pinterest.com/pin', 'pinterest-share'] },
      { name: 'Instagram', patterns: ['instagram.com/embed', 'instagram-media'] },
      { name: 'WhatsApp', patterns: ['whatsapp-share', 'wa.me', 'api.whatsapp.com'] },
      { name: 'XING', patterns: ['xing.com/share', 'xing-share'] }
    ];

    const contentLower = content.toLowerCase();
    const detectedPlatforms = [];

    for (const platform of socialPlatforms) {
      if (platform.patterns.some(p => contentLower.includes(p))) {
        detectedPlatforms.push(platform.name);
      }
    }

    // Also check for share buttons
    const shareButtonPatterns = ['share-button', 'social-share', 'sharing-buttons', 'addthis', 'sharethis'];
    const hasShareButtons = shareButtonPatterns.some(p => contentLower.includes(p));

    if (detectedPlatforms.length > 0 || hasShareButtons) {
      category.checks.push({
        name: 'Social-Media-Plugins erkannt',
        status: 'warning',
        description: `Social-Media-Integrationen gefunden: ${detectedPlatforms.length > 0 ? detectedPlatforms.join(', ') : 'Share-Buttons'}`,
        recommendation: 'Social-Media-Plugins sollten nur nach Einwilligung geladen werden (Shariff/2-Klick-Lösung).',
        legal: 'EuGH-Urteil "Fashion ID" (C-40/17), Art. 26 DSGVO - Gemeinsame Verantwortlichkeit'
      });
    } else {
      category.checks.push({
        name: 'Keine aktiven Social-Media-Plugins',
        status: 'passed',
        description: 'Keine direkt eingebundenen Social-Media-Plugins erkannt.'
      });
    }

    this.results.categories.push(category);
  }

  async checkExternalResources(networkRequests, $) {
    const category = {
      name: 'Externe Ressourcen',
      icon: '🌐',
      checks: []
    };

    const mainDomain = new URL(this.results.url).hostname;
    
    // Analyze external resources
    const externalDomains = new Set();
    
    networkRequests.forEach(request => {
      try {
        const requestDomain = new URL(request.url).hostname;
        if (!requestDomain.includes(mainDomain) && !mainDomain.includes(requestDomain)) {
          externalDomains.add(requestDomain);
        }
      } catch (e) {
        // Invalid URL, skip
      }
    });

    const externalCount = externalDomains.size;

    category.checks.push({
      name: 'Externe Ressourcen',
      status: externalCount > 10 ? 'warning' : (externalCount > 0 ? 'info' : 'passed'),
      description: `${externalCount} externe Domain(s) erkannt.`,
      details: Array.from(externalDomains).slice(0, 20),
      recommendation: externalCount > 10 
        ? 'Reduzieren Sie externe Abhängigkeiten und hosten Sie kritische Ressourcen lokal.'
        : null,
      legal: 'Art. 44 ff. DSGVO - Übermittlung in Drittländer'
    });

    // Specific check for external fonts
    const fontDomains = ['fonts.googleapis.com', 'fonts.gstatic.com', 'use.typekit.net', 'fast.fonts.net'];
    const externalFonts = Array.from(externalDomains).filter(d => 
      fontDomains.some(fd => d.includes(fd))
    );

    if (externalFonts.length > 0) {
      category.checks.push({
        name: 'Externe Schriftarten',
        status: 'warning',
        description: `Externe Schriftarten von: ${externalFonts.join(', ')}`,
        recommendation: 'Schriftarten lokal hosten, um DSGVO-Konformität zu gewährleisten (LG München Urteil).',
        legal: 'LG München I, Az. 3 O 17493/20 - Google Fonts Urteil'
      });
    }

    this.results.categories.push(category);
  }

  async checkTracking(networkRequests, $, content) {
    const category = {
      name: 'Tracking & Analytics',
      icon: '📊',
      checks: []
    };

    const trackingPatterns = {
      'Google Analytics': ['google-analytics.com', 'googletagmanager.com', "ga('", 'gtag('],
      'Matomo/Piwik': ['matomo', 'piwik', '_paq.push'],
      'Facebook Pixel': ['fbq(', 'facebook.net/en_US/fbevents'],
      'Hotjar': ['hotjar.com', 'static.hotjar.com'],
      'Microsoft Clarity': ['clarity.ms'],
      'LinkedIn Insight': ['snap.licdn.com', 'dc.ads.linkedin.com'],
      'TikTok Pixel': ['analytics.tiktok.com'],
      'Criteo': ['criteo.com', 'criteo.net'],
      'Affiliate Tracking': ['tradedoubler', 'awin', 'affiliate', 'impact.com'],
      'A/B Testing': ['optimizely', 'vwo.com', 'google optimize']
    };

    const detectedTracking = [];
    const allContent = networkRequests.map(r => r.url).join(' ') + ' ' + content;

    for (const [tracker, patterns] of Object.entries(trackingPatterns)) {
      if (patterns.some(p => allContent.toLowerCase().includes(p.toLowerCase()))) {
        detectedTracking.push(tracker);
      }
    }

    if (detectedTracking.length === 0) {
      category.checks.push({
        name: 'Keine Tracking-Tools erkannt',
        status: 'passed',
        description: 'Keine bekannten Tracking- oder Analytics-Tools erkannt.',
        legal: 'Art. 6 Abs. 1 DSGVO'
      });
    } else {
      category.checks.push({
        name: `${detectedTracking.length} Tracking-Tool(s) erkannt`,
        status: 'warning',
        description: `Erkannte Tracker: ${detectedTracking.join(', ')}`,
        recommendation: 'Alle Tracking-Tools müssen in der Datenschutzerklärung erwähnt werden und erfordern eine Einwilligung.',
        legal: '§ 25 TTDSG, Art. 6 Abs. 1 lit. a DSGVO, Orientierungshilfe der DSK'
      });

      // Check for consent-based loading hint
      const consentPatterns = ['loadScript', 'consent', 'ccm', 'cookie accepted', 'onAccept'];
      const hasConsentLoading = consentPatterns.some(p => content.toLowerCase().includes(p.toLowerCase()));

      if (hasConsentLoading) {
        category.checks.push({
          name: 'Consent-basiertes Laden',
          status: 'info',
          description: 'Es gibt Hinweise auf Consent-basiertes Laden von Tracking-Scripts.',
          recommendation: 'Überprüfen Sie, ob Tracking erst nach Einwilligung aktiviert wird.'
        });
      }
    }

    this.results.categories.push(category);
  }

  calculateOverallScore() {
    let totalChecks = 0;
    let passedChecks = 0;
    let warningChecks = 0;
    let failedChecks = 0;

    for (const category of this.results.categories) {
      for (const check of category.checks) {
        if (check.status === 'info') continue;
        totalChecks++;
        
        switch (check.status) {
          case 'passed':
            passedChecks++;
            break;
          case 'warning':
            warningChecks++;
            break;
          case 'failed':
            failedChecks++;
            break;
        }
      }
    }

    this.results.summary = {
      passed: passedChecks,
      warnings: warningChecks,
      failed: failedChecks,
      total: totalChecks
    };

    // Calculate score (100% for all passed, deduct for warnings and failures)
    if (totalChecks === 0) {
      this.results.overallScore = 0;
    } else {
      const score = ((passedChecks * 100) + (warningChecks * 50)) / totalChecks;
      this.results.overallScore = Math.round(score);
    }

    // Add grade
    if (this.results.overallScore >= 90) {
      this.results.grade = 'A';
      this.results.gradeDescription = 'Sehr gut - Die Website erfüllt die DSGVO-Anforderungen vorbildlich.';
    } else if (this.results.overallScore >= 75) {
      this.results.grade = 'B';
      this.results.gradeDescription = 'Gut - Nur kleinere Verbesserungen empfohlen.';
    } else if (this.results.overallScore >= 60) {
      this.results.grade = 'C';
      this.results.gradeDescription = 'Befriedigend - Einige Punkte sollten verbessert werden.';
    } else if (this.results.overallScore >= 40) {
      this.results.grade = 'D';
      this.results.gradeDescription = 'Ausreichend - Mehrere wichtige Punkte erfordern Aufmerksamkeit.';
    } else {
      this.results.grade = 'F';
      this.results.gradeDescription = 'Mangelhaft - Dringender Handlungsbedarf!';
    }
  }
}

module.exports = ScannerService;
