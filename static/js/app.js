/**
 * BigQuery Release Pulse — Frontend Application logic
 * Features: XML Atom Feed Parsing, Multi-category filtering, Live search,
 * Interactive details preview, Custom Tweet Composer with SVG Progress Ring & Clipboard Toast.
 */

document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let rawEntries = [];
    let parsedUpdates = [];
    let selectedUpdateId = null;
    let activeCategoryFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const exportCsvBtn = document.getElementById('export-csv-btn');
    const themeToggleBtn = document.getElementById('theme-toggle-btn');
    const themeIcon = document.getElementById('theme-icon');
    const lastUpdatedText = document.getElementById('last-updated-text');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const filterPills = document.querySelectorAll('.filter-pill');
    
    const feedLoader = document.getElementById('feed-loader');
    const errorContainer = document.getElementById('error-container');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const feedContent = document.getElementById('feed-content');
    
    const composerEmptyState = document.getElementById('composer-empty-state');
    const composerActiveState = document.getElementById('composer-active-state');
    const closeComposerBtn = document.getElementById('close-composer-btn');
    
    const composerCategoryBadge = document.getElementById('composer-category-badge');
    const composerDateText = document.getElementById('composer-date-text');
    const composerDetailContent = document.getElementById('composer-detail-content');
    const composerSourceLink = document.getElementById('composer-source-link');
    
    const resetTweetBtn = document.getElementById('reset-tweet-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCount = document.getElementById('char-count');
    const charProgressRing = document.getElementById('char-progress-ring');
    const charCounterWrapper = document.querySelector('.character-counter-wrapper');
    const copyTweetBtn = document.getElementById('copy-tweet-btn');
    const tweetSubmitBtn = document.getElementById('tweet-submit-btn');
    
    const toastNotification = document.getElementById('toast-notification');
    const toastText = document.getElementById('toast-text');

    // Initializer
    loadReleaseNotes();

    // Event Listeners
    refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    retryBtn.addEventListener('click', () => loadReleaseNotes(true));
    exportCsvBtn.addEventListener('click', exportToCSV);
    closeComposerBtn.addEventListener('click', deselectUpdate);

    // Theme toggler logic
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'light') {
        document.body.classList.add('light-theme');
        themeIcon.className = 'fa-solid fa-moon';
    } else {
        document.body.classList.remove('light-theme');
        themeIcon.className = 'fa-solid fa-sun';
    }

    themeToggleBtn.addEventListener('click', () => {
        const isLightTheme = document.body.classList.toggle('light-theme');
        if (isLightTheme) {
            themeIcon.className = 'fa-solid fa-moon';
            localStorage.setItem('theme', 'light');
            showToast('Switched to Light Theme');
        } else {
            themeIcon.className = 'fa-solid fa-sun';
            localStorage.setItem('theme', 'dark');
            showToast('Switched to Dark Theme');
        }
        updateTweetCharacterCount();
    });

    // Search logic
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderFeed();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderFeed();
    });

    // Filtering logic
    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeCategoryFilter = pill.getAttribute('data-category');
            renderFeed();
        });
    });

    // Composer input character counter
    tweetTextarea.addEventListener('input', updateTweetCharacterCount);

    // Reset Tweet text to default
    resetTweetBtn.addEventListener('click', () => {
        const update = parsedUpdates.find(u => u.uid === selectedUpdateId);
        if (update) {
            setDefaultTweetText(update);
        }
    });

    // Copy to Clipboard
    copyTweetBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Draft copied to clipboard!');
        }).catch(err => {
            console.error('Failed to copy text: ', err);
            showToast('Failed to copy to clipboard', true);
        });
    });

    // Submit / Post on X (Twitter)
    tweetSubmitBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(tweetUrl, '_blank');
    });

    // --- Core Functions ---

    /**
     * Fetch release notes from backend API
     */
    function loadReleaseNotes(force = false) {
        // UI states
        feedLoader.style.display = 'flex';
        errorContainer.style.display = 'none';
        feedContent.style.display = 'none';
        exportCsvBtn.style.display = 'none';
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
        
        const url = force ? '/api/release-notes?force=true' : '/api/release-notes';

        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP error! Status: ${res.status}`);
                return res.json();
            })
            .then(response => {
                if (response.status === 'success' || response.status === 'stale') {
                    rawEntries = response.data;
                    processRawEntries();
                    renderFeed();
                    
                    // Update header status
                    const date = new Date(response.timestamp * 1000);
                    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    lastUpdatedText.textContent = `Last updated: ${timeStr}${response.status === 'stale' ? ' (Stale)' : ''}`;
                    
                    feedLoader.style.display = 'none';
                    feedContent.style.display = 'flex';
                    exportCsvBtn.style.display = 'inline-flex';
                } else {
                    throw new Error(response.error || 'Unknown error occurred.');
                }
            })
            .catch(err => {
                console.error(err);
                errorMessage.textContent = err.message || 'Could not fetch release notes.';
                feedLoader.style.display = 'none';
                errorContainer.style.display = 'flex';
                exportCsvBtn.style.display = 'none';
            })
            .finally(() => {
                refreshIcon.classList.remove('spinning');
                refreshBtn.disabled = false;
            });
    }

    /**
     * Process entries: Parse HTML content to extract individual updates
     */
    function processRawEntries() {
        parsedUpdates = [];
        let uidCounter = 0;

        rawEntries.forEach(entry => {
            const entryDate = entry.title; // e.g. "June 15, 2026"
            const entryLink = entry.link;
            const contentHtml = entry.content;
            
            if (!contentHtml) return;

            const parser = new DOMParser();
            const doc = parser.parseFromString(contentHtml, 'text/html');
            const children = Array.from(doc.body.children);

            let currentCategory = 'Update';
            let currentContent = [];

            children.forEach(child => {
                if (child.tagName === 'H3' || child.tagName === 'H4') {
                    // Save preceding update if content exists
                    if (currentContent.length > 0) {
                        uidCounter++;
                        parsedUpdates.push(createUpdateObject(uidCounter, entryDate, entryLink, currentCategory, currentContent));
                        currentContent = [];
                    }
                    currentCategory = child.textContent.trim();
                } else {
                    currentContent.push(child);
                }
            });

            // Save final update for the entry
            if (currentContent.length > 0) {
                uidCounter++;
                parsedUpdates.push(createUpdateObject(uidCounter, entryDate, entryLink, currentCategory, currentContent));
            }
        });
    }

    /**
     * Create a structured Update Object from nodes
     */
    function createUpdateObject(id, date, link, category, nodeArray) {
        // Deep copy nodes and build html
        const wrapper = document.createElement('div');
        nodeArray.forEach(node => {
            wrapper.appendChild(node.cloneNode(true));
        });

        // Parse lists to format bullets beautifully in plaintext
        const listWrapper = wrapper.cloneNode(true);
        const listItems = listWrapper.querySelectorAll('li');
        listItems.forEach(li => {
            li.innerHTML = '• ' + li.innerHTML + '\n';
        });
        const paragraphs = listWrapper.querySelectorAll('p');
        paragraphs.forEach(p => {
            p.innerHTML = p.innerHTML + '\n\n';
        });

        const plainText = listWrapper.textContent || listWrapper.innerText || '';

        return {
            uid: `update-${id}`,
            date: date,
            link: link,
            category: category,
            html: wrapper.innerHTML,
            text: plainText.trim()
        };
    }

    /**
     * Render the release notes list in the feed
     */
    function renderFeed() {
        // Clear past feed contents
        feedContent.innerHTML = '';

        // Filter updates
        const filtered = getFilteredUpdates();

        if (filtered.length === 0) {
            feedContent.innerHTML = `
                <div class="glass-panel text-center" style="padding: 40px; text-align: center;">
                    <i class="fa-solid fa-folder-open" style="font-size: 2.5rem; color: var(--text-muted); margin-bottom: 12px; display: block;"></i>
                    <p style="color: var(--text-secondary);">No updates match your filter criteria.</p>
                </div>
            `;
            return;
        }

        // Group updates by date
        const groupedByDate = {};
        filtered.forEach(update => {
            if (!groupedByDate[update.date]) {
                groupedByDate[update.date] = [];
            }
            groupedByDate[update.date].push(update);
        });

        // Generate DOM structures
        for (const [date, updates] of Object.entries(groupedByDate)) {
            const dayGroup = document.createElement('div');
            dayGroup.className = 'day-group';

            const dayTitle = document.createElement('h3');
            dayTitle.className = 'day-title';
            dayTitle.textContent = date;
            dayGroup.appendChild(dayTitle);

            const dayUpdatesList = document.createElement('div');
            dayUpdatesList.className = 'day-updates-list';

            updates.forEach(update => {
                const card = document.createElement('div');
                card.className = `update-card card-${getCategoryClass(update.category)}`;
                if (selectedUpdateId === update.uid) {
                    card.classList.add('selected');
                }

                // Header badge mapping
                const badgeClass = `badge-${getCategoryClass(update.category)}`;
                const badgeIcon = getCategoryIcon(update.category);
                
                card.innerHTML = `
                    <div class="card-header">
                        <div class="card-meta">
                            <span class="badge ${badgeClass}">${badgeIcon} ${update.category}</span>
                        </div>
                        <span class="card-date">${update.date}</span>
                    </div>
                    <div class="card-body">
                        ${update.html}
                    </div>
                    <div class="card-actions">
                        <span class="select-indicator">
                            <i class="fa-regular ${selectedUpdateId === update.uid ? 'fa-circle-dot' : 'fa-circle'}"></i>
                            <span>${selectedUpdateId === update.uid ? 'Selected' : 'Select Update'}</span>
                        </span>
                        <div class="card-action-buttons">
                            <button class="card-copy-btn" title="Copy update to clipboard">
                                <i class="fa-regular fa-copy"></i> Copy
                            </button>
                            <button class="card-tweet-btn" title="Tweet this update">
                                <i class="fa-brands fa-x-twitter"></i> Tweet
                            </button>
                        </div>
                    </div>
                `;

                // Card Click Selection
                card.addEventListener('click', (e) => {
                    // Handle copy button click on card
                    if (e.target.closest('.card-copy-btn')) {
                        e.stopPropagation();
                        // Format update text for clipboard: "Category (Date) - Text"
                        const copyText = `${update.category} (${update.date}): ${update.text}\n\nLink: ${update.link}`;
                        navigator.clipboard.writeText(copyText).then(() => {
                            showToast('Update copied to clipboard!');
                        }).catch(err => {
                            console.error('Failed to copy: ', err);
                            showToast('Failed to copy text', true);
                        });
                        return;
                    }
                    // Prevent card selection from re-triggering if clicking Tweet button directly
                    if (e.target.closest('.card-tweet-btn')) {
                        e.stopPropagation();
                        selectUpdate(update);
                        // Trigger immediate social post intent
                        tweetSubmitBtn.click();
                        return;
                    }
                    selectUpdate(update);
                });

                dayUpdatesList.appendChild(card);
            });

            dayGroup.appendChild(dayUpdatesList);
            feedContent.appendChild(dayGroup);
        }
    }

    /**
     * Map categories to styling classes
     */
    function getCategoryClass(category) {
        category = category.toLowerCase();
        if (category.includes('feature')) return 'feature';
        if (category.includes('issue') || category.includes('bug') || category.includes('problem')) return 'issue';
        if (category.includes('deprecat')) return 'deprecation';
        return 'other';
    }

    /**
     * Get HTML icon based on category
     */
    function getCategoryIcon(category) {
        category = category.toLowerCase();
        if (category.includes('feature')) return '<i class="fa-solid fa-star"></i>';
        if (category.includes('issue') || category.includes('bug')) return '<i class="fa-solid fa-triangle-exclamation"></i>';
        if (category.includes('deprecat')) return '<i class="fa-solid fa-ban"></i>';
        return '<i class="fa-solid fa-circle-info"></i>';
    }

    /**
     * Select release update and display composer
     */
    function selectUpdate(update) {
        selectedUpdateId = update.uid;
        
        // Highlight active card, de-highlight others
        const cards = document.querySelectorAll('.update-card');
        cards.forEach(c => c.classList.remove('selected'));
        
        const cardElements = document.getElementsByClassName('update-card');
        // Find current card and check selected state
        renderFeed(); // Re-render feed is simpler to ensure checkmarks update properly.

        // Toggle state panes
        composerEmptyState.style.display = 'none';
        composerActiveState.style.display = 'flex';

        // Load content
        composerCategoryBadge.textContent = update.category;
        composerCategoryBadge.className = `badge badge-${getCategoryClass(update.category)}`;
        composerDateText.textContent = update.date;
        composerDetailContent.innerHTML = update.html;
        
        // Make all detail links open in new window
        const detailLinks = composerDetailContent.querySelectorAll('a');
        detailLinks.forEach(link => {
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');
        });

        composerSourceLink.href = update.link;

        // Draft the default tweet
        setDefaultTweetText(update);
        
        // Scroll composer into view on mobile
        if (window.innerWidth <= 1024) {
            composerActiveState.scrollIntoView({ behavior: 'smooth' });
        }
    }

    /**
     * Deselect active update and restore empty state
     */
    function deselectUpdate() {
        selectedUpdateId = null;
        composerEmptyState.style.display = 'flex';
        composerActiveState.style.display = 'none';
        
        // Refresh feed list checkbox status
        renderFeed();
    }

    /**
     * Sets default Tweet Draft text ensuring Twitter limits compliance
     */
    function setDefaultTweetText(update) {
        const date = update.date;
        const category = update.category;
        const link = update.link;
        const description = update.text;

        const prefix = `BigQuery (${date}) — [${category}] `;
        const suffix = `\n\nLink: ${link}\n#GoogleCloud #BigQuery`;
        
        // Twitter count logic: URLs are wrapped to https://t.co (counts as 23 characters)
        const fakeUrlLength = 23;
        const availableLength = 280 - prefix.length - (suffix.length - link.length + fakeUrlLength);

        let bodyText = description.trim().replace(/\s+/g, ' ');
        if (bodyText.length > availableLength) {
            bodyText = bodyText.substring(0, availableLength - 3) + '...';
        }

        tweetTextarea.value = `${prefix}${bodyText}${suffix}`;
        updateTweetCharacterCount();
    }

    /**
     * Update character counter and the SVG progress circle
     */
    function updateTweetCharacterCount() {
        const text = tweetTextarea.value;
        const count = text.length;

        // Twitter URL calculation: replace any http/https URL with 23 char filler to get exact character counts
        const urlRegex = /https?:\/\/[^\s]+/g;
        const twitterFormattedText = text.replace(urlRegex, 'x'.repeat(23));
        const computedCount = twitterFormattedText.length;

        charCount.textContent = `${computedCount} / 280`;

        // SVG progress ring mechanics
        const circle = charProgressRing;
        const circumference = 2 * Math.PI * 10; // Radius = 10
        circle.style.strokeDasharray = `${circumference} ${circumference}`;

        const percentage = Math.min((computedCount / 280) * 100, 100);
        const offset = circumference - (percentage / 100) * circumference;
        circle.style.strokeDashoffset = offset;

        // Styling thresholds
        charCounterWrapper.classList.remove('warning', 'danger');
        tweetSubmitBtn.disabled = computedCount > 280 || computedCount === 0;

        if (computedCount >= 260 && computedCount <= 280) {
            charCounterWrapper.classList.add('warning');
        } else if (computedCount > 280) {
            charCounterWrapper.classList.add('danger');
        }
    }

    /**
     * Get the list of updates matching current search & category filters
     */
    function getFilteredUpdates() {
        return parsedUpdates.filter(update => {
            const matchesCategory = activeCategoryFilter === 'all' || 
                update.category.toLowerCase() === activeCategoryFilter.toLowerCase();
            
            const matchesSearch = !searchQuery || 
                update.text.toLowerCase().includes(searchQuery) ||
                update.category.toLowerCase().includes(searchQuery) ||
                update.date.toLowerCase().includes(searchQuery);

            return matchesCategory && matchesSearch;
        });
    }

    /**
     * Export the filtered updates list to a CSV file
     */
    function exportToCSV() {
        const filtered = getFilteredUpdates();
        if (filtered.length === 0) {
            showToast('No updates to export', true);
            return;
        }

        const headers = ['Date', 'Category', 'Update Text', 'Source Link'];
        const rows = filtered.map(u => [
            u.date,
            u.category,
            u.text.replace(/"/g, '""'), // Escape double quotes for CSV format compliance
            u.link
        ]);

        const csvRows = [headers.join(','), ...rows.map(r => r.map(val => `"${val}"`).join(','))];
        const csvString = csvRows.join('\n');

        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        // Formulate a dynamic, descriptive filename
        let filename = 'bigquery_release_notes';
        if (activeCategoryFilter !== 'all') {
            filename += `_${activeCategoryFilter.toLowerCase()}`;
        }
        if (searchQuery) {
            // Sanitize query to be safe for filenames
            const sanitizedQuery = searchQuery.replace(/[^a-z0-9]/gi, '_').toLowerCase();
            filename += `_${sanitizedQuery}`;
        }
        filename += `_${new Date().toISOString().slice(0, 10)}.csv`;

        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        showToast('CSV exported successfully!');
    }

    /**
     * Toast notification trigger
     */
    function showToast(message, isError = false) {
        toastText.textContent = message;
        toastNotification.querySelector('i').className = isError ? 
            'fa-solid fa-circle-xmark' : 'fa-solid fa-circle-check';
        toastNotification.querySelector('i').style.color = isError ? 
            'var(--color-issue)' : 'var(--color-feature)';
            
        toastNotification.classList.add('show');
        
        setTimeout(() => {
            toastNotification.classList.remove('show');
        }, 3000);
    }
});
