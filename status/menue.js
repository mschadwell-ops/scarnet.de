/* Auf schmalen Geräten passt das Menü nicht ganz und scrollt seitwärts.
   Damit der aktive Reiter „Status“ trotzdem zu sehen ist, dorthin rollen. */
(function () {
  var a = document.querySelector('.tabs a[aria-current="page"]');
  if (a && a.parentNode.scrollWidth > a.parentNode.clientWidth) {
    a.parentNode.scrollLeft = a.offsetLeft;
  }
})();
