// Owned by the ORCHESTRATOR chat (two-chat mode). The primary never edits this file.
// List every published asset file here; each is a plain script (no import/export) that defines one global
// from CONTRACT.md (e.g. RATS, CHEF3D, MUSIC, UI). Files load in order, before the game script.
// Publish a new version of any file with: ../vibers-league/bin/publish.sh work/<x>/<file> <file> "note" [--ship]
(function () {
  var files = [
    // 'world-look.js', 'rats.js', 'chef.js', 'music.js', 'ui.js'
  ];
  var css = [
    // 'ui.css'
  ];
  for (var i = 0; i < css.length; i++) document.write('<link rel="stylesheet" href="' + css[i] + '">');
  for (var j = 0; j < files.length; j++) document.write('<script src="' + files[j] + '"><\/script>');
})();
