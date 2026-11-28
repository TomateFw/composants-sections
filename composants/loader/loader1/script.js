const loader = document.getElementById("loader");

function playLoader() {
  loader.hidden = false; // on le ré-affiche (utile pour "Rejouer")
  loader.classList.remove("is-leaving");

  setTimeout(function () {
    loader.classList.add("is-leaving"); // lance la transition CSS
  }, 800);

  setTimeout(function () {
    loader.hidden = true; // le loader n'est plus nécessaire
    document.documentElement.classList.add("loaded");
  }, 2100);
}

playLoader(); // on le joue une première fois au chargement de la page
