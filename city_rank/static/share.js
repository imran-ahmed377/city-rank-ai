/* "Copy link" button in the top-right corner, shared by every page.
 *
 * Copies the address of the page being viewed. On the compare page that address
 * includes the three chosen cities (compare.js keeps them in the URL hash), so
 * the link opens the same comparison.
 *
 * When the clipboard can't be used (an old browser, or permission blocked), the
 * link is shown in a prompt to copy by hand instead.
 *
 * After a copy, the button confirms for 2 seconds: the label reads
 * "Link copied", the link icon turns into a check mark and the button turns
 * green (style.css .is-done), so the change never relies on colour alone. A
 * hidden live region repeats it for screen readers.
 */
(function () {
  "use strict";

  const button = document.getElementById("copy-link");
  if (!button) return;
  const label = button.querySelector(".btn-label");
  const status = document.getElementById("copy-status");
  const idle = label.textContent;
  let timer = 0;

  button.addEventListener("click", async function () {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);   // throws if the clipboard API is missing or blocked
    } catch (e) {
      window.prompt("Copy this link:", url);
      return;
    }
    label.textContent = "Link copied";
    if (status) status.textContent = "Link copied to the clipboard.";
    button.classList.add("is-done");
    clearTimeout(timer);
    timer = setTimeout(function () {
      label.textContent = idle;
      if (status) status.textContent = "";
      button.classList.remove("is-done");
    }, 2000);
  });

  // The button is hidden in the HTML so it never shows without JavaScript.
  button.hidden = false;
})();
