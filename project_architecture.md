# BigQuery Release Pulse — Project Architecture & Flow

This document provides a detailed breakdown of the **BigQuery Release Pulse** web application's architecture, including its components, data structures, and the request-response lifecycle.

---

## 1. System Architecture Overview

```mermaid
graph TD
    subgraph Client [Browser Client (Vanilla JS/CSS/HTML)]
        UI["Dashboard UI (index.html)"]
        JS["State & Interaction Manager (app.js)"]
        Composer["Tweet Composer & Progress Ring"]
        Filter["Search & Category Filter Engine"]
    end
    
    subgraph Server [Flask Backend]
        App["Flask App (app.py)"]
        Cache[("In-Memory Cache (10-min TTL)")]
    end
    
    subgraph External [Google Cloud Docs]
        XML["BigQuery XML Feed (.xml)"]
    end
    
    subgraph Twitter ["Twitter / X"]
        Intent["Twitter Web Intent URL"]
    end
    
    UI -->|User Interactions| JS
    JS -->|REST API Request: GET /api/release-notes| App
    App -->|Reads/Writes| Cache
    App -->|HTTP GET Request (on cache miss)| XML
    XML -->|XML Data Response| App
    App -->|JSON Payload Response| JS
    JS -->|Generates Web Intent| Intent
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

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser as Client (app.js)
    participant Flask as Server (app.py)
    participant Cache as Memory Cache
    participant Google as Google Cloud Feed

    User->>Browser: Opens Page / Clicks "Refresh"
    Note over Browser: Start spinning refresh icon
    Browser->>Flask: GET /api/release-notes?force=true
    
    alt cache is valid AND force != true
        Flask->>Cache: Read Cache
        Cache-->>Flask: Return cached JSON
    else cache expired OR force == true
        Flask->>Google: GET /feeds/bigquery-release-notes.xml
        Google-->>Flask: Return XML Atom Feed Data
        Flask->>Flask: Parse XML to JSON list
        Flask->>Cache: Write data and update timestamp
    end
    
    Flask-->>Browser: Return JSON Payload (status: success, data: [...])
    
    Note over Browser: Stop spinning refresh icon
    Browser->>Browser: DOMParser splits HTML blocks into structured objects
    Browser->>Browser: Group updates by date and render cards
    Browser-->>User: Visual update list displayed
```

---

## 5. Sample Flow: Drafting & Tweeting an Update

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Client (UI / HTML)
    participant JS as Client Logic (app.js)
    participant Clipboard as Browser Clipboard API
    participant Twitter as Twitter / X Web Intent

    User->>UI: Clicks an Update Card
    UI->>JS: Trigger selectUpdate(update)
    JS->>UI: Show Composer, Hide empty state
    JS->>UI: Render details HTML, force links to open in new tab
    JS->>JS: Format default tweet text
    Note over JS: Text = Title + Category + Truncated Text + Link + Hashtags
    JS->>UI: Set textarea value and calculate progress ring
    UI-->>User: Editable composer and Twitter preview visible
    
    alt User clicks "Copy Text"
        User->>UI: Click "Copy Text"
        UI->>JS: Trigger clipboard copy
        JS->>Clipboard: navigator.clipboard.writeText(text)
        Clipboard-->>JS: Copy success
        JS->>UI: Slide-in toast notification "Draft copied to clipboard!"
    else User clicks "Post on X"
        User->>UI: Click "Post on X"
        UI->>JS: Build urlencoded intent link
        JS->>Twitter: Open new window to https://twitter.com/intent/tweet?text=...
        Twitter-->>User: Pre-populated Tweet screen shown
    end
```
