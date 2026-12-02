# News Intelligence browser preview

## Dependency-free visual preview

From the repository root (`qt_volume_impl`):

```bash
python -m http.server 8765
```

Open:

```text
http://127.0.0.1:8765/docs/preview/news-intelligence-browser-preview.html
```

The page loads the exact module stylesheet from `apps/web/components/terminal/NewsIntelligencePage.css` and includes local UI-only demo interactions. It is a static browser preview harness, not a substitute for the React/Next.js application.

## Start the full application

After network access to npm is available:

```bash
cd apps/web
npm ci
npm run dev
```

The app's `dev` script generates the OpenAPI TypeScript contract before starting Next.js.
