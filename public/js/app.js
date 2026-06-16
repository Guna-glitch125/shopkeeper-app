// Theme toggle
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme') || 'light';
  const next = current === 'light' ? 'dark' : 'light';
  html.setAttribute('data-theme', next);
  localStorage.setItem('sk-theme', next);
  fetch('/set-theme/' + next);
}
// Apply saved theme immediately
(function(){
  const saved = localStorage.getItem('sk-theme');
  if (saved) document.documentElement.setAttribute('data-theme', saved);
})();

// Star rating widget
function initStars(containerId, inputId) {
  const c = document.getElementById(containerId);
  const inp = document.getElementById(inputId);
  if (!c || !inp) return;
  const spans = c.querySelectorAll('span');
  spans.forEach((s, i) => {
    s.addEventListener('mouseover', () => spans.forEach((x,j) => x.classList.toggle('on', j<=i)));
    s.addEventListener('mouseout',  () => spans.forEach((x,j) => x.classList.toggle('on', j < (inp.value||0))));
    s.addEventListener('click',     () => { inp.value = i+1; spans.forEach((x,j) => x.classList.toggle('on', j<=i)); });
  });
}
