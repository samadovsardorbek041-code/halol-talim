// Sahifa chizilishidan oldin mavzuni qo‘llash (miltillashning oldini olish)
(function () {
  try {
    var t = localStorage.getItem('ht-theme') || 'system'
    var dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.classList.add('dark')
    var l = localStorage.getItem('ht-locale')
    if (l === 'ru' || l === 'en') document.documentElement.lang = l
  } catch (e) {}
})()
