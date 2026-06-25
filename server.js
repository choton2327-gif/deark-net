const express = require('express');
const path = require('path');
const db = require('./database');
const { archiveUrl } = require('./archiver');

const app = express();
app.use(express.json());

// Serve the frontend UI and the static archived files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/archives', express.static(path.join(__dirname, 'archives')));

// API: Get all links
app.get('/api/links', (req, res) => {
  const query = `
    SELECT l.*, a.file_path, a.file_type 
    FROM links l 
    LEFT JOIN archives a ON l.id = a.link_id 
    ORDER BY l.created_at DESC
  `;
  
  db.all(query, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    // Group archives by link
    const links = {};
    rows.forEach(row => {
      if (!links[row.id]) {
        links[row.id] = { id: row.id, url: row.url, title: row.title, status: row.status, archives: [] };
      }
      if (row.file_path) {
        links[row.id].archives.push({ path: row.file_path, type: row.file_type });
      }
    });
    
    res.json(Object.values(links));
  });
});

// API: Submit a new link
app.post('/api/links', (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  db.run(`INSERT INTO links (url) VALUES (?)`, [url], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    
    const linkId = this.lastID;
    
    // Trigger archiving asynchronously (non-blocking)
    archiveUrl(linkId, url);
    
    res.status(202).json({ message: 'Link accepted and archiving started', id: linkId });
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});