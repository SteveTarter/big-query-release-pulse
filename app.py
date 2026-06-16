import os
import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Simple in-memory cache
CACHE_EXPIRATION_SECONDS = 600  # 10 minutes cache
cache = {
    'timestamp': 0,
    'data': None,
    'status': 'empty'
}

FEED_URL = 'https://docs.cloud.google.com/feeds/bigquery-release-notes.xml'

def fetch_and_parse_feed():
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    }
    r = requests.get(FEED_URL, headers=headers, timeout=15)
    r.raise_for_status()
    
    root = ET.fromstring(r.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title_el = entry.find('atom:title', ns)
        id_el = entry.find('atom:id', ns)
        updated_el = entry.find('atom:updated', ns)
        content_el = entry.find('atom:content', ns)
        
        # Link extraction (look for rel="alternate")
        link_href = ""
        for link in entry.findall('atom:link', ns):
            if link.attrib.get('rel') == 'alternate':
                link_href = link.attrib.get('href', '')
                break
        if not link_href:
            link_el = entry.find('atom:link', ns)
            if link_el is not None:
                link_href = link_el.attrib.get('href', '')
                
        title = title_el.text if title_el is not None else ""
        entry_id = id_el.text if id_el is not None else ""
        updated = updated_el.text if updated_el is not None else ""
        content = content_el.text if content_el is not None else ""
        
        entries.append({
            'title': title,
            'id': entry_id,
            'updated': updated,
            'link': link_href,
            'content': content
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('force', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or cache['data'] is None or (current_time - cache['timestamp'] > CACHE_EXPIRATION_SECONDS):
        try:
            data = fetch_and_parse_feed()
            cache['data'] = data
            cache['timestamp'] = current_time
            cache['status'] = 'success'
        except Exception as e:
            # If live fetch fails, fallback to cached data if it exists
            if cache['data'] is not None:
                return jsonify({
                    'status': 'stale',
                    'error': str(e),
                    'timestamp': cache['timestamp'],
                    'data': cache['data']
                })
            return jsonify({
                'status': 'error',
                'error': str(e),
                'data': []
            }), 500
            
    return jsonify({
        'status': 'success',
        'timestamp': cache['timestamp'],
        'data': cache['data']
    })

if __name__ == '__main__':
    # Bind to 0.0.0.0 so it can be accessed locally or inside containers
    app.run(host='0.0.0.0', port=5000, debug=True)
