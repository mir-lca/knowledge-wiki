import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import yaml from 'js-yaml';

const knowledgePath = '/Users/mirlca/Library/CloudStorage/OneDrive-Teradyne/Documents/Notes/05-knowledge';

// Parse frontmatter
function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: content };

  try {
    const frontmatter = yaml.load(match[1]);
    const body = match[2];
    return { frontmatter, body };
  } catch {
    return { frontmatter: {}, body: content };
  }
}

// Remove "See also" section from content
function removeSeealsoSection(content) {
  // Remove everything from "## See also" onwards
  return content.replace(/##\s+See\s+also[\s\S]*$/i, '');
}

// Extract title from markdown
function extractTitle(content) {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1] : null;
}

// Get all pages with their titles and aliases
function getAllPages() {
  const files = readdirSync(knowledgePath)
    .filter(f => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md');

  const pages = [];

  for (const filename of files) {
    const content = readFileSync(join(knowledgePath, filename), 'utf-8');
    const { frontmatter, body } = parseFrontmatter(content);
    const title = extractTitle(body);

    if (!title) continue;

    const aliases = frontmatter.aliases || [];
    const allNames = [title, ...aliases];

    pages.push({
      filename,
      title,
      aliases,
      allNames,
      content: removeSeealsoSection(body)
    });
  }

  return pages;
}

// Find mentions of other pages in a given page's content
function findMentions(page, allPages) {
  const mentions = [];

  for (const otherPage of allPages) {
    if (otherPage.filename === page.filename) continue;

    for (const name of otherPage.allNames) {
      // Create case-insensitive regex that matches whole words/phrases
      // Use word boundaries for single words, but not for multi-word phrases
      const isMultiWord = name.includes(' ');
      const regex = isMultiWord
        ? new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')
        : new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');

      const matches = [...page.content.matchAll(regex)];

      if (matches.length > 0) {
        mentions.push({
          targetPage: otherPage.filename,
          targetTitle: otherPage.title,
          mentionedAs: name,
          count: matches.length
        });
      }
    }
  }

  return mentions;
}

// Main analysis
function analyzePages() {
  const pages = getAllPages();
  const results = [];
  let totalMentions = 0;
  let pagesWithMentions = 0;

  console.log(`\nAnalyzing ${pages.length} pages...\n`);
  console.log('='.repeat(80));

  for (const page of pages) {
    const mentions = findMentions(page, pages);

    if (mentions.length > 0) {
      pagesWithMentions++;
      const mentionCount = mentions.reduce((sum, m) => sum + m.count, 0);
      totalMentions += mentionCount;

      console.log(`\n📄 ${page.title}`);
      console.log(`   (${page.filename})`);
      console.log(`   Found ${mentionCount} mention(s) of ${mentions.length} other page(s):\n`);

      for (const mention of mentions) {
        console.log(`   → "${mention.mentionedAs}" (${mention.count}x) → ${mention.targetTitle}`);
      }

      results.push({
        page: page.title,
        filename: page.filename,
        mentions,
        totalMentions: mentionCount
      });
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log(`\n📊 SUMMARY:`);
  console.log(`   Total pages: ${pages.length}`);
  console.log(`   Pages with cross-references: ${pagesWithMentions}`);
  console.log(`   Pages without cross-references: ${pages.length - pagesWithMentions}`);
  console.log(`   Total cross-reference mentions: ${totalMentions}`);
  console.log(`   Average mentions per page with cross-refs: ${(totalMentions / pagesWithMentions).toFixed(1)}`);
  console.log(`   Coverage: ${((pagesWithMentions / pages.length) * 100).toFixed(1)}%\n`);

  return results;
}

analyzePages();
