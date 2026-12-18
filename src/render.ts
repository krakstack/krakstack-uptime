import { Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { StatusPage, StatusPageProps } from "./routes/status-page.ts";

const template = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="/status.css">
</head>
<body>
  <div id="app"><!--app-html--></div>
  <script type="module" src="/status.js"></script>
</body>
</html>`;

export const renderStatus = (props: typeof StatusPageProps.Type) =>
  HtmlServer.renderToHtml(StatusPage, props, { includeProps: true }).pipe(
    Effect.map((page) => HtmlServer.document(template, page)),
  );
