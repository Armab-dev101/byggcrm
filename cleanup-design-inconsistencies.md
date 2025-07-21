# ByggCRM Design Cleanup Guide

## 🎯 Mål: Konsistent Design Uten Kompleksitet

### Problem Identifisert
- 40+ `!important` overstyringer på tvers av sider
- Inline styles som bryter design consistency  
- Buttons har forskjellige størrelser på forskjellige sider
- Farger defineres lokalt istedenfor å bruke design tokens

---

## 🧹 Cleanup Plan (4 timer total)

### 1. Button Konsistens (1 time)

#### Problemer Funnet:
```css
/* Dashboard */
.btn { font-size: 0.9rem !important; }              /* ❌ */
padding: 8px 16px !important;                       /* ❌ */

/* Quote-detail */  
.btn { background: #A64D79 !important; }            /* ❌ */
.btn { color: #dc2626 !important; }                 /* ❌ */
```

#### Løsning:
```css
/* ✅ Bruk eksisterende button classes */
.btn-sm     /* For smaller buttons */
.btn-lg     /* For larger buttons */
.btn-danger /* For red buttons */
.btn-primary /* For purple buttons */
```

#### Action Items:
- [ ] Fjern alle `!important` på `.btn` i page-specific CSS
- [ ] Erstatt custom button styles med standard classes
- [ ] Test at alle buttons ser riktige ut

### 2. Inline Style Cleanup (1 time)

#### Problemer Funnet:
```html
<!-- ❌ Inline styles everywhere -->
<div style="font-size: 1.5rem; font-weight: 700;">
<div style="padding: 32px;">
<i style="font-size: 3rem; color: #f59e0b;">
```

#### Løsning:
```css
/* ✅ Lag utility classes */
.error-icon { font-size: 3rem; color: #f59e0b; }
.stat-value { font-size: 1.5rem; font-weight: 700; }
.card-padding { padding: 32px; }
```

#### Action Items:
- [ ] Finn alle gjentakende inline styles
- [ ] Lag utility classes i components.css
- [ ] Erstatt inline styles med classes

### 3. Color Consistency (1 time)

#### Problemer Funnet:
```css
/* ❌ Hardcoded colors everywhere */
color: #3b82f6 !important;
color: #f59e0b !important;  
color: #6b7280 !important;
background: #A64D79 !important;
```

#### Løsning:
```css
/* ✅ Bruk eksisterende color variables */
color: var(--light-purple);
color: var(--text-gray);
background: var(--success-color);
```

#### Action Items:
- [ ] Finn alle hardcoded hex colors
- [ ] Erstatt med CSS variables fra variables.css
- [ ] Dokumenter når nye farger trengs

### 4. Font Size Consistency (1 time)

#### Problemer Funnet:
```css
/* ❌ Custom font sizes everywhere */
font-size: 0.9rem !important;
font-size: 1.5rem;
font-size: 3rem;
```

#### Løsning:
```css
/* ✅ Bruk eksisterende typography classes */
.fs-0-9, .fs-1-5, .fs-2        /* Existing size classes */
.heading-component, .text-body  /* Semantic classes */
```

#### Action Items:
- [ ] List alle custom font-sizes
- [ ] Map til eksisterende typography classes  
- [ ] Erstatt custom sizes med standard classes

---

## 📋 Quick Reference: Standard Classes

### Buttons
```css
.btn                    /* Standard button */
.btn-primary           /* Purple button */
.btn-secondary         /* Gray button */
.btn-danger           /* Red button */
.btn-success          /* Green button */
.btn-dark             /* Dark purple */
.btn-light            /* Light purple */

.btn-sm               /* Small: 6px 12px */
.btn                  /* Standard: 6px 14px */
.btn-lg               /* Large: 14px 24px */
```

