(function () {
  function navigate(page) {
    document.querySelectorAll('.page').forEach(function (item) {
      item.classList.toggle('active', item.id === 'page-' + page);
    });

    document.querySelectorAll('.nav-item').forEach(function (item) {
      item.classList.toggle('active', item.dataset.page === page);
    });

    window.scrollTo(0, 0);
  }

  document.addEventListener('click', function (event) {
    const target = event.target.closest('[data-page]');
    if (target) navigate(target.dataset.page);
  });

  document.getElementById('settings-btn').addEventListener('click', function () {
    navigate('settings');
  });
})();
