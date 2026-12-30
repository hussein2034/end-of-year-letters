import type { NextConfig } from 'next';

const config: NextConfig = {
  // @letters/ui ships TSX source from the workspace; let Next compile it.
  transpilePackages: ['@letters/ui'],
};

export default config;
