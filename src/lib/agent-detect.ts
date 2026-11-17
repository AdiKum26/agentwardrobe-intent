// Any automated client (used to flag sessions as agent traffic).
export const AGENT_UA = /(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-User|Claude-Web|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Bytespider|CCBot|cohere-ai|Applebot-Extended|meta-externalagent|HeadlessChrome|Playwright|Puppeteer|python-requests|python-httpx|curl|wget|axios|node-fetch|undici)/i;
// Text-only agents that cannot click a page; these get Markdown automatically.
// Browser-driving agents (headless Chrome) keep the normal site so they can click.
export const TEXT_AGENT_UA = /(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-User|Claude-Web|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|CCBot|cohere-ai|meta-externalagent|python-requests|python-httpx|curl|wget|axios|node-fetch|undici)/i;
export function isAgentUserAgent(ua: string | null | undefined) { return !!ua && AGENT_UA.test(ua); }
export function isTextAgent(ua: string | null | undefined) { return !!ua && TEXT_AGENT_UA.test(ua); }
