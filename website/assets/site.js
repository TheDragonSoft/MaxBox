// MegaBox site interactions: scroll reveal + screenshot lightbox + year.
(function () {
  "use strict";

  // Reveal-on-scroll
  const revealables = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    revealables.forEach((el) => io.observe(el));
  } else {
    revealables.forEach((el) => el.classList.add("in"));
  }

  // Lightbox for screenshot figures
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  document.querySelectorAll(".shot img").forEach((img) => {
    img.addEventListener("click", () => {
      if (!lightbox) return;
      lightboxImg.src = img.currentSrc || img.src;
      lightboxImg.alt = img.alt;
      const caption = img.parentElement.querySelector("figcaption");
      lightboxCaption.textContent = caption ? caption.textContent : "";
      if (typeof lightbox.showModal === "function") lightbox.showModal();
    });
  });

  if (lightbox && lightboxClose) {
    lightboxClose.addEventListener("click", () => lightbox.close());
    lightbox.addEventListener("click", (ev) => {
      if (ev.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener("cancel", () => lightbox.close());
  }

  // Footer year
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
