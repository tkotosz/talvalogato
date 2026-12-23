// esbuild bundles imported stylesheets into the app's CSS file.
declare module '*.css';

// Replaced at build time by scripts/build.mjs: a release tag, or the branch and commit.
declare const TALVALOGATO_VERSION: string;

// Whether the app was built for its own server, which reads the dishes' details, or as static files.
declare const TALVALOGATO_DETAILS: boolean;
