(() => {
  const button = document.getElementById("like-game");
  const status = document.getElementById("like-status");
  const storageKey = "cube-count-3d-liked";
  const confirmRating = () => {
    button.disabled = true;
    button.dataset.sent = "true";
    button.textContent = "✓ Liked";
    status.textContent = "Thanks for your feedback!";
  };
  try {
    if (sessionStorage.getItem(storageKey) === "yes") {
      confirmRating();
      return;
    }
  } catch { /* The button also works with storage disabled. */ }
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch("https://englishfornoar.co.il/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        body: JSON.stringify({
          site: "cube-count-3d", event: "button_click", pageKind: "game",
          path: "/cube-count-3d/", context: { target: "whole-game", outcome: "positive" }
        })
      });
      if (!response.ok || (await response.json()).ok !== true) throw new Error();
      confirmRating();
      try { sessionStorage.setItem(storageKey, "yes"); } catch { /* Optional. */ }
    } catch {
      button.disabled = false;
      status.textContent = "Your feedback couldn’t be sent. Tap to try again.";
    }
  });
})();
