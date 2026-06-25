const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const db = require('./database');

async function archiveUrl(linkId, url) {
  const archiveDir = path.join(__dirname, 'archives', String(linkId));
  
  // Ensure the directory exists
  if (!fs.existsSync(archiveDir)) {
    fs.mkdirSync(archiveDir, { recursive: true });
  }

  let browser;
  try {
    console.log(`Starting archive job for Link ID: ${linkId} - ${url}`);
    browser = await puppeteer.launch({ headless: "new" });
    const page = await browser.newPage();
    
    // Navigate and wait for network activity to settle
    await page.goto(url, { waitUntil: 'networkidle2' });
    
    // Fetch page title to update DB
    const title = await page.title();
    db.run(`UPDATE links SET title = ?, status = 'archived' WHERE id = ?`, [title, linkId]);

    // 1. Save Screenshot
    const screenshotPath = path.join(archiveDir, 'screenshot.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });
    db.run(`INSERT INTO archives (link_id, file_path, file_type) VALUES (?, ?, ?)`, 
      [linkId, `/archives/${linkId}/screenshot.png`, 'image/png']);

    // 2. Save Rendered HTML
    const htmlPath = path.join(archiveDir, 'index.html');
    const htmlContent = await page.content();
    fs.writeFileSync(htmlPath, htmlContent);
    db.run(`INSERT INTO archives (link_id, file_path, file_type) VALUES (?, ?, ?)`, 
      [linkId, `/archives/${linkId}/index.html`, 'text/html']);

    console.log(`Successfully archived Link ID: ${linkId}`);

  } catch (error) {
    console.error(`Failed to archive Link ID ${linkId}:`, error);
    db.run(`UPDATE links SET status = 'failed' WHERE id = ?`, [linkId]);
  } finally {
    if (browser) await browser.close();
  }
}

module.exports = { archiveUrl };