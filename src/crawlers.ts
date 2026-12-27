/**
 * AI crawlers are refused before anything is rendered. Every page here is
 * rendered on request, and the cast and recommendation links lead to a
 * practically endless number of them, so one crawler can spend the Worker's
 * whole daily allowance. `public/robots.txt` asks them not to come; this is for
 * the ones that come anyway.
 *
 * They are told by name (`isRefusedCrawler`), and the ones that pass for a
 * browser by what no browser does (`isDisguisedCrawler`).
 */

/**
 * What a crawler calls itself. Most carry `bot`, `crawl` or `spider` in their
 * name, which also covers AI crawlers that don't exist yet. `CUBOT` is a phone
 * brand that shows up in its browsers' `User-Agent`.
 */
const CRAWLER = /(?<!cu)bot|crawl|spider|scrapy|scraper/i;

/** AI crawlers and assistants whose name doesn't say that they are one. */
const AI_AGENT = new RegExp(
  [
    'anthropic-ai',
    'claude-(?:user|web)',
    'chatgpt-user',
    'perplexity-user',
    'mistralai-user',
    'duckassist',
    'cohere-ai',
    'gemini-deep-research',
    'google-(?:agent|cloudvertex|notebooklm)',
    'googleagent',
    'googleother',
    'meta-external(?:agent|fetcher)',
    'meta-webindexer',
    'amzn-user',
    'bytedance',
    'omgili',
    'webzio',
    'img2dataset',
    'laion',
    'yandexadditional',
  ].join('|'),
  'i',
);

/** Crawlers that bring visitors from search results. */
const SEARCH_ENGINE = /googlebot|bingbot|duckduckbot|applebot|qwantbot|yandexbot/i;

/** Fetchers that make one request when someone shares a link, to draw its card. */
const LINK_PREVIEW =
  /facebookexternalhit|twitterbot|slackbot|linkedinbot|discordbot|telegrambot|whatsapp|skypeuripreview|mastodon|bluesky|iframely|embedly/i;

/**
 * Whether a `User-Agent` belongs to a crawler that isn't served: an AI crawler,
 * or any other that is neither a search engine nor a link preview.
 */
export function isRefusedCrawler(userAgent: string | null): boolean {
  if (!userAgent) {
    return false;
  }

  if (AI_AGENT.test(userAgent)) {
    return true;
  }

  const isWelcome = SEARCH_ENGINE.test(userAgent) || LINK_PREVIEW.test(userAgent);

  return CRAWLER.test(userAgent) && !isWelcome;
}

/** The answer a refused crawler gets instead of a page. */
export function crawlerRefused(): Response {
  return new Response('AI crawlers are not served here. See /robots.txt.\n', {
    status: 403,
    headers: {
      'content-type': 'text/plain;charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

/**
 * Set by a script in `index.html`, so whoever has it ran a page of this app. It
 * says nothing else, and ends with the browser's session.
 */
const RAN_A_PAGE = /(?:^|;\s*)ran-a-page=1(?:;|$)/;

/**
 * Whether a page load comes from a crawler that sends a browser's headers. It
 * follows the links in the HTML, so it says it comes from a page of this app,
 * and yet it never ran one: a browser that was on that page has its cookie. A
 * first visit, a shared link and a search result have no page of this app as
 * their `Referer`, and are not in question.
 *
 * A visitor who refuses cookies looks the same, so the answer has to work for
 * them too: the page before anything is rendered into it. It has no links to
 * follow, and in a browser the app starts from it and renders the page there.
 */
export function isDisguisedCrawler(request: Request): boolean {
  const referer = request.headers.get('referer');

  if (!referer || URL.parse(referer)?.host !== new URL(request.url).host) {
    return false;
  }

  return !RAN_A_PAGE.test(request.headers.get('cookie') ?? '');
}
