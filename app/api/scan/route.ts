import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer';
import { URL } from 'url';

export async function POST(req: Request) {
  let browser;
  try {
    const body = await req.json();
    const { url } = body;

    if (!url) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    // Launch browser
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    
    // Set viewport to desktop
    await page.setViewport({ width: 1280, height: 800 });

    // Track requests
    const requests: string[] = [];
    const externalDomains: Set<string> = new Set();
    const googleFonts: string[] = [];
    const trackers: string[] = [];
    
    await page.setRequestInterception(true);
    
    page.on('request', (request) => {
      const reqUrl = request.url();
      requests.push(reqUrl);
      
      try {
        const hostname = new URL(reqUrl).hostname;
        const mainDomain = new URL(url).hostname;
        
        if (hostname !== mainDomain && !hostname.endsWith('.' + mainDomain)) {
          externalDomains.add(hostname);
        }

        if (hostname.includes('fonts.googleapis.com') || hostname.includes('fonts.gstatic.com')) {
          googleFonts.push(reqUrl);
        }

        if (
          hostname.includes('google-analytics.com') || 
          hostname.includes('googletagmanager.com') ||
          hostname.includes('facebook.net') ||
          hostname.includes('connect.facebook.net')
        ) {
          trackers.push(hostname);
        }
      } catch (e) {
        // Ignore invalid URLs
      }

      request.continue();
    });

    // Navigate
    const response = await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    
    // Check SSL
    const ssl = url.startsWith('https');
    
    // Get Cookies
    const cookies = await page.cookies();
    
    // Check for Impressum / Datenschutz links
    const content = await page.content();
    const hasImpressum = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'));
        return links.some(a => a.textContent?.toLowerCase().includes('impressum') || a.href.toLowerCase().includes('impressum'));
    });
    
    const hasPrivacy = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'));
        return links.some(a => 
            a.textContent?.toLowerCase().includes('datenschutz') || 
            a.textContent?.toLowerCase().includes('privacy') || 
            a.href.toLowerCase().includes('datenschutz')
        );
    });

    // Check for Cookie Banner (heuristic)
    const hasCookieBanner = await page.evaluate(() => {
        const potentialBanners = Array.from(document.querySelectorAll('div, section, aside, footer, header'));
        return potentialBanners.some(el => {
            const text = el.textContent?.toLowerCase() || '';
            const style = window.getComputedStyle(el);
            const isVisible = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
            const isFixedOrSticky = style.position === 'fixed' || style.position === 'sticky';
            const hasCookieKeywords = text.includes('cookie') || text.includes('einwilligung') || text.includes('consent');
            
            // Check z-index to ensure it's on top
            const zIndex = parseInt(style.zIndex);
            const isTopLayer = !isNaN(zIndex) && zIndex > 10;

            return isVisible && isFixedOrSticky && hasCookieKeywords;
        });
    });

    const result = {
      url,
      ssl,
      googleFonts: googleFonts.length > 0,
      googleFontsList: googleFonts,
      cookies: cookies.map(c => c.name),
      trackers: Array.from(new Set(trackers)),
      externalDomains: Array.from(externalDomains),
      impressum: hasImpressum,
      privacy: hasPrivacy,
      cookieBanner: hasCookieBanner,
      timestamp: new Date().toISOString(),
    };

    await browser.close();
    return NextResponse.json(result);

  } catch (error: any) {
    if (browser) await browser.close();
    console.error('Scan Error:', error);
    return NextResponse.json({ error: 'Scan failed: ' + error.message }, { status: 500 });
  }
}
