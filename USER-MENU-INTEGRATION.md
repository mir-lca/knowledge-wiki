# User Menu Integration (Wiki App)

## What was integrated

Added a reusable vanilla JavaScript user menu to the wiki app that integrates:
- User authentication info (from Azure Static Web Apps Easy Auth)
- Sign out functionality
- App resources (GitHub repo, Azure App Service)
- Navigation to other shared apps

## Files created/modified

### New files

1. **`public/user-menu.js`**
   - Vanilla JavaScript user menu implementation
   - Fetches user info from `/.auth/me` endpoint
   - Loads `apps-manifest.json` to populate "other apps" section
   - Self-contained module with no external dependencies
   - Automatically initializes when DOM is ready

2. **`public/apps-manifest.json`** (COPIED)
   - Central registry of all shared apps
   - Single source of truth for app URLs, names, and descriptions
   - Copied from AI adoption dashboard

### Modified files

3. **`public/index.html`**
   - Added user menu CSS styles (lines 851-989)
   - Modified header to include user menu container (lines 1003-1011)
   - Added user menu script tag (line 1573)
   - Styles follow existing minimal wireframe design system

## User menu sections

The menu displays in this order:

1. **User info** - Name, email, and sign out button (consolidated section)
2. **App resources** - GitHub repo + Azure App Service link
3. **Other apps** - Links to other shared apps (auto-populated from manifest)

## How it works

1. On page load, `user-menu.js` initializes automatically
2. Fetches user authentication info from `/.auth/me` (Azure Easy Auth endpoint)
3. Loads `/apps-manifest.json` and filters out current app (wiki)
4. Renders menu button with user initials in header
5. Dropdown opens on click, closes on outside click or Escape key
6. Menu styling inherits dark theme from parent app automatically

## Configuration

The user menu is configured via the CONFIG object in `user-menu.js`:

```javascript
const CONFIG = {
  currentAppId: 'wiki',
  repoUrl: 'https://github.com/mir-lca/knowledge-wiki',
  azureResources: [
    {
      label: 'Wiki App Service',
      href: 'https://portal.azure.com/#@teradyne.com/resource/subscriptions/fbc14e76-650e-4485-b7a7-ed52038aee03/resourceGroups/rg-shared-reports/providers/Microsoft.Web/sites/app-knowledge-wiki'
    }
  ]
};
```

## Styling

Uses existing minimal wireframe design system CSS variables:
- `--background`, `--foreground`, `--muted`, `--subtle`
- `--border`, `--hover-bg`, `--code-bg`
- Automatically inherits dark theme

No additional CSS required beyond what's in `index.html`.

## Testing

1. Run wiki: `npm run dev`
2. Open http://localhost:3001
3. Verify menu button appears in top-right corner (next to theme toggle)
4. Click menu button to open dropdown
5. Verify menu sections appear in correct order:
   - User info (or "Not signed in" if not authenticated)
   - App resources (GitHub repo + Azure App Service)
   - Other apps (3 apps listed at bottom)
6. Click an app link - should open in new tab
7. Press Escape - menu should close
8. Toggle dark mode - menu should follow theme

## Differences from React version (AI Adoption Dashboard)

- **Vanilla JS** instead of React functional component
- **Class-based** architecture instead of hooks
- **Self-initializing** instead of needing parent component
- **Same functionality** and UI design
- **Same CSS classes** for consistent styling

## Benefits

✅ **Centralized navigation** - All apps accessible from any app
✅ **Reusable pattern** - Same user menu across all apps
✅ **Single source of truth** - One manifest file to update
✅ **Framework agnostic** - Works with vanilla JS, React, or any framework
✅ **Minimal dependencies** - No external libraries required
✅ **Better UX** - Everything in one logical menu

## Next steps

1. Test authentication flow with Azure Easy Auth
2. Verify app navigation works correctly
3. Copy pattern to remaining apps (floorplan, ai-tool-evaluator)
4. Document any app-specific configuration differences

## Notes

- Wiki app runs on port 3001 (different from AI adoption dashboard on 3000)
- Uses Node.js/Express server-rendered architecture (not client-side React)
- Uses Alpine.js for client-side reactivity and HTMX for page navigation
- User authentication via Azure Static Web Apps Easy Auth (`/.auth/me` endpoint)
