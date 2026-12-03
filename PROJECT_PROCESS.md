# Website process log

## Goal

Create a responsive portfolio page that explains the service focus and presents the three software projects as realistic demonstrations.

## Work completed

1. Created a static, mobile-responsive page with a clear headline, service areas, three project cards, delivery process, and contact section.
2. Added inline CSS illustrations for the API, task dashboard, and code migration. The page has no build dependencies or analytics.
3. Added repository link placeholders because GitHub sign-in is required before the repositories can be created and linked.
4. Added a reserved `.test` email placeholder and noted that a preferred public contact address or Fiverr profile must replace it before publishing.

## Build and verification

- Static site: no build step; open `index.html` in a browser or use a static file server.
- Static integrity check passed: exactly three project cards are present and all in-page navigation anchors resolve.
- Project API and app tests are documented in the three project process logs.

## GitHub status

The website is in its own local folder. GitHub repository creation and linking are waiting for sign-in in the saved GitHub browser tab. No code has been uploaded yet.
# Two-project portfolio update — 2026-11-30

- Updated the selected work section to feature Employee Management and Taskflow, with their PostgreSQL, UUID, authentication, authorization, and validation features.
- Replaced placeholder repository links with the two public GitHub repositories and made their external-link behavior safe with `noopener noreferrer`.
- Removed the COBOL migration card while that project is deferred, updated the technology summary, and changed the work grid to two responsive columns.
- The page remains static, collects no form submissions, and includes no analytics. No personal details or secrets were added.

# Portfolio presentation update — 2026-12-03

- Repositioned the page for frontend and full-stack roles in Germany and Switzerland, with freelance work as a second option.
- Project cards now show real screenshots of PeopleDesk and Taskflow (`images/*.webp`, 960x600) and describe what each demonstrates; the cobol2java converter is back as a full-width card with real converter output.
- Replaced Google Fonts with system font stacks, so the page makes no third-party requests.
- Checked at 1440px and 390px widths.

# Portfolio update - 2026-12-03 (later)

- Removed the cobol2java card, its card-only styles and its mentions in the page title, description and README. The page now presents PeopleDesk and Taskflow.
- Checked at 1440px and 390px widths: two cards, no horizontal overflow.
- Removed COBOL from the technology summary (eyebrow, hero text, footer, page description) so the profile leads with Angular, TypeScript, Java and Spring Boot.
