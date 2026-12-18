(function () {
  'use strict';

  var map = document.querySelector('.map');
  var bgcolor = document.querySelector('.bg-color');
  var loginForm = document.querySelector('.login-form');
  var userNavigationBtn = document.querySelector('.user-navigation-btn');
  var loginCloseBtn = document.querySelector('.login-form .close-btn');
  var mapCloseBtn = document.querySelector('.map .close-btn');
  var mapOpenButtons = document.querySelectorAll('[data-open-map]');
  var galleryImage = document.querySelector('.galary-photos');
  var galleryPrev = document.querySelector('.btn-prew');
  var galleryNext = document.querySelector('.btn-next');

  var MAP_SRC =
    'https://maps.google.com/maps?q=' +
    encodeURIComponent('Санкт-Петербург, Большая Конюшенная улица, 19/8') +
    '&hl=ru&z=16&output=embed';

  var galleryFrames = [
    { src: 'img/studio.jpg', alt: 'Интерьер барбершопа Бородинский' },
    { src: 'img/gallery-2.jpg', alt: 'Атмосфера барбершопа Бородинский' }
  ];
  var galleryIndex = 0;
  var activeModal = null;
  var lastFocus = null;

  function showOverlay() {
    if (!bgcolor) {
      return;
    }
    bgcolor.classList.remove('visually-hidden');
    bgcolor.classList.add('login-form-bg');
  }

  function hideOverlay() {
    if (!bgcolor) {
      return;
    }
    bgcolor.classList.add('visually-hidden');
    bgcolor.classList.remove('login-form-bg');
  }

  function openModal(modal) {
    if (!modal) {
      return;
    }
    if (activeModal && activeModal !== modal) {
      closeModal(activeModal);
    }
    lastFocus = document.activeElement;
    modal.classList.add('show');
    showOverlay();
    activeModal = modal;
    var focusTarget =
      modal.querySelector('.close-btn') ||
      modal.querySelector('input, button, a');
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.focus();
    }
  }

  function closeModal(modal) {
    if (!modal) {
      return;
    }
    modal.classList.remove('show');
    if (modal.classList.contains('map')) {
      var iframe = modal.querySelector('iframe');
      if (iframe) {
        iframe.removeAttribute('src');
      }
    }
    if (activeModal === modal) {
      activeModal = null;
      hideOverlay();
      if (lastFocus && typeof lastFocus.focus === 'function') {
        lastFocus.focus();
      }
      lastFocus = null;
    }
  }

  function openLogin(event) {
    if (event) {
      event.preventDefault();
    }
    openModal(loginForm);
  }

  function openMap(event) {
    if (event) {
      event.preventDefault();
    }
    if (!map) {
      return;
    }
    var iframe = map.querySelector('iframe');
    if (iframe && !iframe.getAttribute('src')) {
      iframe.setAttribute('src', MAP_SRC);
    }
    openModal(map);
  }

  function showGalleryFrame(index) {
    if (!galleryImage || !galleryFrames.length) {
      return;
    }
    galleryIndex = (index + galleryFrames.length) % galleryFrames.length;
    var frame = galleryFrames[galleryIndex];
    galleryImage.src = frame.src;
    galleryImage.alt = frame.alt;
  }

  if (userNavigationBtn) {
    userNavigationBtn.addEventListener('click', openLogin);
  }

  if (loginCloseBtn) {
    loginCloseBtn.addEventListener('click', function () {
      closeModal(loginForm);
    });
  }

  if (mapCloseBtn) {
    mapCloseBtn.addEventListener('click', function () {
      closeModal(map);
    });
  }

  if (bgcolor) {
    bgcolor.addEventListener('click', function () {
      if (activeModal) {
        closeModal(activeModal);
      }
    });
  }

  Array.prototype.forEach.call(mapOpenButtons, function (button) {
    button.addEventListener('click', openMap);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && activeModal) {
      closeModal(activeModal);
      return;
    }

    var tag = event.target && event.target.tagName;
    var typing =
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (event.target && event.target.isContentEditable);

    if (typing || !galleryFrames.length) {
      return;
    }

    if (event.key === 'ArrowLeft') {
      showGalleryFrame(galleryIndex - 1);
    } else if (event.key === 'ArrowRight') {
      showGalleryFrame(galleryIndex + 1);
    }
  });

  if (galleryPrev) {
    galleryPrev.addEventListener('click', function () {
      showGalleryFrame(galleryIndex - 1);
    });
  }

  if (galleryNext) {
    galleryNext.addEventListener('click', function () {
      showGalleryFrame(galleryIndex + 1);
    });
  }

  showGalleryFrame(0);
})();
