import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Transform .tsx with React's automatic JSX runtime (no separate plugin needed). DOM-dependent
  // tests opt into happy-dom per-file via `// @vitest-environment happy-dom`; the default stays node.
  esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environment: 'node',
  },
});
