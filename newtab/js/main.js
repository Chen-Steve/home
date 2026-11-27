(function () {
  function pauseAll() {
    window.clock.stopClock();
    window.canvasScene?.stop();
  }

  function resumeAll() {
    if (document.hidden) return;
    window.clock.startClock();
    window.canvasScene?.start();
  }

  window.clock = new Clock();
  window.postItManager = new PostItManager();
  window.shortcutsMenu = new ShortcutsMenu();
  window.searchBar = new SearchBar();
  window.chromeTray = new ChromeTray();
  window.quickLinks = new QuickLinks();

  const canvas = document.getElementById('background');
  if (canvas) window.canvasScene = new CanvasScene(canvas);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseAll();
    else resumeAll();
  });

  window.addEventListener('blur', pauseAll);
  window.addEventListener('focus', resumeAll);
})();
