# Knowledge Wiki Application

Wikipedia-style web interface for the 05-knowledge directory.

**Repository:** https://github.com/mir-lca/knowledge-wiki
**Deployment:** https://app-knowledge-wiki.azurewebsites.net
**Azure Resource:** [rg-shared-reports](https://portal.azure.com/#@teradyne.com/resource/subscriptions/fbc14e76-650e-4485-b7a7-ed52038aee03/resourceGroups/rg-shared-reports/overview)

## Features

- **Search**: Full-text search across all wiki pages with scoring (title, aliases, tags, content)
  - Real-time search feedback and character counter
  - Empty state messaging for no results
  - Keyboard navigation with arrow keys and Enter
- **Navigation**: Browse by category or search results
  - Sidebar shows titles only (no descriptions) grouped by primary tag
  - Breadcrumb navigation showing current location
  - "Show all pages" button to view complete index
- **Keyboard Shortcuts**:
  - `/` - Focus search input
  - `↓`/`↑` - Navigate search results
  - `Enter` - Select focused result
  - `Esc` - Clear search or return to empty state
- **Wikilinks**: Clickable `[[Page Name]]` style links between pages
- **Related Pages**: Automatically discovers related content via shared tags and sources
- **Loading States**: Visual feedback during page transitions
- **Minimal Design**: Wireframe aesthetic matching workspace-dashboard design language
- **Theme Toggle**: Light/dark mode support

## Running the Application

```bash
# Install dependencies (first time only)
npm install

# Start the server
npm start

# Or use watch mode for development
npm run dev
```

The application will be available at http://localhost:3001

## Architecture

- **Backend**: Express.js server with markdown rendering (marked.js) and YAML frontmatter parsing (js-yaml)
- **Frontend**: Alpine.js for state management, HTMX for dynamic content loading
- **Design**: Minimal wireframe system with monospace typography and neutral colors

## API Endpoints

- `GET /api/wiki/index` - List all pages and categories
- `GET /api/wiki/page/:slug` - Get single page with related pages
- `GET /api/wiki/search?q=query` - Search pages
- `GET /content/wiki/:slug` - HTMX fragment endpoint

## Configuration

Edit `config.json` to change:
- `knowledgePath`: Path to knowledge base directory
- `port`: Server port (default: 3001)
