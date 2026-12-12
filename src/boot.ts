/** Entry point: the game, or (debug flag `?models`) the gallery of creature models. */
const params = new URLSearchParams(location.search);
if (params.has('models')) {
  void import('./infrastructure/three/modelViewer').then((m) => m.startModelViewer(document.getElementById('game')!, params));
} else {
  void import('./main');
}
