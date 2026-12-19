// Sæt tema før siden tegnes, så der ikke blinker et lyst tema i mørk tilstand.
// Ligger i sin egen fil (ikke inline i index.html), så sikkerhedsreglen (CSP) kan forbyde inline-scripts.
try {
  var t = JSON.parse(localStorage.getItem('rejselogbog:prefs') || '{}').theme || 'system';
  if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
} catch (e) {}
