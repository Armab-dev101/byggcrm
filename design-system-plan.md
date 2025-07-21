# ByggCRM Design System - Enterprise Roadmap

## 🎯 Mål: Fra Startup til Enterprise Design System

### Dagens Status
- ✅ Basic CSS Variables (variables.css)
- ✅ Component Library (components.css) 
- ✅ Typography Standards (typography-guide.css)
- ✅ Consistent button system
- ⚠️ Manual maintenance
- ⚠️ No automated testing
- ⚠️ No component documentation

---

## 📈 Fase 1: Design Tokens Foundation (2-3 uker)

### 1.1 Strukturer Design Tokens
```
shared/design-tokens/
├── colors.js          # All color definitions
├── typography.js      # Font scales, weights, families
├── spacing.js         # Consistent spacing scale
├── shadows.js         # Drop shadows, elevations
├── borders.js         # Border radius, widths
├── animations.js      # Transitions, durations
└── index.js          # Export all tokens
```

### 1.2 Color System Expansion
```javascript
// shared/design-tokens/colors.js
export const colors = {
  // Brand Colors
  brand: {
    primary: '#8B5CF6',      // light-purple
    secondary: '#6D28D9',    // dark-purple
    accent: '#F59E0B'        // warning/accent
  },
  
  // Semantic Colors
  semantic: {
    success: '#10B981',
    warning: '#F59E0B', 
    error: '#EF4444',
    info: '#3B82F6'
  },
  
  // Neutral Scale
  gray: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    // ... full scale to 900
  },
  
  // Theme-aware tokens
  text: {
    primary: 'var(--text-white)',
    secondary: 'var(--text-gray)',
    inverse: '#FFFFFF'
  }
}
```

### 1.3 Typography Scale
```javascript
// shared/design-tokens/typography.js
export const typography = {
  fontFamily: {
    primary: "'Poppins', 'Segoe UI', system-ui, sans-serif",
    mono: "'SF Mono', Monaco, 'Cascadia Code', monospace"
  },
  
  fontSize: {
    xs: '0.75rem',    // 12px
    sm: '0.875rem',   // 14px
    base: '1rem',     // 16px
    lg: '1.125rem',   // 18px
    xl: '1.25rem',    // 20px
    '2xl': '1.5rem',  // 24px
    '3xl': '1.875rem', // 30px
    '4xl': '2.25rem'  // 36px
  },
  
  fontWeight: {
    light: 300,
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700
  },
  
  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.5,
    loose: 1.6
  }
}
```

---

## 📦 Fase 2: Component Library Dokumentasjon (3-4 uker)

### 2.1 Storybook Setup
```bash
npm install @storybook/html @storybook/addon-docs
```

### 2.2 Component Stories
```
stories/
├── Button.stories.js
├── Input.stories.js
├── Card.stories.js
├── Table.stories.js
└── Typography.stories.js
```

### 2.3 Button Component Documentation
```javascript
// stories/Button.stories.js
export default {
  title: 'Components/Button',
  parameters: {
    docs: {
      description: {
        component: 'Primary button component with variants'
      }
    }
  }
};

export const Primary = {
  render: () => `
    <button class="btn btn-primary">
      <i class="fas fa-save"></i> Save
    </button>
  `
};

export const AllVariants = {
  render: () => `
    <div style="display: flex; gap: 1rem; flex-wrap: wrap;">
      <button class="btn btn-primary">Primary</button>
      <button class="btn btn-secondary">Secondary</button>
      <button class="btn btn-danger">Danger</button>
      <button class="btn btn-success">Success</button>
    </div>
  `
};
```

---

## 🤖 Fase 3: Automation & Tooling (4-5 uker)

### 3.1 Token-to-CSS Generation
```javascript
// build/generate-css.js
import { colors, typography, spacing } from '../shared/design-tokens/index.js';

function generateCSS() {
  return `
:root {
  /* Colors */
  ${Object.entries(colors.brand).map(([key, value]) => 
    `--color-brand-${key}: ${value};`
  ).join('\n  ')}
  
  /* Typography */
  ${Object.entries(typography.fontSize).map(([key, value]) => 
    `--font-size-${key}: ${value};`
  ).join('\n  ')}
}
  `;
}
```

### 3.2 Component Testing
```javascript
// tests/components/button.test.js
describe('Button Component', () => {
  test('has correct padding', () => {
    const button = document.querySelector('.btn');
    const styles = getComputedStyle(button);
    expect(styles.padding).toBe('6px 14px');
  });
  
  test('primary variant has correct background', () => {
    const button = document.querySelector('.btn-primary');
    const styles = getComputedStyle(button);
    expect(styles.backgroundColor).toMatch(/rgb\(139, 92, 246\)/);
  });
});
```

### 3.3 Visual Regression Testing
```javascript
// tests/visual/button.visual.js
import { test, expect } from '@playwright/test';

test('button variants match snapshots', async ({ page }) => {
  await page.goto('/storybook/?path=/story/components-button--all-variants');
  await expect(page).toHaveScreenshot('button-variants.png');
});
```

---

## 🎨 Fase 4: Figma Integration (5-6 uker)