### Typography
```css
.fs-2                 /* 2rem (32px) */
.fs-1-5               /* 1.625rem (26px) */
.fs-1-3               /* 1.375rem (22px) */
.fs-1-15              /* 1.25rem (20px) */
.fs-1                 /* 1.125rem (18px) */
.fs-0-9               /* 1rem (16px) */
.fs-0-85              /* 0.85rem (13.6px) */
.fs-0-8               /* 0.9rem (14.4px) */
```

### Colors
```css
/* CSS Variables to Use */
var(--light-purple)   /* Brand primary */
var(--dark-purple)    /* Brand secondary */
var(--text-white)     /* Primary text */
var(--text-gray)      /* Secondary text */
var(--success-color)  /* Green */
var(--warning-color)  /* Orange/Yellow */
var(--error-color)    /* Red */
```

---

## 🚫 Design Rules (Print This Out!)

### ❌ NEVER DO:
```css
/* Never use !important for styling */
.btn { background: #123456 !important; }

/* Never use inline styles for design */
<div style="padding: 20px; font-size: 1.2rem;">

/* Never use hardcoded colors */
color: #3b82f6;
background: #dc2626;

/* Never create page-specific button styles */
.my-special-button { padding: 8px 16px; }
```

### ✅ ALWAYS DO:
```css
/* Use existing component classes */
<button class="btn btn-primary btn-sm">

/* Use CSS variables for colors */
color: var(--text-gray);

/* Use existing typography classes */
<h2 class="fs-1-3">

/* Create utility classes for reusable styles */
.center-text { text-align: center; }
```

---

## 🔧 Maintenance Tools

### 1. Pre-commit Checklist
Before committing CSS changes:
- [ ] No new `!important` rules?
- [ ] No hardcoded hex colors?
- [ ] No inline styles in HTML?
- [ ] Using existing component classes?

### 2. Monthly Design Review
- [ ] Scan for new inconsistencies
- [ ] Check if new components follow standards
- [ ] Update this guide with new patterns

### 3. Simple Linting (Optional)
```bash
# Check for hardcoded colors
grep -r "#[0-9a-fA-F]\{6\}" pages/

# Check for !important usage
grep -r "!important" pages/

# Check for inline styles
grep -r "style=" pages/
```

---

## 📈 Success Metrics

### Before Cleanup:
- ❌ 40+ `!important` overrides
- ❌ 20+ inline style patterns
- ❌ 15+ hardcoded colors
- ❌ Inconsistent button sizes

### After Cleanup:
- ✅ <5 `!important` overrides (only where truly needed)
- ✅ <5 inline styles (only for dynamic content)
- ✅ 95% using CSS variables
- ✅ Consistent button appearance

### Maintenance:
- 🎯 Monthly check: <2 new inconsistencies
- 🎯 New features: Follow standards from day 1
- 🎯 PR reviews: Check design consistency

---

## 🚀 Implementation Priority

### Week 1: Quick Wins
1. **Button standardization** (biggest visual impact)
2. **Remove obvious inline styles** (dashboard stats, error messages)

### Week 2: Deep Clean  
3. **Color consistency** (use CSS variables)
4. **Typography cleanup** (standard font sizes)

### Week 3: Prevention
5. **Document standards** (1-page quick reference)
6. **Setup simple checks** (grep scripts)

**Total effort: ~4 hours over 3 weeks**
**Result: Consistent design across all pages**

---

## 💡 After Cleanup: Simple Component Inventory

Create a 1-page overview:

```markdown
# ByggCRM Components Quick Reference

## Buttons (7 variants)
- Primary, Secondary, Danger, Success, Dark, Light
- Sizes: sm, standard, lg

## Typography (8 sizes)  
- fs-2 to fs-0-8 for all text sizing needs

## Colors (6 main)
- Brand: light-purple, dark-purple
- Status: success, warning, error, text-gray

## Common Patterns
- Error states: .error-icon + .text-gray
- Stats: .stat-value + .stat-label  
- Cards: .card + .card-padding
```

This gives you **90% of the benefits** with **10% of the effort**! 