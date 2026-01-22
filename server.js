import express from 'express';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { marked } from 'marked';
import yaml from 'js-yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load configuration
const config = JSON.parse(readFileSync(join(__dirname, 'config.json'), 'utf-8'));

const app = express();
const PORT = process.env.PORT || config.port || 3001;

// Serve static files from public directory
app.use(express.static(join(__dirname, 'public')));

// Configure marked for GitHub Flavored Markdown
marked.setOptions({
  gfm: true,
  breaks: true,
  headerIds: true,
  mangle: false
});

/**
 * Parse YAML frontmatter from markdown content
 */
function parseFrontmatter(content) {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (match) {
    try {
      const frontmatter = yaml.load(match[1]);
      const body = match[2];
      return { frontmatter, body };
    } catch (error) {
      console.error('Error parsing frontmatter:', error.message);
      return { frontmatter: null, body: content };
    }
  }

  return { frontmatter: null, body: content };
}

/**
 * Scan knowledge base directory for wiki pages
 */
function scanWikiPages() {
  const wikiPath = config.knowledgePath;
  const pages = [];
  const categories = {};

  try {
    const files = readdirSync(wikiPath);

    for (const file of files) {
      // Skip meta files and non-markdown files
      if (file.startsWith('_') || file.startsWith('.') || !file.endsWith('.md')) {
        continue;
      }

      const filePath = join(wikiPath, file);
      const stat = statSync(filePath);

      if (stat.isFile()) {
        const content = readFileSync(filePath, 'utf-8');
        const { frontmatter, body } = parseFrontmatter(content);

        const pageData = {
          filename: file,
          slug: file.replace(/\.md$/, ''),
          title: file.replace(/\.md$/, '').replace(/-/g, ' '),
          frontmatter,
          modified: stat.mtime,
          size: stat.size
        };

        pages.push(pageData);

        // Categorize by tags
        if (frontmatter && frontmatter.tags) {
          const tags = Array.isArray(frontmatter.tags) ? frontmatter.tags : [frontmatter.tags];
          tags.forEach(tag => {
            if (!categories[tag]) {
              categories[tag] = [];
            }
            categories[tag].push(pageData);
          });
        }
      }
    }

    return { pages, categories };
  } catch (error) {
    console.error('Error scanning wiki pages:', error);
    return { pages: [], categories: {} };
  }
}

/**
 * Load and parse _index.md for structured navigation
 */
function loadIndex() {
  try {
    const indexPath = join(config.knowledgePath, '_index.md');
    const content = readFileSync(indexPath, 'utf-8');
    const { frontmatter, body } = parseFrontmatter(content);

    // Parse the index structure from markdown
    const html = marked.parse(body);

    return {
      frontmatter,
      content: body,
      html,
      updated: frontmatter?.updated || null
    };
  } catch (error) {
    console.error('Error loading index:', error);
    return null;
  }
}

/**
 * Get all page titles and aliases for automatic linking
 */
