# ByggCRM Design Cleanup - Steg-for-Steg Plan

## 🎯 Mål: Fra Kaos til Konsistens på 4 Timer

---

## 📚 Hva er Utility Classes?

**Enkelt forklart:** Utility classes er små, gjenbrukbare CSS-klasser for vanlige styling-mønstre.

### Eksempel:
```html
<!-- BEFORE: Inline styles (dårlig) -->
<div style="font-size: 1.5rem; font-weight: 700; color: var(--text-white); margin-bottom: 4px;">
  123
</div>

<!-- AFTER: Utility class (bra) -->
<div class="stat-value">123</div>
```

```css
/* I components.css */
.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-white);
  margin-bottom: 4px;
}
```

**Fordeler:**
- ✅ Gjenbrukbar på alle sider
- ✅ Konsistent styling
- ✅ Lettere å endre senere
- ✅ Mindre kode

---

## 🗓️ STEG 1: Button Konsistens (1 time)

### Hva vi skal gjøre:
Fjerne alle lokale button-overstyringer og bruke standard button-klasser.

### Konkrete oppgaver:

#### 1.1 Dashboard Cleanup (15 min)
**Fil:** `pages/dashboard/dashboard.css`

**FØR:**
```css
.btn {
  padding: 6px 14px !important;  /* ← FJERN */
  font-size: 0.9rem !important;
}
```

**ETTER:**
```css
.btn {
  font-size: 0.9rem !important;  /* ← BEHOLD BARE DENNE */
}
```

#### 1.2 Quote-detail Button Colors (20 min)
**Fil:** `pages/quote-detail/quote-detail.css`

**Finn og fjern disse linjene:**
```css
background: #A64D79 !important;     /* ← FJERN */
color: #dc2626 !important;          /* ← FJERN */
background: transparent !important; /* ← FJERN */
```

**Erstatt med standard klasser i HTML:**
```html
<!-- FØR -->
<button class="custom-button">Save</button>

<!-- ETTER -->
<button class="btn btn-primary">Save</button>
<button class="btn btn-danger">Delete</button>
```

#### 1.3 Test Alle Buttons (15 min)
- [ ] Sjekk dashboard - buttons skal se like ut
- [ ] Sjekk clients page - buttons skal se like ut  
- [ ] Sjekk quote-detail - buttons skal bruke standard farger
- [ ] Sjekk alle andre sider

#### 1.4 Legend Buttons Fix (10 min)
**Fil:** `pages/dashboard/dashboard.css`

**Finn:** 
```css
padding: 8px 16px !important;     /* ← FJERN */
font-size: 0.85rem !important;    /* ← FJERN */
```

**Erstatt med utility class i HTML:**
```html
<!-- FØR -->
<button style="padding: 8px 16px; font-size: 0.85rem;">

<!-- ETTER -->
<button class="legend-button">
```

**Lag utility class:**
```css
/* I components.css */
.legend-button {
  padding: 8px 16px;
  font-size: 0.85rem;
  /* resten av styling... */
}
```

---

## 🗓️ STEG 2: Inline Style Cleanup (1 time)

### Hva vi skal gjøre:
Lage utility classes for alle gjentakende inline styles.

### Konkrete oppgaver:

#### 2.1 Error State Utility (15 min)
**Finn i alle HTML-filer:**
```html
<div style="text-align: center; padding: 32px;">
  <i style="font-size: 3rem; color: #f59e0b; margin-bottom: 16px;">
```

**Lag utility classes i `components.css`:**
```css
.error-container {
  text-align: center;
  padding: 32px;
}

.error-icon {
  font-size: 3rem;
  color: #f59e0b;
  margin-bottom: 16px;
}
```

**Erstatt i alle HTML-filer:**
```html
<div class="error-container">
  <i class="fas fa-exclamation-triangle error-icon"></i>
```

#### 2.2 Stats Display Utility (15 min)
**Finn på dashboard:**
```html
<div style="font-size: 1.5rem; font-weight: 700; color: var(--text-white); margin-bottom: 4px;">
<div style="font-size: 0.9rem; color: var(--text-gray); font-weight: 500;">
```

**Lag utility classes:**
```css
.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-white);
  margin-bottom: 4px;
}

.stat-label {
  font-size: 0.9rem;
  color: var(--text-gray);
  font-weight: 500;
}
```

#### 2.3 Replace Inline Styles Everywhere (20 min)
**Gå gjennom hver HTML-fil og erstatt:**

**dashboard.html:**
- `style="font-size: 1.5rem; font-weight: 700;"` → `class="stat-value"`
- `style="font-size: 0.9rem; color: var(--text-gray);"` → `class="stat-label"`

**quote-preview.html:**
- `style="text-align: center; padding: 32px;"` → `class="error-container"`

**Alle andre .html filer:**
- Samme mønster

#### 2.4 Chart Subtitle Utility (10 min)
**Finn:**
```html
<p style="margin-top: 0; margin-bottom: 32px; font-size: 0.9rem; opacity: 0.8;">
```

**Lag utility:**
```css
.chart-subtitle {
  margin-top: 0;
  margin-bottom: 32px;
  font-size: 0.9rem;
  opacity: 0.8;
}
```

---

## 🗓️ STEG 3: Color Consistency (1 time)

