const links = [...document.querySelectorAll('nav a')];
const sections = links.map(link => document.querySelector(link.hash));

function markSection() {
  const tops = sections.map(section => section.getBoundingClientRect().top);
  let active = tops.findLastIndex(top => top <= 145);
  // On tall screens more than one anchor can land at the end of the document.
  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    const target = links.findIndex(link => link.hash === location.hash);
    if (target >= 0 && tops[target] >= 80) active = target;
    else if (window.scrollY > 0) active = links.length - 1;
  }
  links.forEach((link, i) => {
    if (i === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

window.addEventListener('scroll', markSection, { passive: true });
window.addEventListener('resize', markSection);
window.addEventListener('hashchange', markSection);
markSection();

const cite = document.getElementById('cite');
const citation = document.getElementById('citation');
const copy = document.getElementById('copy');

cite.addEventListener('click', () => {
  citation.hidden = !citation.hidden;
  cite.setAttribute('aria-expanded', String(!citation.hidden));
  markSection();
});

copy.addEventListener('click', async () => {
  const code = citation.querySelector('code');
  try {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = 'Copied';
  } catch {
    window.getSelection().selectAllChildren(code);
    copy.textContent = 'Selected';
  }
  setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
});
