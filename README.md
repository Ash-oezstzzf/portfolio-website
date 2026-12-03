# Software Portfolio Website

Responsive, static portfolio page for an Angular and Java developer. It presents five live apps (Abfahrt, Stromblick, Pinwall, PeopleDesk and Taskflow) and links to their GitHub repositories.

Interactive parts, all in plain JavaScript (`script.js`) as progressive enhancement: a light/dark theme toggle, a stack explorer (accessible tabs with real code from the projects), project filters, count-up numbers and reveal-on-scroll (both off with reduced motion), and a live Swiss departure board that asks transport.opendata.ch for data only after the visitor clicks.

## Preview

Open `index.html` directly in a browser or serve this folder with any static web server. The page has no build step, uses no cookies and does not collect form data.

## Publishing

The site is published with GitHub Pages from the `main` branch root. The contact button links to the GitHub profile; swap it for an email address or Fiverr profile if preferred. Keep demo records synthetic.

The page uses the visitor's system fonts and loads nothing from other servers: no web fonts, analytics, tracking scripts or form submissions. (Embedding Google Fonts from Google's servers has been ruled a GDPR violation in Germany, so they were removed.)