### Hva vi skal gjøre:
Erstatte alle hardkodede hex-koder med CSS variables.

### Konkrete oppgaver:

#### 3.1 Find All Hardcoded Colors (10 min)
```bash
cd ByggCRM
grep -r "#[0-9a-fA-F]\{6\}" pages/ > hardcoded-colors.txt
```

**Typiske funn:**
- `#3b82f6` (blå)
- `#f59e0b` (orange)  
- `#6b7280` (grå)
- `#A64D79` (lilla)
- `#dc2626` (rød)

#### 3.2 Create Color Variables (15 min)
**Legg til i `variables.css`:**
```css
:root {
  /* Status Colors */
  --color-blue: #3b82f6;
  --color-orange: #f59e0b;
  --color-gray-500: #6b7280;
  --color-red: #dc2626;
  --color-green: #10b981;
  
  /* Custom Purple (if needed) */
  --color-purple-custom: #A64D79;
}
```

#### 3.3 Replace Colors in Quote Detail (15 min)
**Fil:** `pages/quote-detail/quote-detail.css`

**FØR:**
```css
color: #3b82f6 !important;
color: #f59e0b !important;
background: #A64D79 !important;
```

**ETTER:**
```css
color: var(--color-blue);
color: var(--color-orange);
background: var(--light-purple);
```

#### 3.4 Replace Colors in Other Files (20 min)
**Gå gjennom:**
- `pages/products/products.css`
- `pages/quotes/quotes.css`
- `pages/settings/settings.css`

**Erstatt alle hex-koder med CSS variables.**

---

## 🗓️ STEG 4: Typography Cleanup (1 time)

### Hva vi skal gjøre:
Erstatte alle custom font-sizes med standard typography klasser.

### Konkrete oppgaver:

#### 4.1 Find Custom Font Sizes (10 min)
```bash
grep -r "font-size.*rem\|font-size.*px" pages/ > custom-fonts.txt
```

#### 4.2 Map to Standard Classes (15 min)
**Lag mapping:**
```
3rem → .fs-2 (eller lag .fs-3 hvis trengt)
1.5rem → .fs-1-5
1.2rem → .fs-1-15  
0.9rem → .fs-0-8
0.85rem → .fs-0-85
```

#### 4.3 Replace in Dashboard (15 min)
**Finn i `dashboard.html`:**
```html
<p style="font-size: 0.9rem; opacity: 0.8;">
```

**Erstatt med:**
```html
<p class="fs-0-8 chart-subtitle">
```

**Oppdater CSS:**
```css
.chart-subtitle {
  opacity: 0.8;
  /* font-size fjernet - kommer fra .fs-0-8 */
}
```

#### 4.4 Update All Pages (20 min)
**For hver side:**
- Erstatt inline font-sizes med .fs-* klasser
- Fjern font-size fra lokale CSS-filer
- Test at tekst ser riktig ut

---

## ✅ TESTING & VERIFICATION

### Etter hvert steg:
- [ ] Sjekk at siden ser ut som før
- [ ] Sjekk at buttons virker
- [ ] Sjekk både light og dark theme

### Final check:
```bash
# Skal returnere svært få resultater
grep -r "!important" pages/ | wc -l     # Mål: <5
grep -r "style=" pages/ | wc -l         # Mål: <5  
grep -r "#[0-9a-fA-F]\{6\}" pages/ | wc -l  # Mål: 0
```

---

## 📋 OPPGAVE-LISTE

### STEG 1: Buttons (1 time)
- [ ] **dashboard.css:** Fjern padding override  
- [ ] **quote-detail.css:** Fjern custom button colors
- [ ] **dashboard.html:** Fix legend buttons med utility class
- [ ] **Test:** Alle buttons ser konsistente ut

### STEG 2: Inline Styles (1 time)  
- [ ] **components.css:** Lag .error-container, .error-icon
- [ ] **components.css:** Lag .stat-value, .stat-label  
- [ ] **components.css:** Lag .chart-subtitle
- [ ] **Alle HTML:** Erstatt inline styles med klasser

### STEG 3: Colors (1 time)
- [ ] **variables.css:** Legg til manglende color variables
- [ ] **quote-detail.css:** Erstatt hex-koder med variables
- [ ] **Andre CSS-filer:** Erstatt hex-koder med variables
- [ ] **Test:** Farger ser like ut som før

### STEG 4: Typography (1 time)
- [ ] **Kartlegg:** Alle custom font-sizes
- [ ] **Map:** Til eksisterende .fs-* klasser
- [ ] **Erstatt:** I HTML og CSS
- [ ] **Test:** Typography ser riktig ut

---

## 🎯 SUCCESS METRICS

### Før cleanup:
- ❌ ~40 `!important` overstyringer
- ❌ ~20 inline style patterns
- ❌ ~15 hardcoded colors
- ❌ Forskjellige button størrelser

### Etter cleanup:
- ✅ <5 `!important` overstyringer
- ✅ <5 inline styles (kun der nødvendig)
- ✅ 0 hardcoded hex colors
- ✅ Konsistente button størrelser

### Maintenance fremover:
- 🎯 Månedlig sjekk: <2 nye inkonsistenser
- 🎯 Ny kode: Følger standarder fra dag 1
- 🎯 Quick reference: Printet guide ved arbeidsplassen 