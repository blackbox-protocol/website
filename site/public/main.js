// SPDX-License-Identifier: Apache-2.0
// Black Box Protocol site: copy buttons and menu closing. Same-origin only; works under the strict CSP.
// The page is complete without this file. Nothing here verifies, signs or changes any receipt.
(function () {
  "use strict";

  // Copy buttons next to the commands.
  Array.prototype.forEach.call(document.querySelectorAll(".copy"), function (btn) {
    btn.addEventListener("click", function () {
      var row = btn.closest(".cmd-row");
      var code = row && row.querySelector("code");
      if (!code) return;
      var text = code.textContent;
      function done(ok) {
        btn.textContent = ok ? "Copied" : "Select";
        window.setTimeout(function () { btn.textContent = "Copy"; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      } else {
        done(false);
      }
    });
  });

  // Close the phone menu after a link is chosen, or on Escape.
  var menu = document.querySelector(".menu");
  if (menu) {
    menu.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest(".menu-panel a")) menu.removeAttribute("open");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.hasAttribute("open")) {
        menu.removeAttribute("open");
        var s = menu.querySelector("summary");
        if (s) s.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (menu.hasAttribute("open") && !menu.contains(e.target)) menu.removeAttribute("open");
    });
  }
})();
