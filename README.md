# BigQuery Release Pulse

BigQuery Release Pulse is a modern, high-fidelity web application built with **Python Flask** and **Vanilla HTML, JS, and CSS**. It fetches official Google Cloud BigQuery release notes, parses them into granular, interactive update cards, and provides a built-in Tweet Composer to edit and share updates on X (Twitter) within the standard 280-character limit.

---

## 🚀 Key Features

* **Live Feed Pulling**: Fetches and parses the official BigQuery Atom release feed.
* **Granular Deconstruction**: Splits compound daily release updates into standalone categorized cards (e.g., separating Features, Issues, and Deprecations).
* **Caching Proxy**: Implements a 10-minute server-side memory cache to speed up loading and prevent API rate-limiting.
* **Search & Categorization**: Client-side full-text search and filter pills by update type.
* **Smart Tweet Composer**: Auto-populates customizable drafts, estimates URL characters accurately (matching Twitter's 23-char rules), and visualizes constraints with a custom SVG progress ring.
* **Sleek Aesthetics**: Midnight-blue dark mode featuring glassmorphism, glowing accents, and smooth card scale animations.

---

## 📐 System Architecture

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

## 📂 Project Directory Structure

```
big-query-release-pulse/
├── app.py                     # Flask backend, XML Parser & memory cache
├── project_architecture.md    # In-depth architectural documentation
├── README.md                  # Project setup and usage instructions
├── .gitignore                 # Excluded Git patterns
├── templates/
│   └── index.html             # Dashboard structure & composer interface
└── static/
    ├── css/
    │   └── style.css          # Glassmorphic dark-theme styles & animations
    └── js/
        └── app.js             # Client state machine, DOM parser, filters, & composer
```

---

## 🛠️ Getting Started & Setup

### Prerequisites
Make sure you have **Python 3.x** installed on your system.

### 1. Initialize Virtual Environment & Install Dependencies
Navigate to the project directory and create a virtual environment:
```bash
# Create venv
python3 -m venv venv

# Activate and install Flask + Requests
./venv/bin/pip install flask requests
```

### 2. Start the Server
Run the Flask application:
```bash
./venv/bin/python3 app.py
```
*Note: The server runs in debug hot-reload mode and is accessible at `http://127.0.0.1:5000`.*

### 3. Open the App in Your Browser
Navigate to:
👉 **[http://127.0.0.1:5000](http://127.0.0.1:5000)**

---

## 🔄 Release Notes Request Flow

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

## 🐙 Git Deployment

To push this repository to your own GitHub account:

1. **Log into GitHub CLI**:
   ```bash
   gh auth login
   ```
2. **Create the GitHub Repo and Push**:
   ```bash
   gh repo create big-query-release-pulse --public --source=. --push
   ```
