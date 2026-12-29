(function() {
  function changeLang() {
    location.href = this.options[this.selectedIndex].dataset.url;
  }

  if (document.getElementById('lang-select')) {
    document.getElementById('lang-select').addEventListener('change', changeLang);
  }
}());
