// Which of the three screens shows comes from the hash: #results, #hud, #title. "still" in the hash stops the animations.
function show() {
  const h = location.hash;
  document.body.dataset.s = /hud/.test(h) ? 'hud' : /title/.test(h) ? 'title' : 'results';
  document.body.classList.toggle('still', /still/.test(h));
}
addEventListener('hashchange', show);
show();
