# BigQuery Release Pulse — Project Architecture & Flow

This document provides a detailed breakdown of the **BigQuery Release Pulse** web application's architecture, including its components, data structures, and the request-response lifecycle.

---

## 1. System Architecture Overview

```
+-------------------------------------------------------------+
|                     BROWSER CLIENT                          |
|  (HTML5 Dashboard + CSS Glassmorphism + Vanilla JS App)     |
|                                                             |
|   +------------------+         +-------------------------+  |
|   |   Search Bar &   |         |     Tweet Composer      |  |
|   | Category Filters |<------->|  & Progress Indicator   |  |
|   +------------------+         +-------------------------+  |
|            ^                                ^               |
|            |                                |               |
|            v                                v               |
|   +------------------------------------------------------+  |
|   |         State & UI Action Handler (app.js)           |  |
|   +------------------------------------------------------+  |
+------------------------------------+------------------------+
                                     |
                         GET /api/release-notes
                                     |
                                     v
+------------------------------------+------------------------+
|                     FLASK BACKEND SERVER                    |
|                                                             |
|                 +-----------------------+                   |
|                 |    Flask Controller   |                   |
|                 |       (app.py)        |                   |
|                 +-----------+-----------+                   |
|                             |                               |
|                     Check / Read / Write                    |
|                             v                               |
|                 +-----------+-----------+                   |
|                 |    In-Memory Cache    |                   |
|                 |    (10-Minute TTL)    |                   |
|                 +-----------------------+                   |
+----------------------------+--------------------------------+
                             |
                     HTTP GET (Cache Miss)
                             |
                             v
+----------------------------+--------------------------------+
|                   EXTERNAL DATA SOURCE                      |
|                                                             |
|                Google Cloud Release Feed                    |
|             (BigQuery XML Atom Feed Document)               |
+-------------------------------------------------------------+
```

---

## 2. Main Features

* **Real-time Feed Retrieval**: Fetches official Google Cloud BigQuery release notes dynamically.
* **Server-side Performance Optimization (Caching)**: Uses a 10-minute cache mechanism to minimize API calls and avoid Google Cloud rate limits.
* **Smart Content Deconstruction**: Takes large daily release logs (which can bundle multiple unrelated features or bug fixes) and splits them into discrete, granular update cards.
* **Filter & Search Engine**: Allows users to filter updates instantly by category (Features, Issues, Deprecations) and perform client-side full-text searches.
* **Smart Tweet Composer**: Drafts a formatted Tweet intent under the 280-character limit, counting URLs properly and offering a circular visual progress indicator matching standard Twitter aesthetics.
* **One-Click Clipboard Copying**: Copies draft updates using custom toast notifications.

---

## 3. Architecture Breakdown

### 🖥️ Server Side (`app.py`)
The server acts as a lightweight proxy, data parser, and caching layer.

* **Routing**:
  * `/`: Serves the HTML entry point.
  * `/api/release-notes`: Serves the release note payload as JSON. Accepts a `?force=true` query parameter to bypass cache and force a new fetch.
* **Atom Feed Parser**:
  * Pulls the XML payload using the Python `requests` library.
  * Parses it using the standard `xml.etree.ElementTree` parser.
  * Navigates namespace elements (`xmlns="http://www.w3.org/2005/Atom"`) to extract `<title>` (the date), alternate `<link>`, `<updated>` timestamp, and the raw `<content>` HTML containing details.
* **Memory Cache**:
  * Stores parsed entries in an in-memory dictionary `cache = {'timestamp': float, 'data': list, 'status': str}`.
  * If the difference between the current time and `cache['timestamp']` is less than 600 seconds (10 minutes), it serves the data directly from memory.
  * If a network fetch fails, it falls back to the stale cache rather than throwing an error.

### 📱 Client Side (`index.html`, `style.css`, `app.js`)
The client renders the dashboard interface and manages state, user input, and API events.

* **HTML Structure**:
  * Structured using semantic HTML5 elements. 
  * Responsive split column layout: Left (Feed list, search, category filters) and Right (Detail preview, Tweet composer).
* **CSS Presentation & Aesthetics**:
  * Set up with a midnight-blue theme (`#090d16`) with glassmorphic cards (`backdrop-filter: blur()`).
  * Custom keyframe floating animations for glowing background elements.
  * Category badge borders and background styling matching status colors.
  * Custom SVG progress ring transitions using `stroke-dashoffset`.
* **JavaScript State Machine**:
  * **Parsing & Granular Splitting**: Converts raw entry HTML into individual update items. It creates a `DOMParser` instance, iterates through sibling elements under header tags (`<h3>`/`<h4>`), and assigns dates and unique IDs to every single category block.
  * **Search & Filters**: Dynamically filters array contents on every keypress or filter button click, grouping results by date and building cards.
  * **Simulated Twitter Compose Workspace**: Replaces HTTP/HTTPS URLs with a static 23-character allocation (matching Twitter's `t.co` wrapper algorithm) to calculate actual characters remaining and updates the SVG progress bar color.
  * **Clipboard Toast API**: Calls the browser's asynchronous Clipboard API (`navigator.clipboard.writeText`) and triggers smooth overlay classes to show feedback.

---

## 4. Sample Flow: Fetching Release Notes

The sequence diagram below displays how the request and response flow through the system when a user loads the page or clicks the **Refresh** button.

```
User            Browser Client (app.js)         Flask Server (app.py)           GCP Feed
 |                       |                              |                           |
 |--- [1] Opens Page --->|                              |                           |
 |                       |--- [2] GET /api/release ---->|                           |
 |                       |                                                          |
 |                       |                  [3] Check Cache                         |
 |                       |                  +-----------------------+               |
 |                       |                  | Valid? -> Serve cache |               |
 |                       |                  | Expired? -> Fetch GCP |               |
 |                       |                  +-----------+-----------+               |
 |                       |                              |                           |
 |                       |                       (Cache Expired)                    |
 |                       |                              |--- [4] GET XML Feed ----->|
 |                       |                              |<-- [5] Return XML --------|
 |                       |                  +-----------+-----------+               |
 |                       |                  | Parse XML to JSON     |               |
 |                       |                  | Save to Memory Cache  |               |
 |                       |                  +-----------+-----------+               |
 |                       |<-- [6] JSON Feed Data -------|                           |
 |                       |                                                          |
 |                       | [7] DOMParser splits content                             |
 |                       |     into separate update cards                           |
 |                       |                                                          |
 |<-- [8] Render Cards --|                                                          |
```

---

## 5. Sample Flow: Drafting & Tweeting an Update

```
User            Browser Client (app.js)         Clipboard API           X (Twitter)
 |                       |                            |                      |
 |--- [1] Click Card --->|                            |                      |
 |                       | [2] Format Tweet Template  |                      |
 |                       |     (Truncate & URL logic) |                      |
 |                       |                            |                      |
 |<-- [3] Show Composer -|                            |                      |
 |                       |                            |                      |
 |=== USER ACTION: COPY TWEET =======================================================|
 |                       |                            |                      |
 |--- [4] Click Copy --->|                            |                      |
 |                       |--- [5] Write to Clipboard >|                      |
 |                       |<-- [6] Copy Success -------|                      |
 |<-- [7] Toast Alert ---|                            |                      |
 |                       |                            |                      |
 |=== USER ACTION: SHARE ON X =======================================================|
 |                       |                            |                      |
 |--- [8] Click Post --->|----------------------------+--- [9] Open Intent ->|
```
