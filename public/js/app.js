// public/js/app.js
// Small bits of JavaScript that run in the browser on every page.

// Open / close the navigation menu on phones when the ☰ button is pressed
var navToggle = document.getElementById('navToggle');
var navLinks = document.getElementById('navLinks');

if (navToggle && navLinks) {
  navToggle.addEventListener('click', function () {
    navLinks.classList.toggle('open');
  });
}

// Hide success messages automatically after 5 seconds (error messages stay)
var successFlash = document.querySelector('.flash-success');
if (successFlash) {
  setTimeout(function () {
    successFlash.style.display = 'none';
  }, 5000);
}
