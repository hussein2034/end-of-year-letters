import type {NextConfig} from 'next';
// Cloudflare Pages serves a static export (+ Pages Functions in functions/).
// Workers/OpenNext build leaves PAGES_EXPORT unset and keeps full SSR/API.
const pages = process.env.PAGES_EXPORT === '1';
const config:NextConfig = pages ? {output:'export',images:{unoptimized:true},trailingSlash:true} : {};
export default config;