### 4.1 Figma Tokens Plugin
```json
{
  "colors": {
    "brand": {
      "primary": {
        "value": "#8B5CF6",
        "type": "color",
        "description": "Primary brand color"
      }
    }
  }
}
```

### 4.2 Code Generation from Figma
```javascript
// scripts/figma-to-code.js
async function generateComponentFromFigma(componentId) {
  const figmaData = await fetchFigmaComponent(componentId);
  
  return `
<div class="card ${figmaData.spacing ? 'p-4' : ''}">
  <h3 class="heading-component">${figmaData.title}</h3>
  <p class="text-body">${figmaData.description}</p>
</div>
  `;
}
```

---

## 📋 Fase 5: Governance & Guidelines (2-3 uker)

### 5.1 Design System Documentation
```markdown
# ByggCRM Design System Guidelines

## Component Usage Rules

### Buttons
- ✅ Use .btn-primary for main actions
- ✅ Use .btn-secondary for supporting actions  
- ❌ Never use custom button styles
- ❌ Never use inline styles on buttons

### Colors
- ✅ Use semantic color tokens (--color-success)
- ✅ Use brand colors for primary actions
- ❌ Never use hex codes directly in components
- ❌ Never create new color variations without approval
```

### 5.2 Automated Linting
```javascript
// .stylelintrc.js
module.exports = {
  rules: {
    // Enforce design token usage
    'declaration-property-value-disallowed-list': {
      'color': ['/^#/', '/rgb/', '/hsl/'],
      'font-size': ['/px$/', '/pt$/']
    },
    
    // Require specific patterns
    'selector-class-pattern': '^(btn|card|input|heading|text)-[a-z-]+$'
  }
};
```

### 5.3 Pre-commit Hooks
```json
{
  "husky": {
    "hooks": {
      "pre-commit": "lint-staged"
    }
  },
  "lint-staged": {
    "*.css": ["stylelint --fix", "git add"],
    "*.js": ["eslint --fix", "git add"]
  }
}
```

---

## 🔄 Fase 6: CI/CD Integration (3-4 uker)

### 6.1 Design System Pipeline
```yaml
# .github/workflows/design-system.yml
name: Design System CI
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Install dependencies
        run: npm ci
      
      - name: Run component tests
        run: npm run test:components
      
      - name: Run visual regression tests  
        run: npm run test:visual
      
      - name: Build Storybook
        run: npm run build-storybook
      
      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v3
```

### 6.2 Token Validation
```javascript
// scripts/validate-tokens.js
function validateDesignTokens() {
  const errors = [];
  
  // Check for unused tokens
  const usedTokens = findUsedTokensInCSS();
  const definedTokens = getAllDefinedTokens();
  
  const unusedTokens = definedTokens.filter(token => 
    !usedTokens.includes(token)
  );
  
  if (unusedTokens.length > 0) {
    errors.push(`Unused tokens: ${unusedTokens.join(', ')}`);
  }
  
  return errors;
}
```

---

## 📊 Success Metrics

### Developer Experience
- ⏱️ Component development time: -50%
- 🐛 Design-related bugs: -70%
- 🔄 Design consistency score: 95%+

### Design Team Efficiency  
- 🎨 Design-to-code handoff time: -60%
- 📏 Design deviation incidents: <5/month
- 🚀 New component delivery time: -40%

### System Health
- 📈 Storybook adoption: 100% of components
- 🧪 Test coverage: >90%
- 🔍 Visual regression test pass rate: >95%

---

## 🛠️ Implementation Timeline

| Fase | Varighet | Prioritet | Avhengigheter |
|------|----------|-----------|---------------|
| 1. Design Tokens | 2-3 uker | 🔴 Høy | Ningе |
| 2. Storybook | 3-4 uker | 🔴 Høy | Fase 1 |
| 3. Automation | 4-5 uker | 🟡 Medium | Fase 1-2 |
| 4. Figma Integration | 5-6 uker | 🟢 Lav | Fase 1-3 |
| 5. Governance | 2-3 uker | 🔴 Høy | Fase 1-2 |
| 6. CI/CD | 3-4 uker | 🟡 Medium | Fase 1-5 |

**Total estimat: 19-25 uker for komplett system**

---

## 🚀 Quick Wins (Kan starte i morgen)

1. **Strukturer design tokens** i separate filer
2. **Sett opp Storybook** for eksisterende komponenter
3. **Lag component guidelines** basert på typography-guide.css
4. **Implementer basic linting** for CSS consistency
5. **Dokumenter eksisterende komponenter** med usage examples

---

## 💰 Cost-Benefit

### Investment
- 👨‍💻 Development time: ~6 måneder (1-2 utviklere)
- 🛠️ Tools & licenses: ~$200-500/måned
- 📚 Training & onboarding: ~2 uker per utvikler

### Return
- 🚀 50% faster component development
- 🐛 70% fewer design bugs
- 🎨 100% design consistency  
- 📈 Scalable to 1000+ developers
- 🔄 Automated maintenance

**ROI: 300-500% innen 12 måneder for team på 10+ utviklere** 