function getAllPageTitlesAndAliases() {
  try {
    const files = readdirSync(config.knowledgePath)
      .filter(f => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md');

    const pageData = [];

    for (const filename of files) {
      const content = readFileSync(join(config.knowledgePath, filename), 'utf-8');
      const { frontmatter, body } = parseFrontmatter(content);

      // Extract title from first h1
      const titleMatch = body.match(/^#\s+(.+)$/m);
      if (!titleMatch) continue;

      const title = titleMatch[1];
      const slug = filename.replace('.md', '');
      const aliases = frontmatter?.aliases || [];

      // Collect all possible names for this page
      const allNames = [title, ...aliases];

      pageData.push({
        slug,
        title,
        aliases,
        allNames
      });
    }

    return pageData;
  } catch (error) {
    console.error('Error getting page titles:', error);
    return [];
  }
}

/**
 * Automatically convert mentions of page titles/aliases into wikilinks
 */
function autoLinkMentions(content, currentSlug) {
  const allPages = getAllPageTitlesAndAliases();

  // Remove "See also" section to avoid auto-linking there
  const seeAlsoMatch = content.match(/(##\s+See\s+also[\s\S]*$)/i);
  const seeAlsoSection = seeAlsoMatch ? seeAlsoMatch[1] : '';
  const contentWithoutSeeAlso = content.replace(/(##\s+See\s+also[\s\S]*$)/i, '');

  // Split content by lines to process headers separately
  const lines = contentWithoutSeeAlso.split('\n');
  const processedLines = [];
  const linkedTerms = new Set(); // Track what we've already linked

  // Sort by length (longest first) to match longer phrases before shorter ones
  const sortedPages = allPages
    .filter(page => page.slug !== currentSlug)
    .sort((a, b) => {
      const maxLengthA = Math.max(...a.allNames.map(n => n.length));
      const maxLengthB = Math.max(...b.allNames.map(n => n.length));
      return maxLengthB - maxLengthA;
    });

  // Process each line
  for (const line of lines) {
    // Skip auto-linking for headers (lines starting with #)
    // or "Main article:" hatnote lines
    if (line.match(/^\s*#+\s+/) || line.match(/^\s*\*Main article:/i)) {
      processedLines.push(line);
      continue;
    }

    let processedLine = line;

    for (const page of sortedPages) {
      for (const name of page.allNames) {
        // Skip if we've already linked this term or a variation
        const normalizedName = name.toLowerCase();
        if (linkedTerms.has(normalizedName)) continue;

        // Create regex that matches the term but not if it's already in a wikilink
        // Also avoid matching inside code blocks, links, or existing wikilinks
        const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(
          `(?<!\\[\\[)\\b${escapedName}\\b(?!\\]\\])`,
          'gi'
        );

        // Check if this term appears in the line
        const matches = processedLine.match(regex);
        if (matches && matches.length > 0) {
          // Link only the first occurrence
          let hasLinked = false;
          processedLine = processedLine.replace(regex, (match) => {
            if (!hasLinked) {
              hasLinked = true;
              return `[[${match}]]`;
            }
            return match;
          });

          // Mark this term and its variations as linked
          linkedTerms.add(normalizedName);
          page.allNames.forEach(n => linkedTerms.add(n.toLowerCase()));
        }
      }
    }

    processedLines.push(processedLine);
  }

  const processedContent = processedLines.join('\n');

  // Add back the "See also" section
  return processedContent + (seeAlsoSection ? '\n' + seeAlsoSection : '');
}

/**
 * Resolve [[wikilinks]] in markdown content
 */
function resolveWikilinks(content, currentSlug) {
  const allPages = getAllPageTitlesAndAliases();

  // Match [[Page Name]] or [[page-name]]
  const wikilinkRegex = /\[\[([^\]]+)\]\]/g;

  return content.replace(wikilinkRegex, (match, pageName) => {
    // First, try to find the page by exact title or alias match
    let targetSlug = null;

    for (const page of allPages) {
      // Check if pageName matches the title or any alias (case-insensitive)
      const normalizedPageName = pageName.toLowerCase();
      const matchesTitle = page.title.toLowerCase() === normalizedPageName;
      const matchesAlias = page.aliases.some(alias =>
        alias.toLowerCase() === normalizedPageName
      );

      if (matchesTitle || matchesAlias) {
        targetSlug = page.slug;
        break;
      }
    }

    // If no match found, try converting to slug format as fallback
    if (!targetSlug) {
      targetSlug = pageName.toLowerCase().replace(/\s+/g, '-');
    }

    // Check if this is a self-reference
    if (targetSlug === currentSlug) {
      return `<strong>${pageName}</strong>`;
    }

    // Return as a link
    return `<a href="#" class="wikilink" data-slug="${targetSlug}">${pageName}</a>`;
  });
}

/**
 * Extract related pages from frontmatter and content
 */
function findRelatedPages(pageSlug, allPages) {
  const currentPage = allPages.find(p => p.slug === pageSlug);
  if (!currentPage) return [];

  const related = new Set();

  // From frontmatter sources
  if (currentPage.frontmatter?.sources) {
    const sources = Array.isArray(currentPage.frontmatter.sources)
      ? currentPage.frontmatter.sources
      : [currentPage.frontmatter.sources];

    // Find pages from same sources
    allPages.forEach(page => {
      if (page.slug === pageSlug) return;
      if (page.frontmatter?.sources) {
        const pageSources = Array.isArray(page.frontmatter.sources)
          ? page.frontmatter.sources
          : [page.frontmatter.sources];

        if (sources.some(s => pageSources.includes(s))) {
          related.add(page.slug);
        }
      }
    });
  }

  // From shared tags
  if (currentPage.frontmatter?.tags) {
    const tags = Array.isArray(currentPage.frontmatter.tags)
      ? currentPage.frontmatter.tags
      : [currentPage.frontmatter.tags];

    allPages.forEach(page => {
      if (page.slug === pageSlug) return;
      if (page.frontmatter?.tags) {
        const pageTags = Array.isArray(page.frontmatter.tags)
          ? page.frontmatter.tags
          : [page.frontmatter.tags];

        if (tags.some(t => pageTags.includes(t))) {
          related.add(page.slug);
        }
      }
    });
  }

  return Array.from(related).slice(0, 6);
}

/**
 * API: Get wiki index
 */
app.get('/api/wiki/index', (req, res) => {
  try {
    const { pages, categories } = scanWikiPages();
    const index = loadIndex();

    res.json({
      pages,
      categories,
      index,
      knowledgePath: config.knowledgePath
    });
  } catch (error) {
    console.error('Error generating wiki index:', error);
    res.status(500).json({ error: 'Failed to generate wiki index' });
  }
});

/**
 * API: Get single wiki page
 */
app.get('/api/wiki/page/:slug', (req, res) => {
  try {
    const slug = req.params.slug;
    const filename = `${slug}.md`;
    const filePath = join(config.knowledgePath, filename);

    const content = readFileSync(filePath, 'utf-8');
    const { frontmatter, body } = parseFrontmatter(content);

    // Auto-link mentions of other pages
    const bodyWithAutoLinks = autoLinkMentions(body, slug);

    // Resolve wikilinks (both manual [[links]] and auto-generated ones)
    const bodyWithLinks = resolveWikilinks(bodyWithAutoLinks, slug);

    // Render markdown
    const html = marked.parse(bodyWithLinks);

    // Get all pages for related pages
    const { pages } = scanWikiPages();
    const relatedSlugs = findRelatedPages(slug, pages);
    const relatedPages = pages.filter(p => relatedSlugs.includes(p.slug));

    res.json({
      slug,
      filename,
      frontmatter,
      content: body,
      html,
      relatedPages
    });
  } catch (error) {
    console.error('Error reading wiki page:', error);
    res.status(404).json({ error: 'Page not found' });
  }
});

/**
 * API: Search wiki pages
 */
app.get('/api/wiki/search', (req, res) => {
  try {
    const query = req.query.q?.toLowerCase() || '';

    if (!query) {
      return res.json({ results: [] });
    }

    const { pages } = scanWikiPages();
    const results = [];

    for (const page of pages) {
      const filePath = join(config.knowledgePath, page.filename);
      const content = readFileSync(filePath, 'utf-8');
      const { body } = parseFrontmatter(content);

      // Search in title, aliases, tags, and content
      let score = 0;
      let matches = [];

      // Title match (highest weight)
      if (page.title.toLowerCase().includes(query)) {
        score += 10;
        matches.push('title');
      }

      // Aliases match
      if (page.frontmatter?.aliases) {
        const aliases = Array.isArray(page.frontmatter.aliases)
          ? page.frontmatter.aliases
          : [page.frontmatter.aliases];

        if (aliases.some(a => a.toLowerCase().includes(query))) {
          score += 8;
          matches.push('alias');
        }
      }

      // Tags match
      if (page.frontmatter?.tags) {
        const tags = Array.isArray(page.frontmatter.tags)
          ? page.frontmatter.tags
          : [page.frontmatter.tags];

        if (tags.some(t => t.toLowerCase().includes(query))) {
          score += 5;
          matches.push('tag');
        }
      }

      // Content match
      if (body.toLowerCase().includes(query)) {
        score += 1;
        matches.push('content');

        // Extract snippet
        const queryIndex = body.toLowerCase().indexOf(query);
        const snippetStart = Math.max(0, queryIndex - 60);
        const snippetEnd = Math.min(body.length, queryIndex + query.length + 60);
        const snippet = '...' + body.substring(snippetStart, snippetEnd) + '...';
        page.snippet = snippet;
      }

      if (score > 0) {
        results.push({
          ...page,
          score,
          matches
        });
      }
    }

    // Sort by score (descending)
    results.sort((a, b) => b.score - a.score);

    res.json({
      query,
      results: results.slice(0, 20)
    });
  } catch (error) {
    console.error('Error searching wiki:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

/**
 * HTMX: Load page content fragment
 */
app.get('/content/wiki/:slug', (req, res) => {
  try {
    const slug = req.params.slug;
    const filename = `${slug}.md`;
    const filePath = join(config.knowledgePath, filename);

    const content = readFileSync(filePath, 'utf-8');
    const { frontmatter, body } = parseFrontmatter(content);

    // Auto-link mentions of other pages
    const bodyWithAutoLinks = autoLinkMentions(body, slug);

    // Resolve wikilinks (both manual [[links]] and auto-generated ones)
    const bodyWithLinks = resolveWikilinks(bodyWithAutoLinks, slug);

    // Render markdown
    const html = marked.parse(bodyWithLinks);

    // Extract h1 from markdown content and remove it
    const h1Match = html.match(/<h1[^>]*>(.*?)<\/h1>/);
    const pageTitle = h1Match ? h1Match[1] : slug.replace(/-/g, ' ');
    const contentWithoutH1 = html.replace(/<h1[^>]*>.*?<\/h1>/, '');

    // Get related pages
    const { pages } = scanWikiPages();
    const relatedSlugs = findRelatedPages(slug, pages);
    const relatedPages = pages.filter(p => relatedSlugs.includes(p.slug));

    // Build simple metadata with dates
    let metadataHtml = '';
    if (frontmatter && (frontmatter.created || frontmatter.updated)) {
      const formatDate = (dateStr) => {
        if (!dateStr) return '';
        try {
          const date = new Date(dateStr);
          return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          });
        } catch {
          return dateStr;
        }
      };

      const dates = [];
      if (frontmatter.created) {
        dates.push(`created ${formatDate(frontmatter.created)}`);
      }
      if (frontmatter.updated) {
        dates.push(`updated ${formatDate(frontmatter.updated)}`);
      }

      metadataHtml = `
        <div class="page-metadata">
          ${dates.join(' • ')}
        </div>
      `;
    }

    // Build related pages
    let relatedHtml = '';
    if (relatedPages.length > 0) {
      relatedHtml = `
        <div class="related-pages">
          <div class="related-title">related pages</div>
          ${relatedPages.map(page => `
            <button class="related-item" hx-get="/content/wiki/${page.slug}" hx-target="#content" hx-push-url="true">
              ${page.title}
            </button>
          `).join('')}
        </div>
      `;
    }

    // Return HTML fragment
    res.send(`
      <div class="page-header">
        <h1 class="page-title">${pageTitle}</h1>
        ${metadataHtml}
      </div>
      <div class="markdown-content">
        ${contentWithoutH1}
      </div>
      ${relatedHtml}
    `);
  } catch (error) {
    console.error('Error loading wiki page:', error);
    res.status(404).send('<p>page not found</p>');
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Knowledge Wiki running at http://localhost:${PORT}`);
  console.log(`Knowledge path: ${config.knowledgePath}`);
});
