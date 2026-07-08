(function () {
  "use strict";

  var mount = document.getElementById("custom-checkout-form");
  if (!mount) return;

  var scriptSrc = mount.dataset.scriptSrc;
  if (!scriptSrc) return;

  function loadScript() {
    if (mount.dataset.ccfLoaded === "true") return;
    mount.dataset.ccfLoaded = "true";

    var script = document.createElement("script");
    script.src = scriptSrc;
    script.defer = true;
    document.head.appendChild(script);
  }

  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            loadScript();
            observer.disconnect();
          }
        });
      },
      { rootMargin: "200px" },
    );
    observer.observe(mount);
  } else {
    loadScript();
  }
})();
